"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { updateMyProfile } from "@/lib/actions/profiles";
import type {
  CustomerProfile,
  ProfileFieldErrors,
  ProfileFieldName,
  ProfileFormValues,
} from "@/lib/profiles/types";
import {
  PROFILE_LIMITS,
  validateProfileForm,
} from "@/lib/profiles/validation";

function valuesFromProfile(profile: CustomerProfile): ProfileFormValues {
  return {
    full_name: profile.full_name ?? "",
    city: profile.city ?? "",
    area: profile.area ?? "",
    bio: profile.bio ?? "",
  };
}

function getInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return initials || "C";
}

function formatProfileDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatProfileLocation(city: string, area: string) {
  return [area, city]
    .map((value) => value.trim())
    .filter(Boolean)
    .join(", ");
}

export function ProfileLoadError({ message }: { message: string | null }) {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  function handleRetry() {
    startTransition(() => router.refresh());
  }

  return (
    <div
      className="customer-empty jobs-empty-state jobs-error-state profile-load-error"
      role="alert"
    >
      <span className="customer-empty-icon">
        <AlertCircle size={22} aria-hidden="true" />
      </span>
      <div>
        <h3>We couldn&apos;t load your profile.</h3>
        <p>
          {message ||
            "Something went wrong while loading your profile details. Check your connection and try again."}
        </p>
        <div className="jobs-empty-actions">
          <button
            className="customer-button customer-button-primary jobs-retry-button"
            type="button"
            onClick={handleRetry}
            disabled={retrying}
          >
            {retrying ? (
              <>
                <LoaderCircle className="profile-spinner" size={15} /> Retrying…
              </>
            ) : (
              <>
                <RefreshCw size={15} /> Try again
              </>
            )}
          </button>
          <Link
            className="customer-button customer-button-secondary"
            href="/customer"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

type ProfileFormProps = {
  profile: CustomerProfile;
  email: string | null;
  fallbackName: string;
};

export default function ProfileForm({
  profile,
  email,
  fallbackName,
}: ProfileFormProps) {
  const router = useRouter();
  const submitLock = useRef(false);
  const initialValues = valuesFromProfile(profile);
  const [savedValues, setSavedValues] =
    useState<ProfileFormValues>(initialValues);
  const [values, setValues] = useState<ProfileFormValues>(initialValues);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});

  const displayName = savedValues.full_name.trim() || fallbackName;
  const displayLocation = formatProfileLocation(
    savedValues.city,
    savedValues.area
  );
  const displayBio = savedValues.bio.trim();
  const initials = getInitials(displayName);
  const phone = profile.phone?.trim() || "Not provided";

  function handleChange(field: ProfileFieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));

    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });

    if (formError) setFormError("");
  }

  function handleEdit() {
    if (saving) return;
    setValues(savedValues);
    setEditing(true);
    setSavedMessage("");
    setFormError("");
    setFieldErrors({});
  }

  function handleCancel() {
    if (saving) return;
    setValues(savedValues);
    setEditing(false);
    setFormError("");
    setFieldErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;

    const validation = validateProfileForm(values);
    setFieldErrors(validation.fieldErrors);

    if (!validation.valid) {
      setSavedMessage("");
      setFormError("Please fix the highlighted profile fields and try again.");
      return;
    }

    setFormError("");
    setSavedMessage("");
    submitLock.current = true;
    setSaving(true);

    try {
      const result = await updateMyProfile(validation.values);

      if (!result.success) {
        setFormError(
          result.error ||
            "We couldn't save your profile right now. Please try again."
        );
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        return;
      }

      const nextValues = valuesFromProfile(result.profile);
      setValues(nextValues);
      setSavedValues(nextValues);
      setEditing(false);
      setSavedMessage(result.message || "Profile updated successfully.");
      router.refresh();
    } catch {
      setFormError(
        "We couldn't save your profile right now. Please try again."
      );
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="profile-layout">
      <aside
        className="profile-summary-card"
        aria-labelledby="profile-summary-title"
      >
        <div className="profile-summary-top">
          <span className="profile-summary-avatar" aria-hidden="true">
            {profile.avatar_url ? (
              <span
                style={{ backgroundImage: `url(${profile.avatar_url})` }}
              />
            ) : (
              initials
            )}
          </span>
          <span className="profile-account-badge">
            <ShieldCheck size={13} aria-hidden="true" /> Customer
          </span>
        </div>

        <h2 id="profile-summary-title">{displayName}</h2>
        <p className="profile-summary-location">
          <MapPin size={13} aria-hidden="true" />
          {displayLocation || "Location not added yet"}
        </p>
        <p
          className={
            displayBio
              ? "profile-summary-bio"
              : "profile-summary-bio profile-summary-bio-muted"
          }
        >
          {displayBio ||
            "No bio added yet. Add a few words about yourself so professionals know who they are working with."}
        </p>
        <p className="profile-avatar-note">
          Profile photo uploads aren&apos;t available yet. Your avatar uses
          your saved profile image or your initials.
        </p>

        <dl className="profile-meta-list">
          <div>
            <dt>
              <Mail size={13} aria-hidden="true" /> Email
            </dt>
            <dd>{email || "Email unavailable"}</dd>
          </div>
          <div>
            <dt>
              <Phone size={13} aria-hidden="true" /> Phone
            </dt>
            <dd>{phone}</dd>
          </div>
          <div>
            <dt>
              <CalendarDays size={13} aria-hidden="true" /> Member since
            </dt>
            <dd>
              <time dateTime={profile.created_at}>
                {formatProfileDate(profile.created_at)}
              </time>
            </dd>
          </div>
          <div>
            <dt>
              <Clock3 size={13} aria-hidden="true" /> Last updated
            </dt>
            <dd>
              <time dateTime={profile.updated_at}>
                {formatProfileDate(profile.updated_at)}
              </time>
            </dd>
          </div>
        </dl>
      </aside>

      <section
        className="profile-details-card"
        aria-labelledby="profile-details-title"
      >
        <div className="profile-details-header">
          <div>
            <span className="customer-eyebrow">
              <span /> PERSONAL DETAILS
            </span>
            <h2 id="profile-details-title">Your details</h2>
          </div>
        </div>

        {savedMessage && !editing && (
          <p
            className="profile-success-alert"
            role="status"
            aria-live="polite"
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{savedMessage}</span>
          </p>
        )}

        {!editing ? (
          <div className="profile-view">
            <div className="profile-view-grid">
              <div className="profile-view-item">
                <span>Full name</span>
                <strong>{displayName}</strong>
              </div>
              <div className="profile-view-item">
                <span>City</span>
                <strong>{savedValues.city.trim() || "Not provided"}</strong>
              </div>
              <div className="profile-view-item">
                <span>Area</span>
                <strong>{savedValues.area.trim() || "Not provided"}</strong>
              </div>
              <div className="profile-view-item profile-view-item-wide">
                <span>Bio</span>
                {displayBio ? (
                  <p>{displayBio}</p>
                ) : (
                  <p className="profile-view-muted">No bio added yet.</p>
                )}
              </div>
            </div>

            <div className="profile-details-actions">
              <button
                className="customer-button customer-button-primary profile-edit-button"
                type="button"
                onClick={handleEdit}
              >
                <Pencil size={15} aria-hidden="true" /> Edit profile
              </button>
            </div>
          </div>
        ) : (
          <form
            className="profile-edit-form"
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="profile-form-grid">
              <label
                className="profile-field profile-field-wide"
                htmlFor="profile-full-name"
              >
                <span>
                  Full name <b>*</b>
                </span>
                <input
                  id="profile-full-name"
                  type="text"
                  value={values.full_name}
                  onChange={(event) =>
                    handleChange("full_name", event.target.value)
                  }
                  placeholder="Your full name"
                  autoComplete="name"
                  maxLength={PROFILE_LIMITS.fullName}
                  disabled={saving}
                  aria-invalid={Boolean(fieldErrors.full_name)}
                  aria-describedby={
                    fieldErrors.full_name
                      ? "profile-full-name-error"
                      : undefined
                  }
                />
                {fieldErrors.full_name && (
                  <span
                    id="profile-full-name-error"
                    className="profile-field-error"
                    role="alert"
                  >
                    {fieldErrors.full_name}
                  </span>
                )}
              </label>

              <label className="profile-field" htmlFor="profile-city">
                <span>
                  City <small>Optional</small>
                </span>
                <input
                  id="profile-city"
                  type="text"
                  value={values.city}
                  onChange={(event) =>
                    handleChange("city", event.target.value)
                  }
                  placeholder="For example, Pune"
                  autoComplete="address-level2"
                  maxLength={PROFILE_LIMITS.city}
                  disabled={saving}
                  aria-invalid={Boolean(fieldErrors.city)}
                  aria-describedby={
                    fieldErrors.city ? "profile-city-error" : undefined
                  }
                />
                {fieldErrors.city && (
                  <span
                    id="profile-city-error"
                    className="profile-field-error"
                    role="alert"
                  >
                    {fieldErrors.city}
                  </span>
                )}
              </label>

              <label className="profile-field" htmlFor="profile-area">
                <span>
                  Area <small>Optional</small>
                </span>
                <input
                  id="profile-area"
                  type="text"
                  value={values.area}
                  onChange={(event) =>
                    handleChange("area", event.target.value)
                  }
                  placeholder="Neighborhood or area"
                  autoComplete="address-level3"
                  maxLength={PROFILE_LIMITS.area}
                  disabled={saving}
                  aria-invalid={Boolean(fieldErrors.area)}
                  aria-describedby={
                    fieldErrors.area ? "profile-area-error" : undefined
                  }
                />
                {fieldErrors.area && (
                  <span
                    id="profile-area-error"
                    className="profile-field-error"
                    role="alert"
                  >
                    {fieldErrors.area}
                  </span>
                )}
              </label>

              <label
                className="profile-field profile-field-wide"
                htmlFor="profile-bio"
              >
                <span>
                  Bio <small>Optional</small>
                </span>
                <textarea
                  id="profile-bio"
                  rows={4}
                  value={values.bio}
                  onChange={(event) =>
                    handleChange("bio", event.target.value)
                  }
                  placeholder="Share a little about yourself, your home, or how you prefer to coordinate."
                  maxLength={PROFILE_LIMITS.bio}
                  disabled={saving}
                  aria-invalid={Boolean(fieldErrors.bio)}
                  aria-describedby={
                    fieldErrors.bio
                      ? "profile-bio-error"
                      : "profile-bio-help"
                  }
                />
                {fieldErrors.bio ? (
                  <span
                    id="profile-bio-error"
                    className="profile-field-error"
                    role="alert"
                  >
                    {fieldErrors.bio}
                  </span>
                ) : (
                  <span id="profile-bio-help" className="profile-field-help">
                    Up to {PROFILE_LIMITS.bio} characters.
                  </span>
                )}
              </label>
            </div>

            {formError && (
              <p
                className="profile-error-alert"
                role="alert"
                aria-live="assertive"
              >
                <AlertCircle size={16} aria-hidden="true" />
                <span>{formError}</span>
              </p>
            )}

            <p className="profile-form-note">
              Email, phone, account type, and profile photo are read-only in
              this phase.
            </p>

            <div className="profile-form-actions">
              <button
                className="customer-button customer-button-secondary"
                type="button"
                onClick={handleCancel}
                disabled={saving}
              >
                <X size={15} aria-hidden="true" /> Cancel
              </button>
              <button
                className="customer-button customer-button-primary"
                type="submit"
                disabled={saving}
                aria-busy={saving}
              >
                {saving ? (
                  <>
                    <LoaderCircle
                      className="profile-spinner"
                      size={15}
                      aria-hidden="true"
                    />{" "}
                    Saving...
                  </>
                ) : (
                  <>
                    <Save size={15} aria-hidden="true" /> Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
