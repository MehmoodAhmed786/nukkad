import styles from "./overview.module.css";

export default function WorkerDashboardLoading() {
  return (
    <div className={styles.dashboard} aria-label="Loading worker dashboard" aria-busy="true">
      <div className={styles.skeletonWelcome} />
      <div className={styles.skeletonStats}>
        <div className={styles.skeletonStat} />
        <div className={styles.skeletonStat} />
        <div className={styles.skeletonStat} />
        <div className={styles.skeletonStat} />
      </div>
      <div className={styles.skeletonMain}>
        <div className={styles.skeletonJobs} />
        <div className={styles.skeletonProfile} />
      </div>
      <div className={styles.skeletonApplications} />
      <span className={styles.srOnly}>Loading your worker dashboard information.</span>
    </div>
  );
}
