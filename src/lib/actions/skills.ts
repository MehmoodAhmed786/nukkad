"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type RequestSkillResult =
  | {
      success: true;
      request: {
        id: string;
        skill_id: string;
        status: string;
        created_at: string | null;
      };
      message: string;
    }
  | { success: false; error: string };

type CancelPendingSkillRequestResult =
  | { success: true; message: string }
  | { success: false; error: string };

async function getWorkerClient() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false as const,
      error: "Authentication required",
    };
  }

  const { data: roles, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (roleError) {
    return {
      success: false as const,
      error: "Worker role could not be verified.",
    };
  }

  if (!roles?.some(({ role }) => role === "worker")) {
    return {
      success: false as const,
      error: "A worker account is required.",
    };
  }

  return {
    success: true as const,
    supabase,
    user,
  };
}

// Load worker skill records and active catalogue.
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
    records: recordsResult.data ?? [],
    recordsError: recordsResult.error?.message ?? null,
    catalogue: catalogueResult.data ?? [],
    catalogueError: catalogueResult.error?.message ?? null,
  };
}

// Submit a skill verification request.
export async function requestSkill(
  skillId: string
): Promise<RequestSkillResult> {
  const auth = await getWorkerClient();

  if (!auth.success) return auth;

  const { supabase, user } = auth;

  if (typeof skillId !== "string" || !skillId.trim()) {
    return {
      success: false,
      error: "Choose a skill from the active catalogue.",
    };
  }

  const cleanSkillId = skillId.trim();

  const { data: skill, error: skillError } = await supabase
    .from("skills")
    .select("id")
    .eq("id", cleanSkillId)
    .eq("is_active", true)
    .maybeSingle();

  if (skillError) {
    return {
      success: false,
      error: skillError.message,
    };
  }

  if (!skill) {
    return {
      success: false,
      error: "This skill is not available for requests.",
    };
  }

  const { data: existing, error: existingError } = await supabase
    .from("professional_skills")
    .select("id, status")
    .eq("professional_id", user.id)
    .eq("skill_id", cleanSkillId)
    .in("status", ["PENDING", "VERIFIED"]);

  if (existingError) {
    return {
      success: false,
      error: existingError.message,
    };
  }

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
      skill_id: cleanSkillId,
      status: "PENDING",
    })
    .select("id, skill_id, status, created_at")
    .single();

  if (error || !request) {
    return {
      success: false,
      error: error?.message ?? "Failed to request skill",
    };
  }

  revalidatePath("/worker/skills");
  revalidatePath("/worker/profile");
  revalidatePath("/worker/dashboard");

  return {
    success: true,
    request,
    message: "Skill request submitted",
  };
}

// Cancel a pending skill verification request.
export async function cancelPendingSkillRequest(
  requestId: string
): Promise<CancelPendingSkillRequestResult> {
  const auth = await getWorkerClient();

  if (!auth.success) return auth;

  if (typeof requestId !== "string" || !requestId.trim()) {
    return {
      success: false,
      error: "Choose a pending skill request to cancel.",
    };
  }

  const { data, error } = await auth.supabase.rpc(
    "cancel_pending_skill_request",
    {
      p_request_id: requestId.trim(),
    }
  );

  if (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[skills] cancelPendingSkillRequest failed", {
        code: error.code,
        message: error.message,
      });
    }

    return {
      success: false,
      error: "The skill request could not be cancelled. Please try again.",
    };
  }

  if (!data) {
    return {
      success: false,
      error:
        "This skill request is no longer pending or could not be cancelled.",
    };
  }

  revalidatePath("/worker/skills");
  revalidatePath("/worker/profile");
  revalidatePath("/worker/dashboard");

  return {
    success: true,
    message: "Skill request cancelled",
  };
}

// Get the worker's verified skills.
export async function getMySkills() {
  const auth = await getWorkerClient();

  if (!auth.success) {
    return {
      success: false,
      skills: [],
      error: auth.error,
    };
  }

  const { supabase, user } = auth;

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
    return {
      success: false,
      skills: [],
      error: error.message,
    };
  }

  return {
    success: true,
    skills: data ?? [],
  };
}

// Get pending, rejected and revoked skill requests.
export async function getMySkillRequests() {
  const auth = await getWorkerClient();

  if (!auth.success) {
    return {
      success: false,
      requests: [],
      error: auth.error,
    };
  }

  const { supabase, user } = auth;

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
    return {
      success: false,
      requests: [],
      error: error.message,
    };
  }

  return {
    success: true,
    requests: data ?? [],
  };
}