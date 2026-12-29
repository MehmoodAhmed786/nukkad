import styles from "./payments.module.css";

export default function WorkerPaymentsLoading() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading payments">
      <header className={styles.headerSkeleton} />
      <div className={styles.summarySkeletonRow}>
        <div className={styles.summarySkeleton} />
        <div className={styles.summarySkeleton} />
        <div className={styles.summarySkeleton} />
      </div>
      <div className={styles.toolbarSkeleton} />
      <div className={styles.listSkeleton} />
      <div className={styles.listSkeleton} />
    </div>
  );
}
