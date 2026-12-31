
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function requestSkill(skillId: string)  {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

 
  if (!user) {
    return {
      success: false as const,
      error: "Authentication required",
    };
  }

  const { data: existing, error: existingError } = await supabase
    .from("professional_skills")
    .select("id, status")
    .eq("professional_id", user.id)
    .eq("skill_id", skillId)
    .in("status", ["PENDING", "VERIFIED"]);

  if (existingError) {
    return {
      success: false as const,
      error: existingError.message,
    };
  }

  if (existing?.length) {
    return {
      success: false as const,
      error: "Skill already requested or verified",
    };
  }

  const { data, error } = await supabase
    .from("professional_skills")
    .insert({
      professional_id: user.id,
      skill_id: skillId,
      status: "PENDING",
    })
    .select("id, skill_id, status, created_at")
    .single();

  if (error || !data) {
    return {
      success: false as const,
      error: error?.message ?? "Failed to request skill",
    };
  }

  return {
    success: true as const,
    message: "Skill request submitted",
    request: data,
  };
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
export async function getWorkerSkillPageData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false as const,
      error: "Authentication required",
    };
  }

  const [
    { data: records, error: recordsError },
    { data: catalogue, error: catalogueError },
  ] = await Promise.all([
    supabase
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
      .eq("professional_id", user.id)
      .order("created_at", { ascending: false }),

    supabase
      .from("skills")
      .select(`
        id,
        name,
        slug,
        description,
        category_id
      `)
      .order("name"),
  ]);

  return {
    success: true as const,
    records: records ?? [],
    catalogue: catalogue ?? [],
    recordsError: recordsError?.message ?? null,
    catalogueError: catalogueError?.message ?? null,
  };
}