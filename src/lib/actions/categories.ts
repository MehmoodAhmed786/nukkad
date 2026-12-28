
"use server";

import { createClient } from "@/lib/supabase/server";

export async function getCategories() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description, icon")
    .eq("is_active", true)
    .order("name");

  if (error) {
    return { success: false, categories: [], error: error.message };
  }

  return { success: true, categories: data };
}

export async function getCategoryBySlug(slug: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description, icon")
    .eq("slug", slug)
    .eq("is_active", true)
    .single();

  if (error) {
    return { success: false, category: null, error: error.message };
  }

  return { success: true, category: data };
}

export async function getCategorySkills(categoryId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("skills")
    .select("id, name, slug, description, category_id")
    .eq("category_id", categoryId)
    .eq("is_active", true)
    .order("name");

  if (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[getCategorySkills] Supabase query failed", {
        categoryId,
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
    }
    return { success: false, skills: [], error: error.message };
  }

  return { success: true, skills: data };
}
