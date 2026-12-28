import { createClient } from "@/lib/supabase/server";
import { isMissingAuthSession } from "../session-errors";

type CategoryRelation = { name: string } | { name: string }[] | null;

type ApplicationRow = {
  id: string;
  job_id: string;
  status: string;
  proposed_price: number | null;
  message: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type JobSummaryRow = {
  id: string;
  title: string;
  city: string | null;
  area: string | null;
  currency: string | null;
  categories: CategoryRelation;
};

export type WorkerApplication = {
  id: string;
  jobId: string;
  status: string;
  proposedPrice: number | null;
  message: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  jobTitle: string | null;
  category: string | null;
  city: string | null;
  area: string | null;
  currency: string | null;
};

export type WorkerApplicationsData =
  | { state: "signed-out" }
  | { state: "unavailable"; message: string }
  | { state: "forbidden" }
  | { state: "error"; message: string }
  | { state: "loaded"; applications: WorkerApplication[]; jobsError: string | null };

function categoryName(value: CategoryRelation) {
  return Array.isArray(value) ? value[0]?.name ?? null : value?.name ?? null;
}

export async function getWorkerApplicationsData(): Promise<WorkerApplicationsData> {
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

    const { data, error } = await supabase
      .from("applications")
      .select("id, job_id, status, proposed_price, message, created_at, updated_at")
      .eq("professional_id", user.id)
      .order("created_at", { ascending: false });

    if (error) return { state: "error", message: error.message };

    const rows = (data ?? []) as ApplicationRow[];
    const jobIds = [...new Set(rows.map((application) => application.job_id))];
    let jobsById = new Map<string, JobSummaryRow>();
    let jobsError: string | null = null;

    if (jobIds.length > 0) {
      const { data: jobs, error: jobsQueryError } = await supabase
        .from("jobs")
        .select("id, title, city, area, currency, categories ( name )")
        .in("id", jobIds);

      if (jobsQueryError) {
        jobsError = jobsQueryError.message;
      } else {
        jobsById = new Map(((jobs ?? []) as JobSummaryRow[]).map((job) => [job.id, job]));
      }
    }

    return {
      state: "loaded",
      jobsError,
      applications: rows.map((application) => {
        const job = jobsById.get(application.job_id);
        return {
          id: application.id,
          jobId: application.job_id,
          status: application.status,
          proposedPrice: application.proposed_price,
          message: application.message,
          createdAt: application.created_at,
          updatedAt: application.updated_at,
          jobTitle: job?.title ?? null,
          category: categoryName(job?.categories ?? null),
          city: job?.city ?? null,
          area: job?.area ?? null,
          currency: job?.currency ?? null,
        };
      }),
    };
  } catch {
    return { state: "unavailable", message: "Applications could not be loaded right now." };
  }
}
