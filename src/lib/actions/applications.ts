
"use server";

import { createClient } from "@/lib/supabase/server";

export type SubmitApplicationInput = {
  jobId: string;
  proposedPrice: number;
  message?: string;
};

export type ApplicationDecision = "ACCEPTED" | "REJECTED";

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

// Retrieve applications for a particular job
export async function getJobApplications(jobId: string) {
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

  if (!jobId) {
    return {
      success: false,
      error: "Job ID is required",
    };
  }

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
    .eq("job_id", jobId)
    .order("created_at", { ascending: false });

  if (error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: true,
    applications: data,
  };
}

// Accept or reject a worker application
export async function decideApplication(
  applicationId: string,
  decision: ApplicationDecision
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

  if (!applicationId) {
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

  const { data, error } = await supabase.rpc("decide_application", {
    p_application_id: applicationId,
    p_decision: decision,
  });

  if (error) {
    return {
      success: false,
      error: error.message,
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
