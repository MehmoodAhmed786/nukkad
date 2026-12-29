"use server";

import { createClient } from "@/lib/supabase/server";

export type ChangePasswordResult =
  | { success: true; message: string }
  | { success: false; error: string };

const PASSWORD_POLICY_ERROR =
  "Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.";

function satisfiesPasswordPolicy(password: string) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

export async function changeWorkerPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ChangePasswordResult> {
  const { currentPassword, newPassword, confirmPassword } = input;

  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    typeof confirmPassword !== "string" ||
    !currentPassword ||
    !newPassword ||
    !confirmPassword
  ) {
    return { success: false, error: "Fill in your current password and your new password twice." };
  }

  if (!satisfiesPasswordPolicy(newPassword)) {
    return { success: false, error: PASSWORD_POLICY_ERROR };
  }

  if (newPassword !== confirmPassword) {
    return { success: false, error: "Your new passwords do not match yet." };
  }

  if (newPassword === currentPassword) {
    return { success: false, error: "Choose a new password that is different from your current password." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Your session has expired. Sign in again to change your password." };
    }

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError) {
      return { success: false, error: "Your Worker account could not be verified right now." };
    }

    if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { success: false, error: "Worker access is required to change this password." };
    }

    if (!user.email) {
      return { success: false, error: "This account has no email address available for password verification." };
    }

    // Verify the current password through Supabase Auth before updating it.
    // Passwords are sent only to Supabase and are never stored or logged here.
    const { error: verificationError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (verificationError) {
      return { success: false, error: "Current password is incorrect." };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    return { success: true, message: "Your password has been updated." };
  } catch {
    return { success: false, error: "Your password could not be updated right now. Please try again." };
  }
}
