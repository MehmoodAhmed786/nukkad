
"use server";

import { createClient } from "@/lib/supabase/server";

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
