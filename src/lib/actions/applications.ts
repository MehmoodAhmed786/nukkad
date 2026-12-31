"use server";

import { createClient } from "@/lib/supabase/server";
import type {
  ApplicationDecisionResult,
  ApplicationStatus,
  CustomerApplication,
  CustomerApplicationsResult,
  JobApplication,
  JobApplicationsResult,
} from "@/lib/applications/types";

export type SubmitApplicationInput = {
  jobId: string;
  proposedPrice: number;
  message?: string;
};

export type ApplicationDecision = "ACCEPTED" | "REJECTED";

type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

type OwnedJobRow = {
  id: string;
  title: string;
  status: string;
  currency: string | null;
};

type ApplicationOwnershipRow = {
  id: string;
  job_id: string;
  status: ApplicationStatus | string;
};

type ApplicationRow = Omit<CustomerApplication, "job">;

function logSupabaseError(scope: string, error: SupabaseErrorLike) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Supabase query failed`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

// Submit a worker application
export async function submitApplication(
  input: SubmitApplicationInput
) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "Authentication required",
    };
  }

  const { data: roles, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (roleError) {
    if (process.env.NODE_ENV === "development") {
      console.error("[submitApplication] Worker role lookup failed", JSON.stringify({
        code: roleError.code,
        message: roleError.message,
        details: roleError.details,
        hint: roleError.hint,
      }));
    }
    return { success: false, error: "Worker account could not be verified. Please try again." };
  }

  if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
    return { success: false, error: "A worker account is required to apply for a job." };
  }

  if (
    !input.jobId ||
    !Number.isFinite(input.proposedPrice) ||
    input.proposedPrice < 0
  ) {
    return {
      success: false,
      error: "Invalid job ID or proposed price",
    };
  }

  const { data, error } = await supabase.rpc("submit_application", {
    p_job_id: input.jobId,
    p_proposed_price: input.proposedPrice,
    p_message: input.message?.trim() || null,
  });

  if (error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: true,
    applicationId: data,
  };
}

// Retrieve applications for a particular job owned by the authenticated customer
export async function getJobApplications(
  jobId: string
): Promise<JobApplicationsResult> {
  const cleanJobId = typeof jobId === "string" ? jobId.trim() : "";

  if (!cleanJobId) {
    return {
      success: false,
      error: "Job ID is required",
    };
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required",
      };
    }

    const { data: ownedJob, error: ownershipError } = await supabase
      .from("jobs")
      .select("id")
      .eq("id", cleanJobId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (ownershipError) {
      logSupabaseError("getJobApplications ownership", ownershipError);
      return {
        success: false,
        error: "Job not found or unavailable.",
      };
    }

    if (!ownedJob) {
      return {
        success: false,
        error: "Job not found or unavailable.",
      };
    }

    const applications: JobApplication[] = [];
    const pageSize = 200;
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from("applications")
        .select(`
          id,
          job_id,
          professional_id,
          proposed_price,
          message,
          status,
          created_at,
          updated_at,
          professional:profiles (
            id,
            full_name,
            avatar_url,
            city,
            area,
            bio
          )
        `)
        .eq("job_id", cleanJobId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) {
        logSupabaseError("getJobApplications", error);
        return {
          success: false,
          error: "Could not load applications for this job.",
        };
      }

      const page = (data ?? []) as unknown as JobApplication[];
      applications.push(...page);

      if (page.length < pageSize) break;
      from += page.length;
    }

    return {
      success: true,
      applications,
    };
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[getJobApplications] Unexpected failure", {
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
    return {
      success: false,
      error: "Could not load applications for this job.",
    };
  }
}

// Retrieve every application submitted to jobs owned by the authenticated customer
export async function getMyApplications(): Promise<CustomerApplicationsResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required",
      };
    }

    const ownedJobs: OwnedJobRow[] = [];
    const jobPageSize = 200;
    let jobFrom = 0;

    while (true) {
      const { data, error } = await supabase
        .from("jobs")
        .select("id, title, status, currency")
        .eq("customer_id", user.id)
        .order("id", { ascending: true })
        .range(jobFrom, jobFrom + jobPageSize - 1);

      if (error) {
        logSupabaseError("getMyApplications owned jobs", error);
        return {
          success: false,
          error: "Could not load your applications.",
        };
      }

      const page = (data ?? []) as unknown as OwnedJobRow[];
      ownedJobs.push(...page);

      if (page.length < jobPageSize) break;
      jobFrom += page.length;
    }

    if (ownedJobs.length === 0) {
      return {
        success: true,
        applications: [],
      };
    }

    const ownedJobMap = new Map(ownedJobs.map((job) => [job.id, job]));
    const ownedJobIds = ownedJobs.map((job) => job.id);
    const applications: CustomerApplication[] = [];
    const jobBatchSize = 100;
    const applicationPageSize = 200;

    for (let index = 0; index < ownedJobIds.length; index += jobBatchSize) {
      const jobIdBatch = ownedJobIds.slice(index, index + jobBatchSize);
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from("applications")
          .select(`
            id,
            job_id,
            professional_id,
            proposed_price,
            message,
            status,
            created_at,
            updated_at,
            professional:profiles (
              id,
              full_name,
              avatar_url,
              city,
              area,
              bio
            )
          `)
          .in("job_id", jobIdBatch)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, from + applicationPageSize - 1);

        if (error) {
          logSupabaseError("getMyApplications", error);
          return {
            success: false,
            error: "Could not load your applications.",
          };
        }

        const page = (data ?? []) as unknown as ApplicationRow[];

        for (const application of page) {
          const job = ownedJobMap.get(application.job_id);
          if (!job) continue;

          applications.push({
            ...application,
            job,
          });
        }

        if (page.length < applicationPageSize) break;
        from += page.length;
      }
    }

    applications.sort((first, second) => {
      const firstTime = new Date(first.created_at).getTime();
      const secondTime = new Date(second.created_at).getTime();

      if (Number.isFinite(firstTime) && Number.isFinite(secondTime)) {
        const timeDifference = secondTime - firstTime;
        if (timeDifference !== 0) return timeDifference;
      }

      return second.id.localeCompare(first.id);
    });

    return {
      success: true,
      applications,
    };
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[getMyApplications] Unexpected failure", {
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
    return {
      success: false,
      error: "Could not load your applications.",
    };
  }
}

// Accept or reject a worker application belonging to one of the customer's jobs
export async function decideApplication(
  applicationId: string,
  decision: ApplicationDecision
): Promise<ApplicationDecisionResult> {
  const cleanApplicationId =
    typeof applicationId === "string" ? applicationId.trim() : "";

  if (!cleanApplicationId) {
    return {
      success: false,
      error: "Application ID is required",
    };
  }

  if (decision !== "ACCEPTED" && decision !== "REJECTED") {
    return {
      success: false,
      error: "Invalid application decision",
    };
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required",
      };
    }

    const { data: application, error: applicationError } = await supabase
      .from("applications")
      .select("id, job_id, status")
      .eq("id", cleanApplicationId)
      .maybeSingle();

    if (applicationError) {
      logSupabaseError("decideApplication application lookup", applicationError);
      return {
        success: false,
        error: "Could not verify this application. Please try again.",
      };
    }

    if (!application) {
      return {
        success: false,
        error: "Application not found or unavailable.",
      };
    }

    const applicationRow = application as unknown as ApplicationOwnershipRow;

    const { data: ownedJob, error: ownershipError } = await supabase
      .from("jobs")
      .select("id")
      .eq("id", applicationRow.job_id)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (ownershipError) {
      logSupabaseError("decideApplication ownership", ownershipError);
      return {
        success: false,
        error: "Could not verify this application. Please try again.",
      };
    }

    if (!ownedJob) {
      return {
        success: false,
        error: "Application not found or unavailable.",
      };
    }

    if (String(applicationRow.status).toUpperCase() !== "PENDING") {
      return {
        success: false,
        error: "Only pending applications can be reviewed.",
      };
    }

    const { data, error } = await supabase.rpc("decide_application", {
      p_application_id: cleanApplicationId,
      p_decision: decision,
    });

    if (error) {
      logSupabaseError("decideApplication RPC", error);
      return {
        success: false,
        error: "Application decision could not be completed.",
      };
    }

    if (!data) {
      return {
        success: false,
        error: "Application decision could not be completed",
      };
    }

    return {
      success: true,
      message:
        decision === "ACCEPTED"
          ? "Application accepted successfully"
          : "Application rejected successfully",
    };
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[decideApplication] Unexpected failure", {
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
    return {
      success: false,
      error: "Application decision could not be completed.",
    };
  }
}

// Withdraw a pending application
export async function withdrawApplication(applicationId: string) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "Authentication required",
    };
  }

  if (!applicationId) {
    return {
      success: false,
      error: "Application ID is required",
    };
  }

  const { data, error } = await supabase.rpc(
    "withdraw_application",
    {
      p_application_id: applicationId,
    }
  );

  if (error) {
    return {
      success: false,
      error: error.message,
    };
  }

  if (!data) {
    return {
      success: false,
      error: "Application withdrawal could not be completed",
    };
  }

  return {
    success: true,
    message: "Application withdrawn successfully",
  };
}
