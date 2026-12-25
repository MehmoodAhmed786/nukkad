
"use server";

import { createClient } from "@/lib/supabase/server";

export async function getMyProfile() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      profile: null,
      error: "Authentication required",
    };
  }

  // Retrieve public profile fields
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, avatar_url, city, area, bio, created_at, updated_at"
    )
    .eq("id", user.id)
    .single();

  if (error) {
    return { success: false, profile: null, error: error.message };
  }

  // Retrieve own private phone number
  const { data: phone, error: phoneError } = await supabase.rpc(
    "get_authorized_profile_phone",
    { p_profile_id: user.id }
  );

  if (phoneError) {
    return {
      success: false,
      profile: null,
      error: phoneError.message,
    };
  }

  return {
    success: true,
    profile: { ...data, phone },
  };
}

export async function getProfileById(profileId: string) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      profile: null,
      error: "Authentication required",
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url, city, area, bio, created_at")
    .eq("id", profileId)
    .single();

  if (error) {
    return { success: false, profile: null, error: error.message };
  }

  return { success: true, profile: data };
}

export async function updateMyProfile(input: {
  full_name?: string;
  phone?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  area?: string | null;
  bio?: string | null;
}) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Authentication required" };
  }

  if (input.full_name !== undefined && !input.full_name.trim()) {
    return { success: false, error: "Full name cannot be empty" };
  }

  const updates = {
    ...(input.full_name !== undefined && {
      full_name: input.full_name.trim(),
    }),
    ...(input.phone !== undefined && { phone: input.phone }),
    ...(input.avatar_url !== undefined && {
      avatar_url: input.avatar_url,
    }),
    ...(input.city !== undefined && { city: input.city }),
    ...(input.area !== undefined && { area: input.area }),
    ...(input.bio !== undefined && { bio: input.bio }),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id);

  if (error) {
    return { success: false, error: error.message };
  }

  // Return updated profile through the authorized read action
  const result = await getMyProfile();

  if (!result.success) {
    return {
      success: false,
      error: result.error ?? "Profile updated, but retrieval failed",
    };
  }

  return { success: true, profile: result.profile };
}
