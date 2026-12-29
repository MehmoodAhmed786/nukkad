import type { ReviewProfessional } from "@/lib/reviews/types";

export function getReviewProfessionalName(
  professional: Pick<ReviewProfessional, "fullName"> | null | undefined
) {
  return professional?.fullName?.trim() || "Professional";
}

export function getReviewProfessionalInitials(
  professional: Pick<ReviewProfessional, "fullName"> | null | undefined
) {
  const initials = getReviewProfessionalName(professional)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return initials || "P";
}

export function getReviewProfessionalLocation(
  professional: Pick<ReviewProfessional, "city" | "area"> | null | undefined
) {
  return (
    [professional?.area, professional?.city]
      .map((value) => value?.trim())
      .filter(Boolean)
      .join(", ") || "Location not provided"
  );
}

export function formatAverageRating(averageRating: number | null) {
  if (
    typeof averageRating !== "number" ||
    !Number.isFinite(averageRating)
  ) {
    return null;
  }

  return averageRating.toFixed(1);
}

export function formatReviewDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
