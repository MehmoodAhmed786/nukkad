import { createClient } from "@/lib/supabase/server";
import { getOpenJobs } from "@/lib/actions/job-queries";
import { isMissingAuthSession } from "../session-errors";

type ProfileRow = {
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  area: string | null;
  bio: string | null;
};

type ApplicationRow = {
  id: string;
  job_id: string;
  status: string;
  proposed_price: number | null;
  created_at: string | null;
};

type JobSummaryRow = {
  id: string;
  title: string;
  city: string | null;
  area: string | null;
  currency: string | null;
  categories: { name: string } | { name: string }[] | null;
};

type SkillRow = {
  skills: { id: string; name: string } | { id: string; name: string }[] | null;
};

type OpenJobRow = {
  id: string;
  title: string;
  description: string | null;
  city: string | null;
  area: string | null;
  budget_min: number | null;
  budget_max: number | null;
  currency: string | null;
  created_at: string | null;
  categories: { name: string } | { name: string }[] | null;
  job_required_skills?: {
    skills: { id: string; name: string } | { id: string; name: string }[] | null;
  }[] | null;
};

export type WorkerApplicationPreview = {
  id: string;
  jobId: string;
  title: string | null;
  category: string | null;
  location: string | null;
  proposedPrice: number | null;
  currency: string | null;
  status: string;
  createdAt: string | null;
};

export type WorkerOpenJobPreview = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  city: string | null;
  area: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  currency: string | null;
  createdAt: string | null;
  skills: string[];
};

export type WorkerDashboardData = {
  authenticated: boolean;
  authenticationUnavailable: boolean;
  workerAccess: "authorized" | "forbidden" | "unavailable" | "signed-out";
  firstName: string | null;
  profile: ProfileRow | null;
  profileState: "available" | "missing" | "error" | "unavailable";
  totalApplications: number | null;
  acceptedApplications: number | null;
  availableJobs: number | null;
  applications: WorkerApplicationPreview[] | null;
  jobSummariesUnavailable: boolean;
  skills: string[] | null;
  pendingSkillRequests: number | null;
  jobs: WorkerOpenJobPreview[] | null;
};

function firstRelation<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function firstName(value: string | null | undefined) {
  const cleanName = value?.trim();
  return cleanName ? cleanName.split(/\s+/)[0] : null;
}

