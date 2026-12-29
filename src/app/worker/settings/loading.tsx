import styles from "./settings.module.css";

export default function WorkerSettingsLoading() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading worker settings">
      <header className={styles.headerSkeleton} />
      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <div className={styles.cardSkeleton} />
          <div className={styles.cardSkeletonLarge} />
        </div>
        <div className={styles.sideColumn}>
          <div className={styles.cardSkeleton} />
          <div className={styles.cardSkeletonSmall} />
        </div>
      </div>
    </div>
  );
}
