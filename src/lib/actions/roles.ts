"use server";

import { createClient } from "@/lib/supabase/server";

type AccountType = "hirer" | "worker" | "both";

function roleSetupExceptionMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/project.?s URL and API key are required|supabase.*url.*api key/i.test(message)) {
    return "Supabase is not configured for this app environment. Check the public Supabase URL and publishable key.";
  }
  if (/fetch failed|failed to fetch|network|timed? ?out|econn|enotfound/i.test(message)) {
    return "KaamHub could not reach Supabase to finish account setup. Log in again to retry.";
  }
  return "Supabase could not confirm account role setup. Log in again to retry.";
}

export async function setAccountType(accountType: AccountType) {
  if (accountType !== "hirer" && accountType !== "worker" && accountType !== "both") {
    return { success: false, error: "Invalid account type" };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { error } = await supabase.rpc("set_my_account_type", {
      p_account_type: accountType,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return {
      success: true,
      accountType,
      message: "Account type assigned successfully",
    };
  } catch (error) {
    return { success: false, error: roleSetupExceptionMessage(error) };
  }
}

export async function getMyRoles() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, roles: [] };
  }

  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (error) {
    return {
      success: false,
      roles: [],
      error: error.message,
    };
  }

  return {
    success: true,
    roles: data.map((item) => item.role),
  };
}
