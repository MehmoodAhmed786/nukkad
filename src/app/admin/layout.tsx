import { Suspense } from "react";
import { LoaderCircle } from "lucide-react";
import { requireAdmin } from "@/lib/admin/require-admin";
import AdminAccessRequired from "./_components/admin-access";
import AdminShell from "./_components/admin-shell";
import styles from "./admin.module.css";

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense
      fallback={
        <main className={styles.loadingPage}>
          <div className={styles.loadingCard}>
            <LoaderCircle className={styles.spinner} size={17} aria-hidden="true" />
            Checking Admin access…
          </div>
        </main>
      }
    >
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </Suspense>
  );
}

async function AdminLayoutContent({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let userEmail: string | null = null;

  try {
    const { user } = await requireAdmin();
    userEmail = user.email ?? "admin@kaamhub.local";
  } catch {
    userEmail = null;
  }

  if (!userEmail) return <AdminAccessRequired />;

  return <AdminShell userEmail={userEmail}>{children}</AdminShell>;
}