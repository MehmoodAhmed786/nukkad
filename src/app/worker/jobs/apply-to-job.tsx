"use client";

import { useState, type FormEvent } from "react";
import { submitApplication } from "@/lib/actions/applications";
import styles from "./jobs.module.css";

export default function ApplyToJob({ jobId, currency }: { jobId: string; currency: string | null }) {
  const [isOpen, setIsOpen] = useState(false);
  const [proposedPrice, setProposedPrice] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [feedback, setFeedback] = useState<{ success: boolean; message: string } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || submitted) return;

    const price = Number(proposedPrice);
    if (!Number.isFinite(price) || price < 0) {
      setFeedback({ success: false, message: "Enter a valid proposed price." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await submitApplication({
        jobId,
        proposedPrice: price,
        message: message.trim() || undefined,
      });

      if (!result.success) {
        setFeedback({
          success: false,
          message: result.error ?? "The application could not be submitted.",
        });
        return;
      }

      setSubmitted(true);
      setFeedback({ success: true, message: "Your application was submitted." });
    } catch {
      setFeedback({ success: false, message: "The application request failed. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return <p className={styles.applyFeedbackSuccess} role="status">Your application was submitted.</p>;
  }

  return (
    <div className={styles.applyPanel}>
      {!isOpen ? (
        <>
          <button className={styles.applyButton} type="button" onClick={() => setIsOpen(true)}>
            Apply
          </button>
          <p className={styles.applyNote}>Share your proposed price to apply for this job.</p>
        </>
      ) : (
        <form className={styles.applyForm} onSubmit={handleSubmit}>
          <label className={styles.applyField}>
            <span>Proposed price{currency ? ` (${currency})` : ""}</span>
            <input
              className={styles.applyInput}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              value={proposedPrice}
              onChange={(event) => setProposedPrice(event.target.value)}
              disabled={submitting}
            />
          </label>
          <label className={styles.applyField}>
            <span>Message <span className={styles.applyOptional}>(optional)</span></span>
            <textarea
              className={styles.applyInput}
              rows={3}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={submitting}
            />
          </label>
          {feedback && (
            <p className={feedback.success ? styles.applyFeedbackSuccess : styles.applyFeedbackError} role="status">
              {feedback.message}
            </p>
          )}
          <button className={styles.applyButton} type="submit" disabled={submitting}>
            {submitting ? "Submitting…" : "Submit application"}
          </button>
          <button
            className={styles.applyCancel}
            type="button"
            onClick={() => {
              setIsOpen(false);
              setFeedback(null);
            }}
            disabled={submitting}
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
