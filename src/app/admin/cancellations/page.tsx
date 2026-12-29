import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminCancellations } from "@/lib/actions/admin";
import AdminAccessRequired from "../_components/admin-access";
import AdminPageHeader from "../_components/page-header";
import RecordsBoard, { type AdminRecord } from "../_components/records-board";
import styles from "../admin.module.css";

export default async function AdminCancellationsPage() {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessRequired />;
  }

  const result = await getAdminCancellations(0);
  const rows = result.success ? (result.data as AdminRecord[]) : [];

  return (
    <main className={styles.page}>
      <AdminPageHeader
        eyebrow="Cancellation requests"
        title="Job cancellations"
        description="Review mutual job cancellation requests, then approve or reject pending requests. Approving a request also marks the related job as cancelled."
      />
      <RecordsBoard
        kind="cancellations"
        initialRows={rows}
        initialTotal={result.success ? result.total : 0}
        initialError={result.success ? null : result.error}
      />
    </main>
  );
}