
"use server";

import { createClient } from "@/lib/supabase/server";

type AccountType = "hirer" | "worker" | "both";

export async function setAccountType(accountType: AccountType) {
  const supabase = await createClient();

  // Verify authenticated user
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

  // Assign account type through secure database function
  const { error } = await supabase.rpc(
    "set_my_account_type",
    {
      p_account_type: accountType,
    }
  );

  if (error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: true,
    accountType,
    message: "Account type assigned successfully",
  };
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
