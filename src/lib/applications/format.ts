import type {
  ApplicantProfile,
  ApplicationStatus,
  JobApplication,
} from "@/lib/applications/types";

export const APPLICATION_STATUS_FILTERS: Array<{
  label: string;
  value: "ALL" | ApplicationStatus;
}> = [
  { label: "All", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Accepted", value: "ACCEPTED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Withdrawn", value: "WITHDRAWN" },
];

export function normalizeApplicationStatus(
  status: string
): ApplicationStatus | null {
  const value = status.trim().toUpperCase();
  if (
    value === "PENDING" ||
    value === "ACCEPTED" ||
    value === "REJECTED" ||
    value === "WITHDRAWN"
  ) {
    return value;
  }
  return null;
}

export function formatApplicationStatus(status: string) {
  const normalized = normalizeApplicationStatus(status);
  if (normalized) {
    return normalized.charAt(0) + normalized.slice(1).toLowerCase();
  }

  return status
    .trim()
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ") || "Unknown";
}

export function applicationStatusTone(status: string) {
  switch (normalizeApplicationStatus(status)) {
    case "PENDING":
      return "pending";
    case "ACCEPTED":
      return "accepted";
    case "REJECTED":
      return "rejected";
    case "WITHDRAWN":
      return "withdrawn";
    default:
      return "neutral";
  }
}

export function getApplicationProfessional(
  application: Pick<JobApplication, "professional">
): ApplicantProfile | null {
  const value = application.professional;
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function getApplicantName(profile: ApplicantProfile | null) {
  const name = profile?.full_name?.trim();
  return name || "Applicant";
}

export function getApplicantInitials(profile: ApplicantProfile | null) {
  const name = getApplicantName(profile);
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "A"
  );
}

export function formatApplicantLocation(profile: ApplicantProfile | null) {
  return (
    [profile?.area, profile?.city]
      .map((value) => value?.trim())
      .filter(Boolean)
      .join(", ") || "Location not provided"
  );
}

export function formatProposedPrice(
  amount: number | null | undefined,
  currency: string | null | undefined
) {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return "Price not provided";
  }

  const code = currency?.trim();
  return `${code ? `${code} ` : ""}${amount.toLocaleString("en-US")}`;
}

export function formatApplicationDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
