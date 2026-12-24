
"use server";

import { createClient } from "@/lib/supabase/server";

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

export async function createJob(input: CreateJobInput) {
  const supabase = await createClient();

  // Verify authenticated user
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

  // Call secure database function
  const { data: jobId, error } = await supabase.rpc(
    "create_job",
    {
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
    }
  );

  if (error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: true,
    jobId,
    message: "Job created successfully",
  };
}
