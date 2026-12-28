import styles from "./applications.module.css";

export default function WorkerApplicationsLoading() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading applications">
      <header className={styles.headerSkeleton} />
      <div className={styles.filterSkeleton} />
      <div className={styles.listSkeleton} />
      <div className={styles.listSkeleton} />
    </div>
  );
}
