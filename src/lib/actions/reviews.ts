"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateJobReviewInput } from "@/lib/reviews/validation";
import type {
  AcceptedApplicationState,
  JobReview,
  JobReviewStateResult,
  ReviewProfessional,
  ReviewSummary,
  SubmitJobReviewInput,
  SubmitJobReviewResult,
} from "@/lib/reviews/types";

type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type RawReviewRow = {
  id: string;
  job_id: string;
  reviewer_id?: string;
  reviewee_id: string;
  rating: number | string;
  comment: string | null;
  created_at: string;
};

type RawAcceptedApplicationRow = {
  id: string;
  professional_id: string | null;
};

type RawProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  area: string | null;
};

type RawRatingRow = {
  id: string;
  rating: number | string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function logSupabaseError(scope: string, error: SupabaseErrorLike) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Supabase query failed`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function logUnexpectedError(scope: string, error: unknown) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Unexpected failure`, {
    message: error instanceof Error ? error.message : "Unknown error",
  });
}

function normalizeReview(row: RawReviewRow): JobReview {
  const numericRating =
    typeof row.rating === "number" ? row.rating : Number(row.rating);

  return {
    id: row.id,
    jobId: row.job_id,
    rating: Number.isFinite(numericRating) ? numericRating : 0,
    comment: row.comment?.trim() ?? "",
    createdAt: row.created_at,
  };
}

function acceptedApplicationState(count: number): AcceptedApplicationState {
  if (count === 0) return "none";
  if (count === 1) return "one";
  return "multiple";
}

function mapReviewInsertError(error: SupabaseErrorLike) {
  const code = error.code ?? "";
  const message = error.message ?? "";

  if (
    code === "23505" ||
    /duplicate key|unique constraint/i.test(message)
  ) {
    return "You have already reviewed this job.";
  }

  if (code === "23514" || /check constraint/i.test(message)) {
    if (/rating/i.test(message)) {
      return "Choose a star rating from 1 to 5.";
    }
    if (/reviewer|reviewee/i.test(message)) {
      return "You can't review your own professional profile.";
    }
    return "Your review doesn't meet the review requirements.";
  }

  if (code === "23503" || /foreign key/i.test(message)) {
    return "This job or professional is no longer available.";
  }

  if (
    code === "42501" ||
    /row-level security|permission denied|not authorized/i.test(message)
  ) {
    return "You are not allowed to review this job.";
  }

  return "Could not submit your review. Please try again.";
}

async function loadProfessionalReviewSummary(
  supabase: SupabaseServerClient,
  professionalId: string
): Promise<ReviewSummary | null> {
  try {
    const pageSize = 500;
    let from = 0;
    let ratingTotal = 0;
    let reviewCount = 0;

    while (true) {
      const { data, error } = await supabase
        .from("reviews")
        .select("id, rating")
        .eq("reviewee_id", professionalId)
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) {
        logSupabaseError("loadProfessionalReviewSummary", error);
        return null;
      }

      const page = (data ?? []) as unknown as RawRatingRow[];

      for (const row of page) {
        const value =
          typeof row.rating === "number" ? row.rating : Number(row.rating);
        if (Number.isFinite(value)) {
          ratingTotal += value;
          reviewCount += 1;
        }
      }

      if (page.length < pageSize) break;
      from += page.length;
    }

    return {
      averageRating: reviewCount > 0 ? ratingTotal / reviewCount : null,
      reviewCount,
    };
  } catch (error) {
    logUnexpectedError("loadProfessionalReviewSummary", error);
    return null;
  }
}