export async function getWorkerDashboardData(): Promise<WorkerDashboardData> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    const authenticationUnavailable = Boolean(authError && !isMissingAuthSession(authError));
    return {
      authenticated: false,
      authenticationUnavailable,
      workerAccess: authenticationUnavailable ? "unavailable" : "signed-out",
      firstName: null,
      profile: null,
      profileState: "unavailable",
      totalApplications: null,
      acceptedApplications: null,
      availableJobs: null,
      applications: null,
      skills: null,
      pendingSkillRequests: null,
      jobs: null,
      jobSummariesUnavailable: false,
    };
  }

  const { data: roles, error: rolesError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (rolesError) {
    return {
      authenticated: true,
      authenticationUnavailable: false,
      workerAccess: "unavailable",
      firstName: null,
      profile: null,
      profileState: "unavailable",
      totalApplications: null,
      acceptedApplications: null,
      availableJobs: null,
      applications: null,
      skills: null,
      pendingSkillRequests: null,
      jobs: null,
      jobSummariesUnavailable: false,
    };
  }

  if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
    return {
      authenticated: true,
      authenticationUnavailable: false,
      workerAccess: "forbidden",
      firstName: null,
      profile: null,
      profileState: "unavailable",
      totalApplications: null,
      acceptedApplications: null,
      availableJobs: null,
      applications: null,
      skills: null,
      pendingSkillRequests: null,
      jobs: null,
      jobSummariesUnavailable: false,
    };
  }

  // The existing worker actions store professional_id as the authenticated
  // profile UUID (user.id); keep this lookup consistent with that contract.
  const professionalId = user.id;

  const [
    profileResult,
    applicationsResult,
    acceptedResult,
    skillsResult,
    pendingSkillsResult,
    availableJobsResult,
    openJobsResult,
  ] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, avatar_url, city, area, bio")
        .eq("id", professionalId)
        .maybeSingle(),
      supabase
        .from("applications")
        .select("id, job_id, status, proposed_price, created_at", { count: "exact" })
        .eq("professional_id", professionalId)
        .order("created_at", { ascending: false })
        .limit(4),
      supabase
        .from("applications")
        .select("id", { count: "exact", head: true })
        .eq("professional_id", professionalId)
        .eq("status", "ACCEPTED"),
      supabase
        .from("professional_skills")
        .select("skills ( id, name )")
        .eq("professional_id", professionalId)
        .eq("status", "VERIFIED"),
      supabase
        .from("professional_skills")
        .select("id", { count: "exact", head: true })
        .eq("professional_id", professionalId)
        .eq("status", "PENDING"),
      // Keep the dashboard count independent of optional nested job relations.
      // Supabase can reject the full getOpenJobs select if a joined table is
      // not readable, even when the worker can read OPEN rows from jobs.
      supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("status", "OPEN"),
      getOpenJobs(1, 3).catch((error: unknown) => {
        if (process.env.NODE_ENV === "development") {
          console.error(
            "[worker-dashboard] getOpenJobs threw",
            error instanceof Error ? error.message : "Unknown request exception",
          );
        }
        return { success: false as const };
      }),
    ]);

  if (process.env.NODE_ENV === "development") {
    if (skillsResult.error) {
      console.error("[worker-dashboard] verified-skills query failed", JSON.stringify({
        code: skillsResult.error.code,
        message: skillsResult.error.message,
        details: skillsResult.error.details,
        hint: skillsResult.error.hint,
      }));
    }
    if (availableJobsResult.error) {
      console.error("[worker-dashboard] available-jobs count failed", JSON.stringify({
        code: availableJobsResult.error.code,
        message: availableJobsResult.error.message,
        details: availableJobsResult.error.details,
        hint: availableJobsResult.error.hint,
      }));
    }
    if (!openJobsResult.success && "error" in openJobsResult) {
      console.error("[worker-dashboard] open-jobs query failed", JSON.stringify(openJobsResult.error));
    }
  }

  const applicationRows = (applicationsResult.data ?? []) as ApplicationRow[];
  const jobIds = [...new Set(applicationRows.map((application) => application.job_id))];
  let jobSummaries: JobSummaryRow[] = [];
  let jobSummariesUnavailable = false;

  if (jobIds.length > 0 && !applicationsResult.error) {
    try {
      const { data, error } = await supabase
        .from("jobs")
        .select("id, title, city, area, currency, categories ( name )")
        .in("id", jobIds);

      if (error) {
        jobSummariesUnavailable = true;
        if (process.env.NODE_ENV === "development") {
          console.error("[worker-dashboard] application job summaries query failed", JSON.stringify({
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          }));
        }
      } else {
        jobSummaries = (data ?? []) as JobSummaryRow[];
      }
    } catch (error) {
      jobSummariesUnavailable = true;
      if (process.env.NODE_ENV === "development") {
        console.error(
          "[worker-dashboard] application job summaries query threw",
          error instanceof Error ? error.message : "Unknown request exception",
        );
      }
    }
  }

  const summaryByJobId = new Map(jobSummaries.map((job) => [job.id, job]));
  const applicationPreviews = applicationRows.map((application) => {
    const job = summaryByJobId.get(application.job_id);
    return {
      id: application.id,
      jobId: application.job_id,
      title: job?.title ?? null,
      category: firstRelation(job?.categories ?? null)?.name ?? null,
      location: job ? [job.area, job.city].filter(Boolean).join(", ") || null : null,
      proposedPrice: application.proposed_price,
      currency: job?.currency ?? null,
      status: application.status,
      createdAt: application.created_at,
    };
  });

  const skillRows = (skillsResult.data ?? []) as SkillRow[];
  const skillNames = skillRows
    .map((row) => firstRelation(row.skills)?.name)
    .filter((name): name is string => Boolean(name));

  const openJobRows =
    openJobsResult.success && "jobs" in openJobsResult
      ? (openJobsResult.jobs as OpenJobRow[])
      : null;
  const openJobPreviews = openJobRows?.map((job) => ({
    id: job.id,
    title: job.title,
    description: job.description,
    category: firstRelation(job.categories)?.name ?? null,
    city: job.city,
    area: job.area,
    budgetMin: job.budget_min,
    budgetMax: job.budget_max,
    currency: job.currency,
    createdAt: job.created_at,
    skills: (job.job_required_skills ?? [])
      .map((required) => firstRelation(required.skills)?.name)
      .filter((name): name is string => Boolean(name)),
  })) ?? null;

  const profile = profileResult.data as ProfileRow | null;
  const profileName = profile?.full_name ??
    (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null);

  return {
    authenticated: true,
    authenticationUnavailable: false,
    workerAccess: "authorized",
    firstName: firstName(profileName),
    profile,
    profileState: profileResult.error ? "error" : profile ? "available" : "missing",
    totalApplications: applicationsResult.error ? null : applicationsResult.count,
    acceptedApplications: acceptedResult.error ? null : acceptedResult.count,
    availableJobs: availableJobsResult.error ? null : availableJobsResult.count ?? 0,
    applications: applicationsResult.error ? null : applicationPreviews,
    jobSummariesUnavailable,
    skills: skillsResult.error ? null : skillNames,
    pendingSkillRequests: pendingSkillsResult.error ? null : pendingSkillsResult.count,
    jobs: openJobPreviews,
  };
}
