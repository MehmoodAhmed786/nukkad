"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  Star,
} from "lucide-react";
import { submitJobReview } from "@/lib/actions/reviews";
import {
  formatAverageRating,
  formatReviewDate,
  getReviewProfessionalInitials,
  getReviewProfessionalLocation,
  getReviewProfessionalName,
} from "@/lib/reviews/format";
import type {
  JobReview,
  JobReviewState,
} from "@/lib/reviews/types";
import { REVIEW_RATING_VALUES } from "@/lib/reviews/types";
import {
  REVIEW_COMMENT_MAX_LENGTH,
  validateJobReviewInput,
} from "@/lib/reviews/validation";

type JobReviewSectionProps = {
  jobId: string;
  initialState: JobReviewState;
};

export default function JobReviewSection({
  jobId,
  initialState,
}: JobReviewSectionProps) {
  const router = useRouter();
  const submitLock = useRef(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submittedReview, setSubmittedReview] = useState<JobReview | null>(null);

  const savedReview = submittedReview ?? initialState.existingReview;
  const professional = initialState.professional;
  const summary = initialState.summary;
  const canReview = initialState.canReview && !savedReview;
  const professionalName = getReviewProfessionalName(professional);
  const professionalInitials = getReviewProfessionalInitials(professional);
  const professionalLocation = getReviewProfessionalLocation(professional);
  const formattedAverage = formatAverageRating(summary?.averageRating ?? null);
  const reviewCount = summary?.reviewCount ?? 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;

    setError("");
    setSuccessMessage("");

    const validation = validateJobReviewInput({ jobId, rating, comment });
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    submitLock.current = true;
    setSubmitting(true);

    try {
      const result = await submitJobReview(validation.values);

      if (!result.success) {
        setError(result.error);
        return;
      }

      setSubmittedReview(result.review);
      setSuccessMessage(result.message);
      router.refresh();
    } catch {
      setError("We couldn't submit your review right now. Please try again.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section className="jobs-review-section" aria-labelledby="job-review-title">
      <div className="jobs-review-header">
        <div>
          <span className="customer-eyebrow">
            <span /> YOUR EXPERIENCE
          </span>
          <h2 id="job-review-title">
            {savedReview
              ? "Your review"
              : canReview
                ? "Review this professional"
                : "Job review"}
          </h2>
        </div>
        <p>
          Ratings help customers recognize reliable professionals and give
          professionals useful feedback.
        </p>
      </div>

      {professional && (
        <div className="jobs-review-professional">
          <span className="jobs-review-avatar" aria-hidden="true">
            {professional.avatarUrl ? (
              <span
                style={{ backgroundImage: `url(${professional.avatarUrl})` }}
              />
            ) : (
              professionalInitials
            )}
          </span>
          <div className="jobs-review-professional-copy">
            <span className="jobs-review-professional-label">Professional</span>
            <h3>{professionalName}</h3>
            <p>
              <MapPin size={12} aria-hidden="true" />
              {professionalLocation}
            </p>
          </div>

          {summary === null ? (
            <span className="jobs-review-summary jobs-review-summary-muted">
              Rating summary unavailable
            </span>
          ) : reviewCount === 0 || !formattedAverage ? (
            <span className="jobs-review-summary jobs-review-summary-empty">
              <Star size={14} aria-hidden="true" />
              No reviews yet
            </span>
          ) : (
            <span
              className="jobs-review-summary"
              aria-label={`${formattedAverage} average rating from ${reviewCount} ${
                reviewCount === 1 ? "review" : "reviews"
              }`}
            >
              <Star size={14} aria-hidden="true" fill="currentColor" />
              <strong>{formattedAverage}</strong>
              <span>
                average rating · {reviewCount}{" "}
                {reviewCount === 1 ? "review" : "reviews"}
              </span>
            </span>
          )}
        </div>
      )}

      {successMessage && savedReview && (
        <p
          className="jobs-review-notice jobs-review-notice-success"
          role="status"
          aria-live="polite"
        >
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>{successMessage}</span>
        </p>
      )}

      {savedReview ? (
        <div className="jobs-review-saved" aria-label="Your submitted review">
          <div className="jobs-review-saved-top">
            <div>
              <span className="jobs-review-saved-label">Saved rating</span>
              <div className="jobs-review-saved-rating">
                <span
                  className="jobs-review-saved-stars"
                  role="img"
                  aria-label={`${savedReview.rating} out of 5 stars`}
                >
                  {REVIEW_RATING_VALUES.map((value) => (
                    <Star
                      key={value}
                      size={18}
                      aria-hidden="true"
                      fill={value <= savedReview.rating ? "currentColor" : "none"}
                    />
                  ))}
                </span>
                <span className="jobs-review-saved-score">
                  {savedReview.rating} out of 5
                </span>
              </div>
            </div>
            <span className="jobs-review-saved-badge">Read-only</span>
          </div>

          <p className="jobs-review-saved-comment">
            {savedReview.comment || "No comment provided."}
          </p>
          <p className="jobs-review-saved-date">
            Submitted{" "}
            <time dateTime={savedReview.createdAt}>
              {formatReviewDate(savedReview.createdAt)}
            </time>
          </p>
        </div>
      ) : canReview ? (
        <form className="jobs-review-form" onSubmit={handleSubmit} noValidate>
          <fieldset className="jobs-review-fieldset" disabled={submitting}>
            <legend className="jobs-review-field-label">
              Your rating <span>Required</span>
            </legend>
            <div className="jobs-review-stars">
              {REVIEW_RATING_VALUES.map((value) => (
                <label
                  key={value}
                  className={
                    value <= rating
                      ? "jobs-review-star jobs-review-star-selected"
                      : "jobs-review-star"
                  }
                  title={`${value} ${value === 1 ? "star" : "stars"}`}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name="job-review-rating"
                    value={value}
                    checked={rating === value}
                    onChange={() => {
                      setRating(value);
                      if (error) setError("");
                    }}
                  />
                  <Star
                    size={22}
                    aria-hidden="true"
                    fill={value <= rating ? "currentColor" : "none"}
                  />
                  <span className="sr-only">
                    {value} {value === 1 ? "star" : "stars"}
                  </span>
                </label>
              ))}
            </div>
            <p className="jobs-review-rating-caption" aria-live="polite">
              {rating
                ? `${rating} out of 5 stars selected`
                : "Select 1 to 5 stars"}
            </p>
          </fieldset>

          <label className="jobs-review-comment-field" htmlFor="job-review-comment">
            <span className="jobs-review-field-label">
              Your review <span>Required</span>
            </span>
            <textarea
              id="job-review-comment"
              className="jobs-review-textarea"
              value={comment}
              onChange={(event) => {
                setComment(event.target.value);
                if (error) setError("");
              }}
              rows={5}
              maxLength={REVIEW_COMMENT_MAX_LENGTH}
              placeholder="Share what it was like working with this professional."
              disabled={submitting}
              required
              aria-invalid={Boolean(error) && !comment.trim()}
              aria-describedby="job-review-comment-help"
            />
          </label>
          <div className="jobs-review-comment-meta" id="job-review-comment-help">
            <span>Write a short, honest account of the work.</span>
            <span>
              {comment.length}/{REVIEW_COMMENT_MAX_LENGTH}
            </span>
          </div>

          {error && (
            <p className="jobs-review-notice jobs-review-notice-error" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <div className="jobs-review-form-actions">
            <p className="jobs-review-form-note">
              Reviews are final and cannot be edited after submission.
            </p>
            <button
              className="customer-button customer-button-primary jobs-review-submit"
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? (
                <>
                  <LoaderCircle className="jobs-spinner" size={15} aria-hidden="true" />
                  Submitting…
                </>
              ) : (
                <>
                  <Star size={15} aria-hidden="true" />
                  Submit review
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <p className="jobs-review-notice jobs-review-notice-info" role="status">
          <AlertCircle size={15} aria-hidden="true" />
          <span>
            {initialState.unavailableReason ||
              "A review can't be submitted for this job right now."}
          </span>
        </p>
      )}
    </section>
  );
}
