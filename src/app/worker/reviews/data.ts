import { createClient } from "@/lib/supabase/server";
import { isMissingAuthSession } from "../session-errors";

type ReviewRow = {
  id: string;
  job_id: string | null;
  reviewer_id: string | null;
  rating: number | string | null;
  comment: string | null;
  created_at: string | null;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
};

type JobRow = {
  id: string;
  title: string | null;
};

export type RatingDistribution = Record<1 | 2 | 3 | 4 | 5, number>;

export type WorkerReview = {
  id: string;
  jobId: string | null;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string | null;
  customerName: string;
  jobTitle: string | null;
  createdAt: string | null;
};

export type WorkerReviewsSummary = {
  averageRating: number | null;
  totalReviews: number;
  distribution: RatingDistribution;
};

export type WorkerReviewsData =
  | { state: "signed-out" }
  | { state: "unavailable"; message: string }
  | { state: "forbidden" }
  | { state: "error"; message: string }
  | {
      state: "loaded";
      reviews: WorkerReview[];
      summary: WorkerReviewsSummary;
      relatedError: string | null;
    };

const REVIEW_COLUMNS =
  "id, job_id, reviewer_id, rating, comment, created_at";

function normalizeRating(value: unknown): 1 | 2 | 3 | 4 | 5 | null {
  const rating = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  return rating as 1 | 2 | 3 | 4 | 5;
}

function cleanText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function emptyDistribution(): RatingDistribution {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

export async function getWorkerReviewsData(): Promise<WorkerReviewsData> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      return isMissingAuthSession(authError)
        ? { state: "signed-out" }
        : { state: "unavailable", message: "Your signed-in account could not be checked." };
    }
    if (!user) return { state: "signed-out" };

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError) {
      return { state: "unavailable", message: "Your Worker account could not be verified." };
    }
    if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { state: "forbidden" };
    }

    // RLS remains active on the authenticated server client. Scope explicitly to
    // reviews addressed to this worker's profile ID.
    const { data: reviewRows, error: reviewsError } = await supabase
      .from("reviews")
      .select(REVIEW_COLUMNS)
      .eq("reviewee_id", user.id)
      .order("created_at", { ascending: false });

    if (reviewsError) {
      return { state: "error", message: "Reviews could not be loaded right now." };
    }

    const rows = (reviewRows ?? []) as ReviewRow[];
    const reviewerIds = [
      ...new Set(
        rows
          .map((review) => review.reviewer_id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      ),
    ];
    const jobIds = [
      ...new Set(
        rows
          .map((review) => review.job_id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      ),
    ];

    const [profilesResult, jobsResult] = await Promise.all([
      reviewerIds.length > 0
        ? supabase.from("profiles").select("id, full_name").in("id", reviewerIds)
        : Promise.resolve({ data: [] as ProfileRow[], error: null }),
      jobIds.length > 0
        ? supabase.from("jobs").select("id, title").in("id", jobIds)
        : Promise.resolve({ data: [] as JobRow[], error: null }),
    ]);

    const relatedErrors: string[] = [];
    if (profilesResult.error) {
      relatedErrors.push("Some customer details are unavailable.");
    }
    if (jobsResult.error) {
      relatedErrors.push("Some job details are unavailable.");
    }

    const profilesById = new Map(
      ((profilesResult.data ?? []) as ProfileRow[]).map((profile) => [profile.id, profile]),
    );
    const jobsById = new Map(
      ((jobsResult.data ?? []) as JobRow[]).map((job) => [job.id, job]),
    );

    const reviews: WorkerReview[] = [];
    const distribution = emptyDistribution();

    for (const row of rows) {
      const rating = normalizeRating(row.rating);
      if (rating === null) continue;

      const reviewer = row.reviewer_id ? profilesById.get(row.reviewer_id) : undefined;
      const job = row.job_id ? jobsById.get(row.job_id) : undefined;

      distribution[rating] += 1;
      reviews.push({
        id: row.id,
        jobId: row.job_id,
        rating,
        comment: cleanText(row.comment),
        customerName: cleanText(reviewer?.full_name) ?? "Customer",
        jobTitle: cleanText(job?.title),
        createdAt: row.created_at,
      });
    }

    const totalReviews = reviews.length;
    const ratingTotal = reviews.reduce((sum, review) => sum + review.rating, 0);

    return {
      state: "loaded",
      reviews,
      summary: {
        totalReviews,
        averageRating: totalReviews > 0 ? ratingTotal / totalReviews : null,
        distribution,
      },
      relatedError: relatedErrors.length > 0 ? relatedErrors.join(" ") : null,
    };
  } catch {
    return { state: "unavailable", message: "Reviews could not be loaded right now." };
  }
}
