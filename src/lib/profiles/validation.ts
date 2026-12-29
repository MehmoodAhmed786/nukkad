import type {
  ProfileFieldErrors,
  ProfileFieldName,
  ProfileFormValues,
  ProfileUpdateValues,
  UpdateMyProfileInput,
} from "@/lib/profiles/types";

export const PROFILE_LIMITS = {
  fullName: 100,
  city: 80,
  area: 80,
  bio: 1000,
} as const;

export function normalizeOptionalProfileText(
  value: string | null | undefined
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function validateProfileField(
  field: ProfileFieldName,
  value: string
): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";

  switch (field) {
    case "full_name":
      if (!trimmed) return "Full name is required.";
      if (trimmed.length > PROFILE_LIMITS.fullName) {
        return `Full name must be ${PROFILE_LIMITS.fullName} characters or fewer.`;
      }
      return null;
    case "city":
      if (trimmed.length > PROFILE_LIMITS.city) {
        return `City must be ${PROFILE_LIMITS.city} characters or fewer.`;
      }
      return null;
    case "area":
      if (trimmed.length > PROFILE_LIMITS.area) {
        return `Area must be ${PROFILE_LIMITS.area} characters or fewer.`;
      }
      return null;
    case "bio":
      if (trimmed.length > PROFILE_LIMITS.bio) {
        return `Bio must be ${PROFILE_LIMITS.bio} characters or fewer.`;
      }
      return null;
    default:
      return "This profile field is not supported.";
  }
}

export function validateProfileForm(values: ProfileFormValues): {
  valid: boolean;
  values: ProfileFormValues;
  fieldErrors: ProfileFieldErrors;
} {
  const fieldErrors: ProfileFieldErrors = {};
  const normalizedValues: ProfileFormValues = {
    full_name: (values.full_name ?? "").trim(),
    city: normalizeOptionalProfileText(values.city) ?? "",
    area: normalizeOptionalProfileText(values.area) ?? "",
    bio: normalizeOptionalProfileText(values.bio) ?? "",
  };

  for (const field of [
    "full_name",
    "city",
    "area",
    "bio",
  ] as const) {
    const error = validateProfileField(field, normalizedValues[field]);
    if (error) fieldErrors[field] = error;
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    values: normalizedValues,
    fieldErrors,
  };
}

export function validateProfileUpdate(input: UpdateMyProfileInput): {
  valid: true;
  values: ProfileUpdateValues;
} | {
  valid: false;
  fieldErrors: ProfileFieldErrors;
  error: string;
} {
  if (!input || typeof input !== "object") {
    return {
      valid: false,
      fieldErrors: { full_name: "Full name is required." },
      error: "Enter a valid full name.",
    };
  }

  const fieldErrors: ProfileFieldErrors = {};
  const fullName =
    typeof input.full_name === "string" ? input.full_name.trim() : "";
  const fullNameError = validateProfileField("full_name", fullName);
  if (fullNameError) fieldErrors.full_name = fullNameError;

  const values: ProfileUpdateValues = { full_name: fullName };

  for (const field of ["city", "area", "bio"] as const) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;

    const rawValue = input[field];
    if (rawValue !== null && rawValue !== undefined && typeof rawValue !== "string") {
      fieldErrors[field] = `Enter a valid ${field}.`;
      continue;
    }

    const normalized = normalizeOptionalProfileText(rawValue) ?? "";
    const error = validateProfileField(field, normalized);
    if (error) {
      fieldErrors[field] = error;
      continue;
    }

    values[field] = normalized || null;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      fieldErrors,
      error: "Please fix the highlighted profile fields and try again.",
    };
  }

  return { valid: true, values };
}
