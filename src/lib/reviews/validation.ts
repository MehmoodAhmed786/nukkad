import type { SubmitJobReviewInput } from "@/lib/reviews/types";

export const REVIEW_COMMENT_MAX_LENGTH = 2000;

type ReviewValidationResult =
  | {
      valid: true;
      values: SubmitJobReviewInput;
    }
  | {
      valid: false;
      error: string;
    };

export function validateJobReviewInput(input: unknown): ReviewValidationResult {
  if (!input || typeof input !== "object") {
    return {
      valid: false,
      error: "Choose a star rating and write a comment before submitting.",
    };
  }

  const candidate = input as Partial<SubmitJobReviewInput>;
  const jobId = typeof candidate.jobId === "string" ? candidate.jobId.trim() : "";

  if (!jobId) {
    return {
      valid: false,
      error: "Job not found or unavailable.",
    };
  }

  if (
    typeof candidate.rating !== "number" ||
    !Number.isInteger(candidate.rating) ||
    candidate.rating < 1 ||
    candidate.rating > 5
  ) {
    return {
      valid: false,
      error: "Choose a star rating from 1 to 5.",
    };
  }

  const comment =
    typeof candidate.comment === "string" ? candidate.comment.trim() : "";

  if (!comment) {
    return {
      valid: false,
      error: "Write a comment about your experience.",
    };
  }

  if (comment.length > REVIEW_COMMENT_MAX_LENGTH) {
    return {
      valid: false,
      error: `Your comment must be ${REVIEW_COMMENT_MAX_LENGTH} characters or fewer.`,
    };
  }

  return {
    valid: true,
    values: {
      jobId,
      rating: candidate.rating,
      comment,
    },
  };
}