export async function getJobReviewState(
  jobId: string
): Promise<JobReviewStateResult> {
  const cleanJobId = typeof jobId === "string" ? jobId.trim() : "";

  if (!UUID_PATTERN.test(cleanJobId)) {
    return {
      success: false,
      error: "Job not found or unavailable.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required",
      };
    }

    const { data: job, error: jobError } = await supabase
      .from("jobs")
      .select("id, status")
      .eq("id", cleanJobId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (jobError) {
      logSupabaseError("getJobReviewState job", jobError);
      return {
        success: false,
        error: "Could not load review details for this job.",
      };
    }

    if (!job) {
      return {
        success: false,
        error: "Job not found or unavailable.",
      };
    }

    const [reviewResult, acceptedResult] = await Promise.all([
      supabase
        .from("reviews")
        .select("id, job_id, reviewee_id, rating, comment, created_at")
        .eq("job_id", cleanJobId)
        .eq("reviewer_id", user.id)
        .maybeSingle(),
      supabase
        .from("applications")
        .select("id, professional_id")
        .eq("job_id", cleanJobId)
        .eq("status", "ACCEPTED")
        .limit(2),
    ]);

    if (reviewResult.error) {
      logSupabaseError("getJobReviewState review", reviewResult.error);
      return {
        success: false,
        error: "Could not load your review for this job.",
      };
    }

    if (acceptedResult.error) {
      logSupabaseError(
        "getJobReviewState accepted applications",
        acceptedResult.error
      );
      return {
        success: false,
        error: "Could not verify the accepted application for this job.",
      };
    }

    const rawReview = (reviewResult.data ?? null) as RawReviewRow | null;
    const existingReview = rawReview ? normalizeReview(rawReview) : null;
    const acceptedApplications =
      (acceptedResult.data ?? []) as unknown as RawAcceptedApplicationRow[];
    const acceptedState = acceptedApplicationState(
      acceptedApplications.length
    );
    const acceptedProfessionalId =
      acceptedApplications.length === 1 &&
      typeof acceptedApplications[0].professional_id === "string" &&
      acceptedApplications[0].professional_id.trim()
        ? acceptedApplications[0].professional_id.trim()
        : null;
    const existingProfessionalId =
      typeof rawReview?.reviewee_id === "string" && rawReview.reviewee_id.trim()
        ? rawReview.reviewee_id.trim()
        : null;
    const professionalId = existingProfessionalId ?? acceptedProfessionalId;

    const [professionalResult, summary] = await Promise.all([
      professionalId
        ? supabase
            .from("profiles")
            .select("id, full_name, avatar_url, city, area")
            .eq("id", professionalId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      professionalId
        ? loadProfessionalReviewSummary(supabase, professionalId)
        : Promise.resolve(null),
    ]);

    if (professionalResult.error) {
      logSupabaseError(
        "getJobReviewState professional",
        professionalResult.error
      );
    }

    const rawProfile = (professionalResult.data ??
      null) as RawProfileRow | null;
    const professional: ReviewProfessional | null = professionalId
      ? {
          id: professionalId,
          fullName: rawProfile?.full_name ?? null,
          avatarUrl: rawProfile?.avatar_url ?? null,
          city: rawProfile?.city ?? null,
          area: rawProfile?.area ?? null,
        }
      : null;

    const normalizedStatus = String(job.status ?? "").trim().toUpperCase();
    let canReview = false;
    let unavailableReason: string | null = null;

    if (!existingReview) {
      if (normalizedStatus !== "COMPLETED") {
        unavailableReason = "Only completed jobs can be reviewed.";
      } else if (acceptedState === "none") {
        unavailableReason =
          "This job doesn't have an accepted application, so a review can't be submitted.";
      } else if (acceptedState === "multiple") {
        unavailableReason =
          "This job has more than one accepted application, so a review can't be submitted. Please contact support.";
      } else if (!acceptedProfessionalId) {
        unavailableReason =
          "We couldn't identify the professional for this job, so a review can't be submitted.";
      } else if (acceptedProfessionalId === user.id) {
        unavailableReason = "You can't review your own professional profile.";
      } else {
        canReview = true;
      }
    }

    return {
      success: true,
      state: {
        jobId: cleanJobId,
        jobStatus: normalizedStatus,
        existingReview,
        professional,
        acceptedApplicationState: acceptedState,
        canReview,
        unavailableReason,
        summary,
      },
    };
  } catch (error) {
    logUnexpectedError("getJobReviewState", error);
    return {
      success: false,
      error: "Could not load review details for this job.",
    };
  }
}

export async function submitJobReview(
  input: SubmitJobReviewInput
): Promise<SubmitJobReviewResult> {
  const validation = validateJobReviewInput(input);

  if (!validation.valid) {
    return {
      success: false,
      error: validation.error,
    };
  }

  const { jobId, rating, comment } = validation.values;

  if (!UUID_PATTERN.test(jobId)) {
    return {
      success: false,
      error: "Job not found or unavailable.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required",
      };
    }

    const { data: job, error: jobError } = await supabase
      .from("jobs")
      .select("id, status")
      .eq("id", jobId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (jobError) {
      logSupabaseError("submitJobReview job", jobError);
      return {
        success: false,
        error: "Could not verify this job. Please try again.",
      };
    }

    if (!job) {
      return {
        success: false,
        error: "Job not found or unavailable.",
      };
    }

    if (String(job.status ?? "").trim().toUpperCase() !== "COMPLETED") {
      return {
        success: false,
        error: "Only completed jobs can be reviewed.",
      };
    }

    const { data: acceptedData, error: acceptedError } = await supabase
      .from("applications")
      .select("id, professional_id")
      .eq("job_id", jobId)
      .eq("status", "ACCEPTED")
      .limit(2);

    if (acceptedError) {
      logSupabaseError("submitJobReview accepted applications", acceptedError);
      return {
        success: false,
        error: "Could not verify the accepted application for this job. Please try again.",
      };
    }

    const acceptedApplications =
      (acceptedData ?? []) as unknown as RawAcceptedApplicationRow[];

    if (acceptedApplications.length === 0) {
      return {
        success: false,
        error:
          "This job doesn't have an accepted application, so a review can't be submitted.",
      };
    }

    if (acceptedApplications.length > 1) {
      return {
        success: false,
        error:
          "This job has more than one accepted application, so a review can't be submitted. Please contact support.",
      };
    }

    const professionalId =
      typeof acceptedApplications[0].professional_id === "string" &&
      acceptedApplications[0].professional_id.trim()
        ? acceptedApplications[0].professional_id.trim()
        : "";

    if (!professionalId) {
      return {
        success: false,
        error:
          "We couldn't identify the professional for this job, so a review can't be submitted.",
      };
    }

    if (professionalId === user.id) {
      return {
        success: false,
        error: "You can't review your own professional profile.",
      };
    }

    const { data: existingReview, error: existingReviewError } = await supabase
      .from("reviews")
      .select("id")
      .eq("job_id", jobId)
      .eq("reviewer_id", user.id)
      .maybeSingle();

    if (existingReviewError) {
      logSupabaseError(
        "submitJobReview existing review",
        existingReviewError
      );
      return {
        success: false,
        error: "Could not check for an existing review. Please try again.",
      };
    }

    if (existingReview) {
      return {
        success: false,
        error: "You have already reviewed this job.",
      };
    }

    const { data: insertedReview, error: insertError } = await supabase
      .from("reviews")
      .insert({
        job_id: jobId,
        reviewer_id: user.id,
        reviewee_id: professionalId,
        rating,
        comment,
      })
      .select("id, job_id, reviewee_id, rating, comment, created_at")
      .single();

    if (insertError) {
      logSupabaseError("submitJobReview insert", insertError);
      return {
        success: false,
        error: mapReviewInsertError(insertError),
      };
    }

    if (!insertedReview) {
      return {
        success: false,
        error: "Could not submit your review. Please try again.",
      };
    }

    revalidatePath(`/customer/jobs/${jobId}`);

    return {
      success: true,
      review: normalizeReview(insertedReview as unknown as RawReviewRow),
      message: "Review submitted successfully.",
    };
  } catch (error) {
    logUnexpectedError("submitJobReview", error);
    return {
      success: false,
      error: "Could not submit your review. Please try again.",
    };
  }
}
