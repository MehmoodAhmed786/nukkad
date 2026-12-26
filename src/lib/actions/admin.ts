
"use server";

import { requireAdmin } from "@/lib/admin/require-admin";

const PAGE_SIZE = 50;

async function fetchTable(
  table: string,
  page = 0
) {
  try {
    const { supabase } = await requireAdmin();

    const { data, error, count } = await supabase
      .from(table)
      .select("*", { count: "exact" })
      .range(
        page * PAGE_SIZE,
        (page + 1) * PAGE_SIZE - 1
      );

    if (error) throw error;

    return {
      success: true,
      data: data ?? [],
      total: count ?? 0,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error
        ? error.message
        : "Request failed",
      data: [],
      total: 0,
    };
  }
}

// Dashboard statistics
export async function getAdminOverview() {
  try {
    const { supabase } = await requireAdmin();

    const tables = [
      "profiles",
      "jobs",
      "applications",
      "professional_skills",
      "categories",
      "job_cancellation_requests",
    ];

    const results = await Promise.all(
      tables.map((table) =>
        supabase
          .from(table)
          .select("*", { count: "exact", head: true })
      )
    );

    const errors = results.filter((r) => r.error);

    if (errors.length) {
      throw new Error("Could not load dashboard statistics");
    }

    return {
      success: true,
      stats: Object.fromEntries(
        tables.map((table, i) => [
          table,
          results[i].count ?? 0,
        ])
      ),
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed",
    };
  }
}

// User management
export async function getAdminUsers(page = 0) {
  return fetchTable("profiles", page);
}

// Job management
export async function getAdminJobs(page = 0) {
  return fetchTable("jobs", page);
}

// Application management
export async function getAdminApplications(page = 0) {
  return fetchTable("applications", page);
}

// Skill verification management
export async function getAdminSkills(page = 0) {
  return fetchTable("professional_skills", page);
}

// Category management
export async function getAdminCategories(page = 0) {
  return fetchTable("categories", page);
}

// Cancellation management
export async function getAdminCancellations(page = 0) {
  return fetchTable("job_cancellation_requests", page);
}

// Verify a professional's skill
export async function verifyProfessionalSkill(skillId: string) {
  try {
    if (!skillId) throw new Error("Skill ID required");

    const { supabase, user } = await requireAdmin();

    const { data, error } = await supabase
      .from("professional_skills")
      .update({
        status: "VERIFIED",
        verified_by: user.id,
        verified_at: new Date().toISOString(),
      })
      .eq("id", skillId)
      .select()
      .single();

    if (error) throw error;

    return { success: true, data };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Verification failed",
    };
  }
}
