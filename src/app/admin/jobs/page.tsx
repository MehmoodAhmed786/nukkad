import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminJobs } from "@/lib/actions/admin";
import AdminAccessRequired from "../_components/admin-access";
import AdminPageHeader from "../_components/page-header";
import RecordsBoard, { type AdminRecord } from "../_components/records-board";
import styles from "../admin.module.css";

export default async function AdminJobsPage() {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessRequired />;
  }

  const result = await getAdminJobs(0);
  const rows = result.success ? (result.data as AdminRecord[]) : [];

  return (
    <main className={styles.page}>
      <AdminPageHeader
        eyebrow="Job management"
        title="Jobs"
        description="Inspect posted jobs, statuses, budgets, locations, and creation dates. Data comes from the existing Admin jobs action in pages of 50."
      />
      <RecordsBoard
        kind="jobs"
        initialRows={rows}
        initialTotal={result.success ? result.total : 0}
        initialError={result.success ? null : result.error}
      />
    </main>
  );
}