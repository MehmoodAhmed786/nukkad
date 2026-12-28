import styles from "./skills.module.css";

export default function WorkerSkillsLoading() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading skills">
      <header className={styles.headerSkeleton} />
      <section className={styles.panelSkeleton} />
      <section className={styles.panelSkeleton} />
    </div>
  );
}
