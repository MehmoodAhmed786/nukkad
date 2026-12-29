import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminUsers } from "@/lib/actions/admin";
import AdminAccessRequired from "../_components/admin-access";
import AdminPageHeader from "../_components/page-header";
import RecordsBoard, { type AdminRecord } from "../_components/records-board";
import styles from "../admin.module.css";

export default async function AdminUsersPage() {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessRequired />;
  }

  const result = await getAdminUsers(0);
  const rows = result.success ? (result.data as AdminRecord[]) : [];

  return (
    <main className={styles.page}>
      <AdminPageHeader
        eyebrow="User management"
        title="Users"
        description="Browse registered profiles with search and status filters. Records load from the existing Supabase-backed Admin users action in pages of 50."
      />
      <RecordsBoard
        kind="users"
        initialRows={rows}
        initialTotal={result.success ? result.total : 0}
        initialError={result.success ? null : result.error}
      />
    </main>
  );
}