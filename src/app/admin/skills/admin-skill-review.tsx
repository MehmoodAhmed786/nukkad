"use client";

import { useState } from "react";
import { getPendingSkillReviews } from "@/lib/actions/admin";
import { reviewSkill } from "@/lib/actions/skills";
import styles from "./admin-skills.module.css";

type ReviewData = Awaited<ReturnType<typeof getPendingSkillReviews>>;
type Request = Extract<ReviewData, { success: true }>["requests"][number];

export default function AdminSkillReview({ initialData }: { initialData: ReviewData }) {
  const [requests, setRequests] = useState<Request[]>(initialData.success ? initialData.requests : []);
  const [total, setTotal] = useState(initialData.success ? initialData.total : 0);
  const [loadError] = useState(initialData.success ? null : initialData.error);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  async function handleReview(request: Request, status: "VERIFIED" | "REJECTED") {
    if (busyId) return;
    setBusyId(request.id);
    setReviewErrors((current) => ({ ...current, [request.id]: "" }));

    try {
      const result = await reviewSkill(request.id, status, notes[request.id]);
      if (!result.success) {
        setReviewErrors((current) => ({ ...current, [request.id]: result.error ?? "The review could not be saved." }));
        return;
      }

      setRequests((current) => current.filter((item) => item.id !== request.id));
      setTotal((current) => Math.max(0, current - 1));
      setNotes((current) => {
        const next = { ...current };
        delete next[request.id];
        return next;
      });
    } catch {
      setReviewErrors((current) => ({ ...current, [request.id]: "The review request failed. Please try again." }));
    } finally {
      setBusyId(null);
    }
  }

  async function loadMore() {
    if (loadingMore || requests.length >= total) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const result = await getPendingSkillReviews(requests.length);
      if (!result.success) {
        setLoadMoreError(result.error ?? "More requests could not be loaded.");
        return;
      }

      setRequests((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...result.requests.filter((item) => !seen.has(item.id))];
      });
      setTotal(result.total);
    } catch {
      setLoadMoreError("More requests could not be loaded. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>KAAMHUB · ADMIN REVIEW</span>
          <h1>Skill requests</h1>
          <p>Review worker requests and record a clear approval or rejection.</p>
        </div>
        <span className={styles.count}>{total} pending</span>
      </header>

      {loadError ? (
        <section className={styles.state} role="alert"><h2>Requests couldn’t be loaded</h2><p>{loadError}</p></section>
      ) : requests.length === 0 ? (
        <section className={styles.state} role="status"><h2>No pending skill requests</h2><p>New worker requests will appear here for review.</p></section>
      ) : (
        <section className={styles.requestList} aria-label="Pending skill requests">
          {requests.map((request) => (
            <article className={styles.requestCard} key={request.id}>
              <div className={styles.requestDetails}>
                <span className={styles.requestLabel}>Skill requested</span>
                <h2>{request.skillName ?? "Skill name unavailable"}</h2>
                <p>{request.workerName ? `Requested by ${request.workerName}` : `Worker ID: ${request.professionalId}`}</p>
                {request.createdAt && <time dateTime={request.createdAt}>Requested {formatDate(request.createdAt)}</time>}
              </div>
              <label className={styles.notesField}>
                <span>Review note (optional)</span>
                <textarea
                  rows={2}
                  value={notes[request.id] ?? ""}
                  onChange={(event) => setNotes((current) => ({ ...current, [request.id]: event.target.value }))}
                  disabled={busyId === request.id}
                />
              </label>
              {reviewErrors[request.id] && <p className={styles.reviewError} role="alert">{reviewErrors[request.id]}</p>}
              <div className={styles.actions}>
                <button type="button" className={styles.rejectButton} onClick={() => handleReview(request, "REJECTED")} disabled={busyId !== null}>
                  {busyId === request.id ? "Saving…" : "Reject"}
                </button>
                <button type="button" className={styles.approveButton} onClick={() => handleReview(request, "VERIFIED")} disabled={busyId !== null}>
                  {busyId === request.id ? "Saving…" : "Approve & verify"}
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {!loadError && requests.length < total && (
        <>
          {loadMoreError && <p className={styles.reviewError} role="alert">{loadMoreError}</p>}
          <button className={styles.loadMore} type="button" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more requests"}
          </button>
        </>
      )}
    </main>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "date unavailable" : new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
