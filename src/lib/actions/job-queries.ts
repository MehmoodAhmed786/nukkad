
"use server";

import { createClient } from "@/lib/supabase/server";

export async function getOpenJobs(page = 1, pageSize = 10) {
  const supabase = await createClient();

  // Validate pagination
  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(50, Math.max(1, Math.floor(pageSize)));

  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;

  const { data, error, count } = await supabase
    .from("jobs")
    .select(`
      id,
      title,
      description,
      type,
      status,
      city,
      area,
      budget_min,
      budget_max,
      currency,
      scheduled_at,
      created_at,
      categories (
        id,
        name,
        slug
      ),
      job_required_skills (
        skills (
          id,
          name,
          slug
        )
      )
    `, { count: "exact" })
    .eq("status", "OPEN")
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    return {
      success: false,
      error: error.message,
      jobs: [],
      total: 0,
    };
  }

  return {
    success: true,
    jobs: data,
    total: count ?? 0,
    page: safePage,
    pageSize: safePageSize,
  };
}


export async function getJobById(jobId: string) {
  if (!jobId) {
    return {
      success: false,
      error: "Job ID is required",
      job: null,
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("jobs")
    .select(`
      id,
      title,
      description,
      type,
      status,
      city,
      area,
      budget_min,
      budget_max,
      currency,
      scheduled_at,
      created_at,
      categories (
        id,
        name,
        slug
      ),
      job_required_skills (
        skills (
          id,
          name,
          slug
        )
      )
    `)
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    return {
      success: false,
      error: error.message,
      job: null,
    };
  }

  if (!data) {
    return {
      success: false,
      error: "Job not found or unavailable",
      job: null,
    };
  }

  return {
    success: true,
    job: data,
  };
}
