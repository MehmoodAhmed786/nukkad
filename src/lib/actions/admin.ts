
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

export async function getPendingSkillReviews(offset = 0, pageSize = PAGE_SIZE) {
  try {
    const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    const safePageSize = Number.isInteger(pageSize) ? Math.min(PAGE_SIZE, Math.max(1, pageSize)) : PAGE_SIZE;
    const { supabase } = await requireAdmin();
    const { data, error, count } = await supabase
      .from("professional_skills")
      .select("id, professional_id, skill_id, status, created_at, admin_notes", { count: "exact" })
      .eq("status", "PENDING")
      .order("created_at", { ascending: true })
      .range(safeOffset, safeOffset + safePageSize - 1);

    if (error) throw error;
    const rows = data ?? [];
    const skillIds = [...new Set(rows.map((row) => row.skill_id))];
    const professionalIds = [...new Set(rows.map((row) => row.professional_id))];

    if (rows.length === 0) {
      return { success: true as const, requests: [], total: count ?? 0, offset: safeOffset };
    }

    const [skillsResult, profilesResult] = await Promise.all([
      supabase.from("skills").select("id, name, slug").in("id", skillIds),
      supabase.from("profiles").select("id, full_name").in("id", professionalIds),
    ]);

    if (skillsResult.error) throw skillsResult.error;
    if (profilesResult.error) throw profilesResult.error;

    const skillById = new Map((skillsResult.data ?? []).map((skill) => [skill.id, skill]));
    const profileById = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));

    return {
      success: true as const,
      requests: rows.map((row) => ({
        id: row.id,
        professionalId: row.professional_id,
        workerName: profileById.get(row.professional_id)?.full_name ?? null,
        skillId: row.skill_id,
        skillName: skillById.get(row.skill_id)?.name ?? null,
        status: row.status,
        createdAt: row.created_at,
        adminNotes: row.admin_notes,
      })),
      total: count ?? 0,
      offset: safeOffset,
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Skill review requests could not be loaded.",
      requests: [],
      total: 0,
      offset: 0,
    };
  }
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
