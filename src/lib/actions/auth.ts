
"use server";

import { createClient } from "@/lib/supabase/server";

export async function registerUser(
  fullName: string,
  email: string,
  password: string
) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
      },
    },
  });

  if (error) return { success: false, error: error.message };

  return {
    success: true,
    user: data.user,
    message: "Registration successful",
  };
}

export async function loginUser(email: string, password: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) return { success: false, error: error.message };

  return { success: true, user: data.user };
}

export async function logoutUser() {
  const supabase = await createClient();

  const { error } = await supabase.auth.signOut();

  if (error) return { success: false, error: error.message };

  return { success: true };
}

export async function getCurrentUser() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getUser();

  if (error) return null;

  return data.user;
}
