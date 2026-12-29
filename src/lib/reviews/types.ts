export const REVIEW_RATING_VALUES = [1, 2, 3, 4, 5] as const;

export type ReviewRating = (typeof REVIEW_RATING_VALUES)[number];

export type JobReview = {
  id: string;
  jobId: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export type ReviewProfessional = {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
  city: string | null;
  area: string | null;
};

export type ReviewSummary = {
  averageRating: number | null;
  reviewCount: number;
};

export type AcceptedApplicationState = "none" | "one" | "multiple";

export type JobReviewState = {
  jobId: string;
  jobStatus: string;
  existingReview: JobReview | null;
  professional: ReviewProfessional | null;
  acceptedApplicationState: AcceptedApplicationState;
  canReview: boolean;
  unavailableReason: string | null;
  summary: ReviewSummary | null;
};

export type JobReviewStateResult =
  | { success: true; state: JobReviewState }
  | { success: false; error: string };

export type SubmitJobReviewInput = {
  jobId: string;
  rating: number;
  comment: string;
};

export type SubmitJobReviewResult =
  | { success: true; review: JobReview; message: string }
  | { success: false; error: string };
