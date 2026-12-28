"use client";

import { RefreshCw } from "lucide-react";
import styles from "./overview.module.css";

export default function WorkerDashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className={styles.fatalError} role="alert">
      <span className={styles.emptyBriefcase}><RefreshCw size={21} /></span>
      <h1>We couldn&apos;t load your dashboard</h1>
      <p>Please try again. Your account information has not been changed.</p>
      <button type="button" className={styles.retryButton} onClick={reset}>
        Try again <RefreshCw size={15} aria-hidden="true" />
      </button>
    </section>
  );
}
