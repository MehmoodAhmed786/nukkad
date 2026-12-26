
"use server";

import { createClient } from "@/lib/supabase/server";

export async function requestSkill(skillId: string) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Authentication required" };
  }

  const { data: existing } = await supabase
    .from("professional_skills")
    .select("id, status")
    .eq("professional_id", user.id)
    .eq("skill_id", skillId)
    .in("status", ["PENDING", "VERIFIED"]);

  if (existing?.length) {
    return {
      success: false,
      error: "Skill already requested or verified",
    };
  }

  const { error } = await supabase
    .from("professional_skills")
    .insert({
      professional_id: user.id,
      skill_id: skillId,
      status: "PENDING",
    });

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, message: "Skill request submitted" };
}


export async function reviewSkill(
  requestId: string,
  status: "VERIFIED" | "REJECTED" | "REVOKED",
  notes?: string
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Authentication required" };
  }

  const { error } = await supabase
    .from("professional_skills")
    .update({
      status,
      verified_by: user.id,
      verified_at: new Date().toISOString(),
      admin_notes: notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, message: "Skill status updated" };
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
