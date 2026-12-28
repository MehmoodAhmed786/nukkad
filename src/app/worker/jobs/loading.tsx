import styles from "./jobs.module.css";

export default function WorkerJobsLoading() {
  return (
    <div className={styles.page} aria-label="Loading open jobs" aria-busy="true">
      <div className={styles.skeletonHeading} />
      <div className={styles.skeletonToolbar} />
      <div className={styles.skeletonGrid}>
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
      <span className={styles.srOnly}>Loading open jobs.</span>
    </div>
  );
}
