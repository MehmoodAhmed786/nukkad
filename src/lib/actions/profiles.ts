
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function logProfileError(context: string, error: unknown) {
  if (process.env.NODE_ENV !== "development") return;
  const details = error && typeof error === "object"
    ? error as { code?: unknown; message?: unknown }
    : null;
  const code = typeof details?.code === "string" ? details.code : undefined;
  const message = error instanceof Error
    ? error.message
    : typeof details?.message === "string"
      ? details.message
      : "Unknown error";
  console.error(`[profiles] ${context}`, code ? { code, message } : message);
}

export async function getMyProfile() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false as const,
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
    .maybeSingle();

  if (error) {
    logProfileError("getMyProfile profile query failed", error);
    return {
      success: false as const,
      profile: null,
      error: "Your profile couldn’t be loaded right now. Please try again.",
    };
  }

  if (!data) {
    return {
      success: false as const,
      profile: null,
      profileMissing: true,
      error: "Your worker profile hasn’t been set up yet.",
    };
  }

  // Retrieve own private phone number as a best-effort lookup. Missing phone
  // RPC access or failures must not block the public profile.
  let phone: string | null = null;
  try {
    const { data: phoneData, error: phoneError } = await supabase.rpc(
      "get_authorized_profile_phone",
      { p_profile_id: user.id }
    );

    if (phoneError) {
      logProfileError("phone lookup failed", phoneError);
    } else {
      phone = phoneData ?? null;
    }
  } catch (phoneLookupError) {
    logProfileError("phone lookup threw", phoneLookupError);
  }

  return {
    success: true as const,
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
    logProfileError("getProfileById profile query failed", error);
    return {
      success: false,
      profile: null,
      error: "This profile couldn’t be loaded right now. Please try again.",
    };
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
    return { success: false as const, error: "Authentication required" };
  }

  if (input.full_name !== undefined && !input.full_name.trim()) {
    return { success: false as const, error: "Full name cannot be empty" };
  }

  const fieldLimits = [
    ["Full name", input.full_name, 100],
    ["City", input.city, 100],
    ["Area", input.area, 100],
    ["Bio", input.bio, 1000],
  ] as const;
  for (const [label, value, limit] of fieldLimits) {
    if (value !== undefined && value !== null && value.length > limit) {
      return { success: false as const, error: `${label} must be ${limit} characters or fewer` };
    }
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

  const { data: updatedRow, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    logProfileError("updateMyProfile update failed", error);
    return {
      success: false as const,
      error: "Your profile couldn’t be saved right now. Please try again.",
    };
  }

  if (!updatedRow) {
    return {
      success: false as const,
      profileMissing: true,
      error: "Your worker profile hasn’t been set up yet.",
    };
  }

  // public.profiles is the source of truth. Mirror the saved name into auth
  // metadata so legacy metadata readers stay in sync, without failing the
  // profile update if this secondary sync does not succeed.
  if (input.full_name !== undefined) {
    try {
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { full_name: input.full_name.trim() },
      });
      if (metadataError) {
        logProfileError("auth metadata name sync failed", metadataError);
      }
    } catch (syncError) {
      logProfileError("auth metadata name sync failed", syncError);
    }
  }

  revalidatePath("/worker/profile");
  revalidatePath("/worker/dashboard");

  // Return updated profile through the authorized read action
  const result = await getMyProfile();

  if (!result.success) {
    return {
      success: false as const,
      ...("profileMissing" in result && result.profileMissing
        ? { profileMissing: true }
        : {}),
      error: result.error ?? "Your profile was saved, but it couldn’t be reloaded. Please refresh the page.",
    };
  }

  return { success: true as const, profile: result.profile };
}
