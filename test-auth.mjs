
import { createClient } from "@supabase/supabase-js";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const rl = readline.createInterface({ input, output });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);

async function testAccount(label, accountType) {
  console.log(`\n--- Testing ${label} ---`);

  const email = await rl.question("Email: ");
  const password = await rl.question("Password: ");

  // Authenticate
  const { data: authData, error: authError } =
    await supabase.auth.signInWithPassword({ email, password });

  if (authError) {
    console.error("LOGIN FAILED:", authError.message);
    return;
  }

  console.log("LOGIN SUCCESS:", authData.user.id);

  // Assign account role
  const { error: roleError } = await supabase.rpc(
    "set_my_account_type",
    { p_account_type: accountType }
  );

  if (roleError) {
    console.error("ROLE ASSIGNMENT FAILED:", roleError.message);
    return;
  }

  console.log("ROLE ASSIGNMENT SUCCESS:", accountType);

  // Verify profile
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, city, area")
    .eq("id", authData.user.id)
    .single();

  if (profileError) {
    console.error("PROFILE CHECK FAILED:", profileError.message);
  } else {
    console.log("PROFILE VERIFIED:", profile);
  }

  // Verify roles
  const { data: roles, error: rolesError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", authData.user.id);

  if (rolesError) {
    console.error("ROLE CHECK FAILED:", rolesError.message);
  } else {
    console.log("ROLES VERIFIED:", roles);
  }

  // Sign out before testing the next account
  await supabase.auth.signOut();
}

try {
  await testAccount("HIRER", "hirer");
  await testAccount("WORKER", "worker");
} finally {
  rl.close();
  await supabase.auth.signOut();
}
