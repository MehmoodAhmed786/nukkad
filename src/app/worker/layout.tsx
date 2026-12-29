import { Suspense } from "react";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { NavigationBlockerProvider } from "./navigation-blocker";
import { WorkerNavbar } from "./worker-navbar";
import WorkerNavbarFallback from "./worker-navbar-fallback";
import { isMissingAuthSession } from "./session-errors";
import styles from "./worker-dashboard.module.css";

type WorkerSession = {
  sessionState: "authenticated" | "signed-out" | "error";
  userName: string | null;
  userEmail: string | null;
  avatarUrl: string | null;
};

function safeSessionErrorDetails(error: unknown) {
  const details = error && typeof error === "object"
    ? error as { name?: unknown; message?: unknown; status?: unknown; code?: unknown }
    : null;
  const name = error instanceof Error
    ? error.name
    : typeof details?.name === "string"
      ? details.name
      : typeof error;
  const rawMessage = error instanceof Error
    ? error.message
    : typeof details?.message === "string"
      ? details.message
      : "No error message provided";
  const message = rawMessage
    .replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted token]")
    .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+\b/gi, "[redacted key]")
    .replace(/\b(access[\s_-]?token|refresh[\s_-]?token|api[\s_-]?key|apikey|authorization|cookie)\b(\s*[:=]\s*)[^\s,;]+/gi, "$1$2[redacted]")
    .slice(0, 400);

  return {
    name,
    message,
    ...(typeof details?.status === "number" ? { status: details.status } : {}),
    ...(typeof details?.code === "string" ? { code: details.code.slice(0, 80) } : {}),
  };
}

async function readWorkerSession(): Promise<WorkerSession> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      if (isMissingAuthSession(error)) {
        return { sessionState: "signed-out", userName: null, userEmail: null, avatarUrl: null };
      }
      console.error("[worker-session] Supabase auth.getUser failed", JSON.stringify(safeSessionErrorDetails(error)));
      return { sessionState: "error", userName: null, userEmail: null, avatarUrl: null };
    }

    const user = data.user;
    if (!user) return { sessionState: "signed-out", userName: null, userEmail: null, avatarUrl: null };

    const metadataName =
      typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null;

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error(
        "[worker-session] Supabase profile lookup failed",
        JSON.stringify(safeSessionErrorDetails(profileError)),
      );
    }

    const profileName =
      typeof profile?.full_name === "string" && profile.full_name.trim()
        ? profile.full_name.trim()
        : null;

    return {
      sessionState: "authenticated",
      userName: profileName ?? metadataName,
      userEmail: user.email ?? null,
      avatarUrl: typeof user.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : null,
    };
  } catch (error) {
    console.error("[worker-session] Session lookup threw", JSON.stringify(safeSessionErrorDetails(error)));
    return { sessionState: "error", userName: null, userEmail: null, avatarUrl: null };
  }
}

async function WorkerNavbarWithSession() {
  await io();
  const session = await readWorkerSession();
  return <WorkerNavbar {...session} />;
}

export default function WorkerLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <NavigationBlockerProvider>
      <div className={styles.shell}>
        <Suspense fallback={<WorkerNavbarFallback />}>
          <WorkerNavbarWithSession />
        </Suspense>
        <main className={styles.content}>{children}</main>
      </div>
    </NavigationBlockerProvider>
  );
}
