import styles from "./admin-skills.module.css";

export default function AdminSkillReviewLoading() {
  return <main className={styles.page} aria-busy="true"><section className={styles.state}>Loading pending skill requests…</section></main>;
}
