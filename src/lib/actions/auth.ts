"use server";

import { createClient } from "@/lib/supabase/server";

export type SignupAccountType = "hirer" | "worker";

function registrationExceptionMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/project.?s URL and API key are required|supabase.*url.*api key/i.test(message)) {
    return "Supabase is not configured for this app environment. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.";
  }
  if (/fetch failed|failed to fetch|network|timed? ?out|econn|enotfound/i.test(message)) {
    return "KaamHub could not reach Supabase. Check your connection and try again.";
  }
  return "Supabase did not confirm account creation. Check whether an account already exists before trying again.";
}

export async function registerUser(
  fullName: string,
  email: string,
  password: string,
  accountType: SignupAccountType
) {
  if (typeof fullName !== "string" || typeof email !== "string" || typeof password !== "string") {
    return { success: false as const, error: "Enter your name, email, and password." };
  }
  const cleanName = fullName.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { success: false as const, error: "Enter a name and valid email address." };
  }
  if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return { success: false as const, error: "Password must be at least 8 characters and include uppercase, lowercase, and a number." };
  }
  if (accountType !== "hirer" && accountType !== "worker") {
    return { success: false as const, error: "Choose Customer or Expert." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
          // This is a signup preference only. Authorization still comes from
          // set_my_account_type and user_roles, never from user metadata.
          account_type: accountType,
        },
      },
    });

    if (error) return { success: false as const, error: error.message };

    return {
      success: true as const,
      user: data.user,
      needsEmailVerification: !data.session,
      message: data.session
        ? "Registration successful"
        : "Check your email to verify your account before signing in",
    };
  } catch (error) {
    return { success: false as const, error: registrationExceptionMessage(error) };
  }
}

export async function loginUser(email: string, password: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) return { success: false as const, error: error.message };

  return { success: true as const, user: data.user };
}

export async function logoutUser() {
  const supabase = await createClient();

  const { error } = await supabase.auth.signOut();

  if (error) return { success: false as const, error: error.message };

  return { success: true as const };
}

export async function getCurrentUser() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getUser();

  if (error) return null;

  return data.user;
}
