import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminCategories } from "@/lib/actions/admin";
import AdminAccessRequired from "../_components/admin-access";
import AdminPageHeader from "../_components/page-header";
import RecordsBoard, { type AdminRecord } from "../_components/records-board";
import styles from "../admin.module.css";

export default async function AdminCategoriesPage() {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessRequired />;
  }

  const result = await getAdminCategories(0);
  const rows = result.success ? (result.data as AdminRecord[]) : [];

  return (
    <main className={styles.page}>
      <AdminPageHeader
        eyebrow="Category management"
        title="Categories"
        description="Add, edit, activate, deactivate, and safely delete service categories. Categories still referenced by skills or jobs cannot be deleted."
      />
      <RecordsBoard
        kind="categories"
        initialRows={rows}
        initialTotal={result.success ? result.total : 0}
        initialError={result.success ? null : result.error}
      />
    </main>
  );
}