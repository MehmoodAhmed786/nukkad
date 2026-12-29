
"use server";

import { createClient } from "@/lib/supabase/server";
import { normalizeJobTrackingStatus } from "@/lib/jobs/tracking";
import type { CustomerJob, CustomerJobResult, CustomerJobsResult } from "@/lib/jobs/types";

const CUSTOMER_JOB_SELECT = `
  id,
  title,
  description,
  type,
  status,
  city,
  area,
  address,
  budget_min,
  budget_max,
  currency,
  scheduled_at,
  created_at,
  updated_at,
  categories (
    id,
    name,
    slug
  )
`;

// =====================================================
// TYPES
// =====================================================

export type CreateJobInput = {
  categoryId: string;
  title: string;
  description: string;
  type: "SKILL" | "NO_SKILL";
  city: string;
  skillIds?: string[];
  area?: string | null;
  address?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  scheduledAt?: string | null;
};

export type UpdateJobInput = CreateJobInput & {
  jobId: string;
};

export type RequestJobCancellationInput = {
  jobId: string;
  reason?: string | null;
};

export type RespondToCancellationInput = {
  requestId: string;
  decision: "ACCEPTED" | "REJECTED";
};

export type CustomerDashboardStats = {
  totalJobsPosted: number;
  activeJobs: number;
  applicationsReceived: number;
  openJobs: number;
  assignedJobs: number;
  inProgressJobs: number;
  completedJobs: number;
  cancelledJobs: number;
};

export type CustomerDashboardStatsResult =
  | { success: true; stats: CustomerDashboardStats }
  | { success: false; error: string };

export type CustomerRecentJob = {
  id: string;
  title: string;
  status: string;
  city: string | null;
  area: string | null;
  budget_min: number | null;
  budget_max: number | null;
  currency: string | null;
  created_at: string;
  updated_at: string;
  categories: { id: string; name: string; slug: string } | { id: string; name: string; slug: string }[] | null;
};

export type CustomerRecentJobsResult =
  | { success: true; jobs: CustomerRecentJob[] }
  | { success: false; error: string };

// =====================================================
// SHARED AUTHENTICATION
// =====================================================

async function getAuthenticatedClient() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[jobs] Supabase session check failed", {
        authErrorName: error?.name ?? null,
        authErrorStatus: error && "status" in error ? error.status : null,
        userReturned: Boolean(user),
      });
    }
    return null;
  }

  return supabase;
}

// =====================================================
// SHARED ERROR RESPONSE
// =====================================================

function rpcError(error: { message: string }) {
  return {
    success: false as const,
    error: error.message,
  };
}

function authError() {
  return {
    success: false as const,
    error: "Authentication required",
  };
}

// =====================================================
// CUSTOMER DASHBOARD STATISTICS
// =====================================================

export async function getCustomerDashboardStats(): Promise<CustomerDashboardStatsResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authenticationError,
    } = await supabase.auth.getUser();

    if (authenticationError || !user) {
      return authError();
    }

    const pageSize = 500;
    const { data: firstPage, error: jobsError, count } = await supabase
      .from("jobs")
      .select("id, status", { count: "exact" })
      .eq("customer_id", user.id)
      .order("id")
      .range(0, pageSize - 1);

    if (jobsError) {
      return { success: false, error: "Could not load customer jobs." };
    }
    if (count === null) {
      return { success: false, error: "Could not confirm the number of customer jobs." };
    }

    const customerJobs = [...(firstPage ?? [])];
    const totalJobsPosted = count;

    let from = customerJobs.length;
    while (from < totalJobsPosted) {
      const { data: nextPage, error } = await supabase
        .from("jobs")
        .select("id, status")
        .eq("customer_id", user.id)
        .order("id")
        .range(from, from + pageSize - 1);

      if (error) {
        return { success: false, error: "Could not load customer jobs." };
      }

      if (!nextPage?.length) break;
      customerJobs.push(...nextPage);
      from += nextPage.length;
    }

    if (customerJobs.length < totalJobsPosted) {
      return { success: false, error: "Could not load all customer jobs." };
    }

    let openJobs = 0;
    let assignedJobs = 0;
    let inProgressJobs = 0;
    let completedJobs = 0;
    let cancelledJobs = 0;

    for (const job of customerJobs) {
      switch (normalizeJobTrackingStatus(job.status)) {
        case "OPEN":
          openJobs += 1;
          break;
        case "ASSIGNED":
          assignedJobs += 1;
          break;
        case "IN_PROGRESS":
          inProgressJobs += 1;
          break;
        case "COMPLETED":
          completedJobs += 1;
          break;
        case "CANCELLED":
          cancelledJobs += 1;
          break;
        default:
          break;
      }
    }

    const activeJobs = openJobs + assignedJobs + inProgressJobs;

    let applicationsReceived = 0;
    const jobIds = customerJobs.map((job) => job.id);
    const applicationBatchSize = 100;

    for (let index = 0; index < jobIds.length; index += applicationBatchSize) {
      const jobIdBatch = jobIds.slice(index, index + applicationBatchSize);
      const { count: applicationCount, error } = await supabase
        .from("applications")
        .select("id", { count: "exact", head: true })
        .in("job_id", jobIdBatch);

      if (error) {
        return { success: false, error: "Could not load applications for customer jobs." };
      }

      applicationsReceived += applicationCount ?? 0;
    }

    return {
      success: true,
      stats: {
        totalJobsPosted,
        activeJobs,
        applicationsReceived,
        openJobs,
        assignedJobs,
        inProgressJobs,
        completedJobs,
        cancelledJobs,
      },
    };
  } catch {
    return { success: false, error: "Could not load customer dashboard statistics." };
  }
}

