import type { CustomerJob, JobCategoryRef, JobSkillRef } from "@/lib/jobs/types";

type JobBudgetFields = Pick<CustomerJob, "budget_min" | "budget_max" | "currency">;
type JobSkillFields = Pick<CustomerJob, "job_required_skills">;

export function getJobCategory(job: Pick<CustomerJob, "categories">): JobCategoryRef | null {
  if (Array.isArray(job.categories)) return job.categories[0] ?? null;
  return job.categories ?? null;
}

export function getJobSkills(job: JobSkillFields): JobSkillRef[] {
  const skills: JobSkillRef[] = [];

  for (const requiredSkill of job.job_required_skills ?? []) {
    const value = requiredSkill.skills;
    if (Array.isArray(value)) {
      skills.push(...value.filter((skill): skill is JobSkillRef => Boolean(skill)));
    } else if (value) {
      skills.push(value);
    }
  }

  return skills;
}

export function formatJobStatus(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function normalizeJobStatus(status: string) {
  return status.trim().toUpperCase();
}

export function formatJobBudget(job: JobBudgetFields) {
  const formatAmount = (amount: number) => {
    const currency = job.currency?.trim();
    return `${currency ? `${currency} ` : ""}${amount.toLocaleString("en-US")}`;
  };

  const minimum = job.budget_min;
  const maximum = job.budget_max;

  if (minimum === null) {
    return maximum === null ? "Budget not provided" : `Up to ${formatAmount(maximum)}`;
  }
  if (maximum === null) return `From ${formatAmount(minimum)}`;
  if (minimum === maximum) return formatAmount(minimum);
  return `${formatAmount(minimum)} - ${formatAmount(maximum)}`;
}

export function formatJobLocation(job: Pick<CustomerJob, "city" | "area">) {
  return [job.area, job.city]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(", ") || "Location not provided";
}

export function formatJobDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatJobDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}
