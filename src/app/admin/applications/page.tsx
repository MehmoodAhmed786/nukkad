import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminApplications } from "@/lib/actions/admin";
import AdminAccessRequired from "../_components/admin-access";
import AdminPageHeader from "../_components/page-header";
import RecordsBoard, { type AdminRecord } from "../_components/records-board";
import styles from "../admin.module.css";

export default async function AdminApplicationsPage() {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessRequired />;
  }

  const result = await getAdminApplications(0);
  const rows = result.success ? (result.data as AdminRecord[]) : [];

  return (
    <main className={styles.page}>
      <AdminPageHeader
        eyebrow="Application management"
        title="Applications"
        description="Review worker applications, proposed prices, messages, and statuses. Data comes from the existing Admin applications action in pages of 50."
      />
      <RecordsBoard
        kind="applications"
        initialRows={rows}
        initialTotal={result.success ? result.total : 0}
        initialError={result.success ? null : result.error}
      />
    </main>
  );
}