export async function getMyRecentJobs(): Promise<CustomerRecentJobsResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authenticationError,
    } = await supabase.auth.getUser();

    if (authenticationError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data, error } = await supabase
      .from("jobs")
      .select(`
        id,
        title,
        status,
        city,
        area,
        budget_min,
        budget_max,
        currency,
        created_at,
        updated_at,
        categories (
          id,
          name,
          slug
        )
      `)
      .eq("customer_id", user.id)
      .order("created_at", { ascending: false })
      .limit(3);

    if (error) {
      return { success: false, error: "Could not load your recent jobs." };
    }

    return { success: true, jobs: (data ?? []) as CustomerRecentJob[] };
  } catch {
    return { success: false, error: "Could not load your recent jobs." };
  }
}

// =====================================================
// CUSTOMER JOBS
// =====================================================

export async function getMyJobs(): Promise<CustomerJobsResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authenticationError,
    } = await supabase.auth.getUser();

    if (authenticationError || !user) {
      return authError();
    }

    const pageSize = 200;
    const jobs: CustomerJob[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from("jobs")
        .select(CUSTOMER_JOB_SELECT)
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) {
        if (process.env.NODE_ENV === "development") {
          console.error("[getMyJobs] Supabase query failed", {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          });
        }
        return { success: false, error: "Could not load your jobs." };
      }

      const page = (data ?? []) as unknown as CustomerJob[];
      jobs.push(...page);

      if (page.length < pageSize) break;
      from += pageSize;
    }

    return { success: true, jobs };
  } catch {
    return { success: false, error: "Could not load your jobs." };
  }
}

export async function getMyJobById(jobId: string): Promise<CustomerJobResult> {
  if (!jobId) {
    return { success: false, error: "Job not found or unavailable." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authenticationError,
    } = await supabase.auth.getUser();

    if (authenticationError || !user) {
      return authError();
    }

    const { data, error } = await supabase
      .from("jobs")
      .select(CUSTOMER_JOB_SELECT)
      .eq("id", jobId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("[getMyJobById] Supabase query failed", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        });
      }
      return { success: false, error: "Could not load this job." };
    }

    if (!data) {
      return { success: false, error: "Job not found or unavailable." };
    }

    return { success: true, job: data as unknown as CustomerJob };
  } catch {
    return { success: false, error: "Could not load this job." };
  }
}

// =====================================================
// CREATE JOB
// =====================================================

export async function createJob(input: CreateJobInput) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data: jobId, error } = await supabase.rpc("create_job", {
    p_category_id: input.categoryId,
    p_title: input.title,
    p_description: input.description,
    p_type: input.type,
    p_city: input.city,
    p_skill_ids: input.skillIds ?? [],
    p_area: input.area ?? null,
    p_address: input.address ?? null,
    p_budget_min: input.budgetMin ?? null,
    p_budget_max: input.budgetMax ?? null,
    p_scheduled_at: input.scheduledAt ?? null,
  });

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    jobId,
    message: "Job created successfully",
  };
}

// =====================================================
// UPDATE JOB
// =====================================================

export async function updateJob(input: UpdateJobInput) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data, error } = await supabase.rpc("update_job", {
    p_job_id: input.jobId,
    p_category_id: input.categoryId,
    p_title: input.title,
    p_description: input.description,
    p_type: input.type,
    p_city: input.city,
    p_skill_ids: input.skillIds ?? [],
    p_area: input.area ?? null,
    p_address: input.address ?? null,
    p_budget_min: input.budgetMin ?? null,
    p_budget_max: input.budgetMax ?? null,
    p_scheduled_at: input.scheduledAt ?? null,
  });

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    data,
    message: "Job updated successfully",
  };
}

// =====================================================
// START JOB
// =====================================================

export async function startJob(jobId: string) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data, error } = await supabase.rpc("start_job", {
    p_job_id: jobId,
  });

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    data,
    message: "Job started successfully",
  };
}

// =====================================================
// COMPLETE JOB
// =====================================================

export async function completeJob(jobId: string) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data, error } = await supabase.rpc("complete_job", {
    p_job_id: jobId,
  });

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    data,
    message: "Job completed successfully",
  };
}

// =====================================================
// CANCEL OPEN JOB
// =====================================================

export async function cancelOpenJob(jobId: string) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data, error } = await supabase.rpc("cancel_open_job", {
    p_job_id: jobId,
  });

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    data,
    message: "Job cancelled successfully",
  };
}

// =====================================================
// REQUEST MUTUAL CANCELLATION
// =====================================================

export async function requestJobCancellation(
  input: RequestJobCancellationInput
) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data: requestId, error } = await supabase.rpc(
    "request_job_cancellation",
    {
      p_job_id: input.jobId,
      p_reason: input.reason ?? null,
    }
  );

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    requestId,
    message: "Cancellation request submitted successfully",
  };
}

// =====================================================
// RESPOND TO MUTUAL CANCELLATION
// =====================================================

export async function respondToCancellation(
  input: RespondToCancellationInput
) {
  const supabase = await getAuthenticatedClient();

  if (!supabase) {
    return authError();
  }

  const { data, error } = await supabase.rpc(
    "respond_to_cancellation",
    {
      p_request_id: input.requestId,
      p_decision: input.decision,
    }
  );

  if (error) {
    return rpcError(error);
  }

  return {
    success: true as const,
    data,
    message: "Cancellation response submitted successfully",
  };
}
