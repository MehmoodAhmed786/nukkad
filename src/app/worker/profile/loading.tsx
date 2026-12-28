import styles from "./profile.module.css";

export default function WorkerProfileLoading() {
  return (
    <main className={styles.page} aria-busy="true" aria-label="Loading worker profile">
      <div className={styles.loadingCard}><span /><span /><span /></div>
    </main>
  );
}
