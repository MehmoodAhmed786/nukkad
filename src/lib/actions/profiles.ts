"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateProfileUpdate } from "@/lib/profiles/validation";
import type {
  CustomerProfile,
  MyProfileResult,
  PublicProfile,
  PublicProfileResult,
  UpdateMyProfileInput,
  UpdateMyProfileResult,
} from "@/lib/profiles/types";

type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

function logSupabaseError(scope: string, error: SupabaseErrorLike) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Supabase query failed`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function logUnexpectedError(scope: string, error: unknown) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Unexpected failure`, {
    message: error instanceof Error ? error.message : "Unknown error",
  });
}

// Get the currently authenticated user's profile.
export async function getMyProfile(): Promise<MyProfileResult> {
  try {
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
      .select(
        "id, full_name, avatar_url, city, area, bio, created_at, updated_at"
      )
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      logSupabaseError("getMyProfile", error);

      return {
        success: false,
        profile: null,
        error: "Could not load your profile.",
      };
    }

    if (!data) {
      return {
        success: false,
        profile: null,
        error: "Your profile could not be found.",
      };
    }

    // Phone is private and must be retrieved through the authorized RPC.
    // A phone lookup failure should not prevent loading the profile.
    let phone: string | null = null;

    try {
      const { data: phoneData, error: phoneError } = await supabase.rpc(
        "get_authorized_profile_phone",
        { p_profile_id: user.id }
      );

      if (phoneError) {
        logSupabaseError("getMyProfile phone", phoneError);
      } else {
        phone =
          typeof phoneData === "string" && phoneData.trim()
            ? phoneData.trim()
            : null;
      }
    } catch (error) {
      logUnexpectedError("getMyProfile phone", error);
    }

    const profile: CustomerProfile = {
      ...(data as unknown as Omit<CustomerProfile, "phone">),
      phone,
    };

    return {
      success: true,
      profile,
    };
  } catch (error) {
    logUnexpectedError("getMyProfile", error);

    return {
      success: false,
      profile: null,
      error: "Could not load your profile.",
    };
  }
}

// Get another user's public profile.
export async function getProfileById(
  profileId: string
): Promise<PublicProfileResult> {
  const cleanProfileId =
    typeof profileId === "string" ? profileId.trim() : "";

  if (!cleanProfileId) {
    return {
      success: false,
      profile: null,
      error: "Profile not found or unavailable.",
    };
  }

  try {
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
      .eq("id", cleanProfileId)
      .maybeSingle();

    if (error) {
      logSupabaseError("getProfileById", error);

      return {
        success: false,
        profile: null,
        error: "Could not load this profile.",
      };
    }

    if (!data) {
      return {
        success: false,
        profile: null,
        error: "Profile not found or unavailable.",
      };
    }

    return {
      success: true,
      profile: data as unknown as PublicProfile,
    };
  } catch (error) {
    logUnexpectedError("getProfileById", error);

    return {
      success: false,
      profile: null,
      error: "Could not load this profile.",
    };
  }
}

// Update the currently authenticated user's profile.
export async function updateMyProfile(
  input: UpdateMyProfileInput
): Promise<UpdateMyProfileResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required",
      };
    }

    const validation = validateProfileUpdate(input);

    if (!validation.valid) {
      return {
        success: false,
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      };
    }

    const updates: Record<string, string | null> = {
      full_name: validation.values.full_name,
    };

    if (validation.values.city !== undefined) {
      updates.city = validation.values.city;
    }

    if (validation.values.area !== undefined) {
      updates.area = validation.values.area;
    }

    if (validation.values.bio !== undefined) {
      updates.bio = validation.values.bio;
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedRow, error: updateError } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (updateError) {
      logSupabaseError("updateMyProfile", updateError);

      return {
        success: false,
        error: "Could not save your profile changes.",
      };
    }

    if (!updatedRow) {
      return {
        success: false,
        error:
          "We could not confirm your profile update. Refresh the page and try again.",
      };
    }

    // Keep auth metadata in sync with the profile name.
    // The profiles table remains the source of truth.
    if (validation.values.full_name !== undefined) {
      try {
        const { error: metadataError } = await supabase.auth.updateUser({
          data: {
            full_name: validation.values.full_name,
          },
        });

        if (metadataError) {
          logSupabaseError("updateMyProfile metadata sync", metadataError);
        }
      } catch (error) {
        logUnexpectedError("updateMyProfile metadata sync", error);
      }
    }

    revalidatePath("/worker/profile");
    revalidatePath("/worker/dashboard");

    const refreshedProfile = await getMyProfile();

    if (!refreshedProfile.success) {
      return {
        success: false,
        error:
          "Your changes were saved, but your profile could not be reloaded. Refresh the page to see them.",
      };
    }

    return {
      success: true,
      profile: refreshedProfile.profile,
      message: "Profile updated successfully.",
    };
  } catch (error) {
    logUnexpectedError("updateMyProfile", error);

    return {
      success: false,
      error: "Could not save your profile changes.",
    };
  }
}