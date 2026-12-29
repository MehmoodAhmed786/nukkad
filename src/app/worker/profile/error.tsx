"use client";

import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import styles from "./profile.module.css";

export default function WorkerProfileError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.stateCard} role="alert">
        <span className={styles.eyebrow}>Worker workspace</span>
        <h1>Your profile couldn’t be loaded</h1>
        <p>
          Something went wrong while loading your profile. Please try again. Your
          profile information has not been changed.
        </p>
        <button
          type="button"
          className={styles.primaryButton}
          style={{ marginTop: 22 }}
          onClick={reset}
        >
          <RefreshCw size={16} aria-hidden="true" /> Try Again
        </button>
        <div>
          <Link className={styles.backLink} href="/worker/dashboard">
            <ArrowLeft size={16} aria-hidden="true" /> Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
