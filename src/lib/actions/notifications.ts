"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type NotificationType =
  | "application_accepted"
  | "application_rejected"
  | "skill_verified"
  | "skill_rejected"
  | "skill_revoked";

export type Notification = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  related_id: string | null;
  read_at: string | null;
  created_at: string;
};

type NotificationsPageData = {
  success: true;
  notifications: Notification[];
  unreadCount: number;
} | {
  success: false;
  error: string;
};

type MarkReadResult = {
  success: true;
  message: string;
} | {
  success: false;
  error: string;
};

/** Fetch the authenticated worker's notifications, newest first. */
export async function getWorkerNotifications(): Promise<NotificationsPageData> {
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

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError || !roles?.some(({ role }) => role === "worker" || role === "both")) {
      return {
        success: false,
        error: "A worker account is required.",
      };
    }

    const { data, error } = await supabase
      .from("notifications")
      .select(
        "id, user_id, type, title, message, link, related_id, read_at, created_at"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("[notifications] getWorkerNotifications query failed", {
          code: error.code,
          message: error.message,
        });
      }
      return {
        success: false,
        error: "Your notifications could not be loaded right now. Please try again.",
      };
    }

    const notifications: Notification[] = (data ?? []).map((n) => ({
      id: n.id,
      user_id: n.user_id,
      type: n.type as NotificationType,
      title: n.title,
      message: n.message,
      link: n.link,
      related_id: n.related_id,
      read_at: n.read_at,
      created_at: n.created_at,
    }));

    return {
      success: true,
      notifications,
      unreadCount: notifications.filter((n) => n.read_at === null).length,
    };
  } catch {
    return {
      success: false,
      error: "Your notifications could not be loaded right now. Please try again.",
    };
  }
}

/** Fetch the unread notification count for the authenticated worker. */
export async function getUnreadNotificationCount(): Promise<{ success: boolean; count: number }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, count: 0 };
    }

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError || !roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { success: false, count: 0 };
    }

    const { count, error } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("read_at", null);

    if (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("[notifications] getUnreadNotificationCount query failed", {
          code: error.code,
          message: error.message,
        });
      }
      return { success: false, count: 0 };
    }

    return { success: true, count: count ?? 0 };
  } catch {
    return { success: false, count: 0 };
  }
}

/** Mark a single notification as read by its ID. */
export async function markNotificationAsRead(
  notificationId: string
): Promise<MarkReadResult> {
  if (typeof notificationId !== "string" || !notificationId.trim()) {
    return { success: false, error: "Invalid notification ID." };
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

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError || !roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { success: false, error: "A worker account is required." };
    }

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", user.id);

    if (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("[notifications] markNotificationAsRead update failed", {
          code: error.code,
          message: error.message,
        });
      }
      return { success: false, error: "The notification could not be marked as read. Please try again." };
    }

    revalidatePath("/worker/notifications");
    revalidatePath("/worker/profile");
    revalidatePath("/worker/dashboard");

    return {
      success: true,
      message: "Notification marked as read",
    };
  } catch {
    return {
      success: false,
      error: "The notification could not be marked as read. Please try again.",
    };
  }
}

/** Mark all of the authenticated worker's unread notifications as read. */
export async function markAllNotificationsAsRead(): Promise<MarkReadResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError || !roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { success: false, error: "A worker account is required." };
    }

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);

    if (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("[notifications] markAllNotificationsAsRead update failed", {
          code: error.code,
          message: error.message,
        });
      }
      return { success: false, error: "Your notifications could not be marked as read. Please try again." };
    }

    revalidatePath("/worker/notifications");
    revalidatePath("/worker/profile");
    revalidatePath("/worker/dashboard");

    return {
      success: true,
      message: "All notifications marked as read",
    };
  } catch {
    return {
      success: false,
      error: "Your notifications could not be marked as read. Please try again.",
    };
  }
}