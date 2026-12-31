import styles from "./notifications.module.css";

export default function WorkerNotificationsLoading() {
  return (
    <main className={styles.page} aria-busy="true" aria-label="Loading worker notifications">
      <div className={styles.pageHeader}>
        <span className={styles.eyebrow}>Worker workspace</span>
        <h1>Notifications</h1>
      </div>
      <div className={styles.emptyState}>
        <div className={styles.emptyStateIcon} aria-hidden="true" />
        <h2>No notifications</h2>
        <p>You havent received any notifications yet.</p>
      </div>
    </main>
  );
}