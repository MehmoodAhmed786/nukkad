import styles from "./reviews.module.css";

export default function WorkerReviewsLoading() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading worker reviews">
      <header className={styles.headerSkeleton} />
      <div className={styles.summarySkeleton} />
      <div className={styles.toolbarSkeleton} />
      <div className={styles.listSkeleton} />
      <div className={styles.listSkeleton} />
    </div>
  );
}
