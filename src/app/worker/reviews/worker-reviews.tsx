"use client";

import { useMemo, useState } from "react";
import { MessageSquareText, Search, Star, UserRound } from "lucide-react";
import type { RatingDistribution, WorkerReviewsData } from "./data";
import styles from "./reviews.module.css";

const starValues = [5, 4, 3, 2, 1] as const;

export default function WorkerReviews({ data }: { data: WorkerReviewsData }) {
  const [search, setSearch] = useState("");
  const [activeRating, setActiveRating] = useState<number | null>(null);

  const ratingFilters = useMemo(() => {
    if (data.state !== "loaded") {
      return [{ value: null as number | null, label: "All reviews", count: 0 }];
    }
    return [
      { value: null as number | null, label: "All reviews", count: data.summary.totalReviews },
      ...starValues.map((rating) => ({
        value: rating as number | null,
        label: `${rating} star${rating === 1 ? "" : "s"}`,
        count: data.summary.distribution[rating as keyof RatingDistribution],
      })),
    ];
  }, [data]);

  const filteredReviews = useMemo(() => {
    if (data.state !== "loaded") return [];
    const query = search.trim().toLowerCase();

    return data.reviews.filter((review) => {
      if (activeRating !== null && review.rating !== activeRating) return false;
      if (!query) return true;

      const haystack = [
        review.customerName,
        review.jobTitle,
        review.comment,
        `${review.rating} star${review.rating === 1 ? "" : "s"}`,
        String(review.rating),
        formatDate(review.createdAt),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [activeRating, data, search]);

  if (data.state === "signed-out" || data.state === "forbidden" || data.state === "unavailable") {
    const title = data.state === "signed-out"
      ? "Sign in to view your reviews"
      : data.state === "forbidden"
        ? "Worker access required"
        : "Your reviews couldn’t be checked";
    const message = data.state === "signed-out"
      ? "Sign in with your Worker account to view reviews from customers."
      : data.state === "forbidden"
        ? "This page is available to Worker accounts."
        : data.message;
    return <div className={styles.page}><PageHeader count="" /><StatePanel title={title} message={message} /></div>;
  }

  if (data.state === "error") {
    return (
      <div className={styles.page}>
        <PageHeader count="" />
        <StatePanel title="Reviews couldn’t be loaded" message={data.message} />
      </div>
    );
  }

  const totalReviews = data.summary.totalReviews;
  const averageRating = data.summary.averageRating;

  return (
    <div className={styles.page}>
      <PageHeader count={`${totalReviews} ${totalReviews === 1 ? "review" : "reviews"}`} />

      <section className={styles.summaryGrid} aria-label="Ratings summary">
        <div className={styles.ratingSummaryCard}>
          <div>
            <span className={styles.eyebrow}>Average rating</span>
            <div className={styles.averageRow}>
              <strong className={styles.averageValue}>
                {averageRating === null ? "—" : averageRating.toFixed(1)}
              </strong>
              <div>
                <Stars rating={Math.round(averageRating ?? 0)} size={18} />
                <p className={styles.averageMeta}>Out of 5 stars</p>
              </div>
            </div>
          </div>
          <div className={styles.totalBlock}>
            <span className={styles.eyebrow}>Total reviews</span>
            <strong className={styles.totalValue}>{totalReviews.toLocaleString("en-PK")}</strong>
            <p className={styles.averageMeta}>Received from customers</p>
          </div>
        </div>

        <div className={styles.distributionCard}>
          <div className={styles.cardHeading}>
            <span className={styles.eyebrow}>Rating distribution</span>
            <span className={styles.resultCount}>5 to 1 stars</span>
          </div>
          <ul className={styles.distributionList}>
            {starValues.map((rating) => {
              const count = data.summary.distribution[rating as keyof RatingDistribution];
              const percentage = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
              return (
                <li className={styles.distributionRow} key={rating}>
                  <span className={styles.distributionLabel}>
                    {rating} <Star size={11} aria-hidden="true" fill="currentColor" />
                  </span>
                  <span className={styles.distributionTrack} aria-hidden="true">
                    <span className={styles.distributionBar} style={{ width: `${percentage}%` }} />
                  </span>
                  <span className={styles.distributionCount}>{count}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className={styles.toolbar} aria-label="Search and filter reviews">
        <label className={styles.searchBox}>
          <Search size={15} aria-hidden="true" />
          <span className={styles.searchLabel}>Search reviews</span>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search customer, job title, comment or date"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <nav className={styles.filters} aria-label="Filter reviews by rating">
          {ratingFilters.map((filter) => {
            const selected = activeRating === filter.value;
            return (
              <button
                className={selected ? `${styles.filterButton} ${styles.filterActive}` : styles.filterButton}
                type="button"
                key={filter.label}
                aria-pressed={selected}
                onClick={() => setActiveRating(filter.value)}
              >
                {filter.label}<span>{filter.count}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {data.relatedError && (
        <div className={styles.relatedError} role="status">
          <strong>Some related details are unavailable.</strong> {data.relatedError}
        </div>
      )}

      {totalReviews === 0 ? (
        <StatePanel
          title="No reviews yet"
          message="Reviews from customers for your KaamHub work will appear here."
          icon={<Star size={20} aria-hidden="true" />}
        />
      ) : filteredReviews.length === 0 ? (
        <StatePanel
          title="No matching reviews"
          message="Try a different search term or rating filter."
          icon={<MessageSquareText size={20} aria-hidden="true" />}
        />
      ) : (
        <div className={styles.reviewList}>
          {filteredReviews.map((review) => (
            <article className={styles.reviewCard} key={review.id}>
              <div className={styles.cardTop}>
                <Stars rating={review.rating} size={15} />
                <span className={styles.dateBadge}>
                  {formatDate(review.createdAt) ?? "Date unavailable"}
                </span>
              </div>

              <div className={styles.reviewerRow}>
                <span className={styles.reviewerIcon} aria-hidden="true">
                  <UserRound size={15} />
                </span>
                <div>
                  <span className={styles.reviewerLabel}>Customer</span>
                  <strong>{review.customerName}</strong>
                </div>
              </div>

              <h2>{review.jobTitle ?? "Job title unavailable"}</h2>

              {review.comment && <p className={styles.comment}>{review.comment}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function PageHeader({ count }: { count: string }) {
  return (
    <header className={styles.pageHeader}>
      <div>
        <span className={styles.eyebrow}>Worker feedback</span>
        <h1>Reviews &amp; Ratings</h1>
        <p>See what customers say about your KaamHub work.</p>
      </div>
      {count && <span className={styles.resultCount}>{count}</span>}
    </header>
  );
}

function Stars({ rating, size }: { rating: number; size: number }) {
  const safeRating = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className={styles.stars} role="img" aria-label={`${safeRating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          aria-hidden="true"
          className={star <= safeRating ? styles.starFilled : styles.starEmpty}
          fill={star <= safeRating ? "currentColor" : "none"}
        />
      ))}
    </span>
  );
}

function StatePanel({ title, message, icon }: { title: string; message: string; icon?: React.ReactNode }) {
  return (
    <section className={styles.statePanel} role="status">
      {icon && <span className={styles.stateIcon}>{icon}</span>}
      <h2>{title}</h2>
      <p>{message}</p>
    </section>
  );
}

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
