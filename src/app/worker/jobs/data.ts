import { createClient } from "@/lib/supabase/server";
import { getJobById, getOpenJobs } from "@/lib/actions/job-queries";
import { isMissingAuthSession } from "../session-errors";

type JobRelation = { id?: string; name: string; slug?: string } | { id?: string; name: string; slug?: string }[] | null;

type JobRow = {
  id: string;
  title: string;
  description: string | null;
  type: string | null;
  status: string;
  city: string | null;
  area: string | null;
  budget_min: number | null;
  budget_max: number | null;
  currency: string | null;
  scheduled_at: string | null;
  created_at: string | null;
  categories: JobRelation;
  job_required_skills?: { skills: JobRelation }[] | null;
};

export type WorkerJob = {
  id: string;
  title: string;
  description: string | null;
  type: string | null;
  status: string;
  city: string | null;
  area: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  currency: string | null;
  scheduledAt: string | null;
  createdAt: string | null;
  category: string | null;
  skills: string[];
};

type AuthState = "authenticated" | "signed-out" | "unavailable";

function firstRelation(value: JobRelation) {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function normalizeJob(row: JobRow): WorkerJob {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    type: row.type,
    status: row.status,
    city: row.city,
    area: row.area,
    budgetMin: row.budget_min,
    budgetMax: row.budget_max,
    currency: row.currency,
    scheduledAt: row.scheduled_at,
    createdAt: row.created_at,
    category: firstRelation(row.categories)?.name ?? null,
    skills: (row.job_required_skills ?? [])
      .map((item) => firstRelation(item.skills)?.name)
      .filter((name): name is string => Boolean(name)),
  };
}

async function readAuthState(): Promise<AuthState> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) return isMissingAuthSession(error) ? "signed-out" : "unavailable";
    return data.user ? "authenticated" : "signed-out";
  } catch {
    return "unavailable";
  }
}

export async function getWorkerBrowseData(page = 1) {
  const authState = await readAuthState();
  if (authState !== "authenticated") return { authState, state: "auth" as const };

  try {
    const result = await getOpenJobs(page, 50);
    if (!result.success) return { authState, state: "error" as const };
    return {
      authState,
      state: "loaded" as const,
      jobs: (result.jobs as JobRow[]).map(normalizeJob),
      total: result.total,
    };
  } catch {
    return { authState, state: "error" as const };
  }
}

export async function getWorkerJobDetails(jobId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
    return { authState: "unavailable" as const, state: "invalid" as const };
  }

  const authState = await readAuthState();
  if (authState !== "authenticated") return { authState, state: "auth" as const };

  try {
    const result = await getJobById(jobId);
    if (result.success) {
      return {
        authState,
        state: "loaded" as const,
        job: normalizeJob(result.job as JobRow),
      };
    }
    if (result.error === "Job not found or unavailable") {
      return { authState, state: "missing" as const };
    }
    return { authState, state: "error" as const };
  } catch {
    return { authState, state: "error" as const };
  }
}
