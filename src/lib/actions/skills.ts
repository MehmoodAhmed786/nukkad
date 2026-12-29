
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin/require-admin";

async function getWorkerClient() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false as const, error: "Authentication required" };
  }

  const { data: roles, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (roleError) {
    return { success: false as const, error: "Worker role could not be verified." };
  }

  if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
    return { success: false as const, error: "A worker account is required." };
  }

  return { success: true as const, supabase, user };
}

type RequestSkillResult =
  | {
      success: true;
      request: { id: string; status: string; created_at: string | null };
      message: string;
    }
  | { success: false; error: string };

type CancelPendingSkillRequestResult =
  | { success: true; message: string }
  | { success: false; error: string };

export async function getWorkerSkillPageData() {
  const auth = await getWorkerClient();
  if (!auth.success) return auth;

  const [recordsResult, catalogueResult] = await Promise.all([
    auth.supabase
      .from("professional_skills")
      .select(`
        id,
        skill_id,
        status,
        created_at,
        verified_at,
        admin_notes,
        skills (
          id,
          name,
          slug,
          description,
          category_id
        )
      `)
      .eq("professional_id", auth.user.id)
      .order("created_at", { ascending: false }),
    auth.supabase
      .from("skills")
      .select("id, name, slug, description, category_id")
      .eq("is_active", true)
      .order("name"),
  ]);

  return {
    success: true as const,
    records: recordsResult.error ? null : recordsResult.data ?? [],
    recordsError: recordsResult.error?.message ?? null,
    catalogue: catalogueResult.error ? null : catalogueResult.data ?? [],
    catalogueError: catalogueResult.error?.message ?? null,
  };
}

export async function requestSkill(skillId: string): Promise<RequestSkillResult> {
  const auth = await getWorkerClient();
  if (!auth.success) return auth;
  const { supabase, user } = auth;

  if (typeof skillId !== "string" || !skillId.trim()) {
    return { success: false, error: "Choose a skill from the active catalogue." };
  }

  const { data: skill, error: skillError } = await supabase
    .from("skills")
    .select("id")
    .eq("id", skillId)
    .eq("is_active", true)
    .maybeSingle();

  if (skillError) return { success: false, error: skillError.message };
  if (!skill) return { success: false, error: "This skill is not available for requests." };

  const { data: existing, error: existingError } = await supabase
    .from("professional_skills")
    .select("id, status")
    .eq("professional_id", user.id)
    .eq("skill_id", skillId)
    .in("status", ["PENDING", "VERIFIED"]);

  if (existingError) return { success: false, error: existingError.message };

  if (existing?.length) {
    return {
      success: false,
      error: "Skill already requested or verified",
    };
  }

  const { data: request, error } = await supabase
    .from("professional_skills")
    .insert({
      professional_id: user.id,
      skill_id: skillId,
      status: "PENDING",
    })
    .select("id, status, created_at")
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, request, message: "Skill request submitted" };
}

export async function cancelPendingSkillRequest(
  requestId: string,
): Promise<CancelPendingSkillRequestResult> {
  const auth = await getWorkerClient();
  if (!auth.success) return auth;

  if (typeof requestId !== "string" || !requestId.trim()) {
    return { success: false, error: "Choose a pending skill request to cancel." };
  }

  const { data, error } = await auth.supabase.rpc("cancel_pending_skill_request", {
    p_request_id: requestId,
  });

  if (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[skills] cancelPendingSkillRequest failed", JSON.stringify({
        code: error.code,
        message: error.message,
      }));
    }
    return { success: false, error: "The skill request could not be cancelled. Please try again." };
  }

  if (!data) {
    return {
      success: false,
      error: "This skill request is no longer pending or could not be cancelled.",
    };
  }

  revalidatePath("/worker/skills");
  revalidatePath("/worker/profile");
  revalidatePath("/worker/dashboard");
  revalidatePath("/admin/skills");

  return { success: true, message: "Skill request cancelled" };
}

export async function reviewSkill(
  requestId: string,
  status: "VERIFIED" | "REJECTED" | "REVOKED",
  notes?: string
) {
  try {
    if (!requestId || !["VERIFIED", "REJECTED", "REVOKED"].includes(status)) {
      return { success: false, error: "Invalid skill review request." };
    }

    const { supabase, user } = await requireAdmin();
    const reviewedAt = new Date().toISOString();
    const { data, error } = await supabase
      .from("professional_skills")
      .update({
        status,
        verified_by: user.id,
        verified_at: reviewedAt,
        admin_notes: notes?.trim() || null,
        updated_at: reviewedAt,
      })
      .eq("id", requestId)
      .eq("status", "PENDING")
      .select("id")
      .maybeSingle();

    if (error) return { success: false, error: error.message };
    if (!data) return { success: false, error: "This request is no longer pending." };

    revalidatePath("/admin/skills");
    revalidatePath("/worker/skills");
    revalidatePath("/worker/profile");
    revalidatePath("/worker/dashboard");

    return { success: true, message: "Skill status updated" };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Skill review failed.",
    };
  }
}

export async function getMySkills() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, skills: [], error: "Authentication required" };
  }

  const { data, error } = await supabase
    .from("professional_skills")
    .select(`
      id,
      status,
      created_at,
      verified_at,
      skills (
        id,
        name,
        slug,
        description,
        category_id
      )
    `)
    .eq("professional_id", user.id)
    .eq("status", "VERIFIED");

  if (error) {
    return { success: false, skills: [], error: error.message };
  }

  return { success: true, skills: data };
}

export async function getMySkillRequests() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, requests: [], error: "Authentication required" };
  }

  const { data, error } = await supabase
    .from("professional_skills")
    .select(`
      id,
      status,
      admin_notes,
      created_at,
      skills (
        id,
        name,
        slug
      )
    `)
    .eq("professional_id", user.id)
    .in("status", ["PENDING", "REJECTED", "REVOKED"])
    .order("created_at", { ascending: false });

  if (error) {
    return { success: false, requests: [], error: error.message };
  }

  return { success: true, requests: data };
}
