"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, MapPin, Pencil, UserRound, Wrench } from "lucide-react";
import { updateMyProfile } from "@/lib/actions/profiles";
import {
  UNSAVED_CHANGES_MESSAGE,
  useNavigationBlocker,
} from "../navigation-blocker";
import styles from "./profile.module.css";
import type { WorkerProfileRecord } from "./profile-types";

export default function WorkerProfile({
  profile: initialProfile,
  initialEdit,
  verifiedSkillNames,
}: {
  profile: WorkerProfileRecord;
  initialEdit: boolean;
  verifiedSkillNames: string[] | null;
}) {
  const router = useRouter();
  const { confirmNavigation, setNavigationBlocked } = useNavigationBlocker();
  const [profile, setProfile] = useState(initialProfile);
  const [editing, setEditing] = useState(initialEdit);
  const [lastInitialEdit, setLastInitialEdit] = useState(initialEdit);
  const [fullName, setFullName] = useState(initialProfile.full_name ?? "");
  const [city, setCity] = useState(initialProfile.city ?? "");
  const [area, setArea] = useState(initialProfile.area ?? "");
  const [bio, setBio] = useState(initialProfile.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ success: boolean; message: string } | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  if (initialEdit !== lastInitialEdit) {
    setLastInitialEdit(initialEdit);
    setEditing(initialEdit);

    if (!initialEdit) {
      setFullName(profile.full_name ?? "");
      setCity(profile.city ?? "");
      setArea(profile.area ?? "");
      setBio(profile.bio ?? "");
    }
  }

  const hasUnsavedChanges = editing && (
    fullName.trim() !== (profile.full_name?.trim() ?? "") ||
    (city.trim() || null) !== (profile.city?.trim() || null) ||
    (area.trim() || null) !== (profile.area?.trim() || null) ||
    (bio.trim() || null) !== (profile.bio?.trim() || null)
  );

  useEffect(() => {
    if (!hasUnsavedChanges || saving) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges, saving]);

  useEffect(() => {
    setNavigationBlocked(editing && hasUnsavedChanges && !saving);
    return () => setNavigationBlocked(false);
  }, [editing, hasUnsavedChanges, saving, setNavigationBlocked]);

  function handleCancel() {
    if (
      hasUnsavedChanges &&
      !window.confirm(UNSAVED_CHANGES_MESSAGE)
    ) {
      return;
    }

    setFullName(profile.full_name ?? "");
    setCity(profile.city ?? "");
    setArea(profile.area ?? "");
    setBio(profile.bio ?? "");
    setEditing(false);
    setNotice(null);
    router.replace("/worker/profile", { scroll: false });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const cleanName = fullName.trim();
    if (!cleanName) {
      setNotice({ success: false, message: "Enter your full name." });
      return;
    }
    if (cleanName.length > 100 || city.trim().length > 100 || area.trim().length > 100 || bio.trim().length > 1000) {
      setNotice({ success: false, message: "One or more fields exceed the allowed length." });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const result = await updateMyProfile({
        full_name: cleanName,
        city: city.trim() || null,
        area: area.trim() || null,
        bio: bio.trim() || null,
      });
      if (!result.success || !result.profile) {
        setNotice({ success: false, message: result.error ?? "Your profile could not be saved. Please try again." });
        return;
      }

      const updatedProfile = result.profile as WorkerProfileRecord;
      setProfile(updatedProfile);
      setFullName(updatedProfile.full_name ?? "");
      setCity(updatedProfile.city ?? "");
      setArea(updatedProfile.area ?? "");
      setBio(updatedProfile.bio ?? "");
      setEditing(false);
      setNotice({ success: true, message: "Your profile has been updated." });
      router.replace("/worker/profile", { scroll: false });
      router.refresh();
    } catch {
      setNotice({ success: false, message: "Your profile could not be saved. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  const location = [profile.area, profile.city].filter(Boolean).join(", ");
  const displayName = profile.full_name?.trim() || "Worker profile";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "W";
  const missingProfileFields = [
    { label: "full name", value: profile.full_name },
    { label: "city", value: profile.city },
    { label: "area", value: profile.area },
    { label: "bio", value: profile.bio },
  ]
    .filter((field) => !field.value?.trim())
    .map((field) => field.label);

  return (
    <main className={styles.page}>
      <Link
        className={styles.backLink}
        href="/worker/dashboard"
        onNavigate={(event) => {
          if (!confirmNavigation()) event.preventDefault();
        }}
      >
        <ArrowLeft size={16} aria-hidden="true" /> Dashboard
      </Link>

      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Your professional profile</span>
          <h1>My Profile</h1>
          <p>Keep your information current so people can understand your experience and service area.</p>
        </div>
        {!editing && (
          <button className={styles.primaryButton} type="button" onClick={() => { setNotice(null); setEditing(true); }}>
            <Pencil size={16} aria-hidden="true" /> Edit Profile
          </button>
        )}
      </header>

      {notice && <p className={notice.success ? styles.successNotice : styles.errorNotice} role={notice.success ? "status" : "alert"}>{notice.message}</p>}

      {!editing && missingProfileFields.length > 0 && (
        <p className={styles.completenessPrompt} role="status">
          Complete your profile: add {missingProfileFields.join(", ")}.
        </p>
      )}

      <section className={styles.profileCard} aria-label="Worker profile details">
        <div className={styles.cover}><span>Worker Profile</span><span className={styles.coverPattern} aria-hidden="true" /></div>
        <div className={styles.profileBody}>
          <div className={styles.identity}>
            {profile.avatar_url && failedAvatarUrl !== profile.avatar_url ? (
              // The profile URL may be hosted outside the configured Next image hosts.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.avatar}
                src={profile.avatar_url}
                alt=""
                onError={() => setFailedAvatarUrl(profile.avatar_url)}
              />
            ) : <span className={styles.avatarFallback} aria-hidden="true">{initials}</span>}
            <div>
              <span className={styles.eyebrow}>Worker</span>
              <h2>{displayName}</h2>
              <p><MapPin size={15} aria-hidden="true" /> {location || "Location not provided"}</p>
            </div>
          </div>
          <div className={styles.divider} />
          <div className={styles.detailHeading}><h3>About</h3><UserRound size={17} aria-hidden="true" /></div>
          <p className={styles.bio}>{profile.bio?.trim() || "Add a short introduction to tell clients about your work."}</p>

          <div className={styles.divider} />
          <div className={styles.detailHeading}><h3>Skills &amp; Expertise</h3><Wrench size={17} aria-hidden="true" /></div>
          {verifiedSkillNames === null ? (
            <p className={styles.skillsEmpty}>Verified skills couldn’t be loaded right now.</p>
          ) : verifiedSkillNames.length === 0 ? (
            <p className={styles.skillsEmpty}>No verified skills yet</p>
          ) : (
            <div className={styles.skillChips}>
              {verifiedSkillNames.map((skill) => <span className={styles.skillChip} key={skill}>{skill}</span>)}
            </div>
          )}

          {editing && (
            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.formHeading}><h3>Edit profile details</h3><BadgeCheck size={17} aria-hidden="true" /></div>
              <label>Full name <span aria-hidden="true">*</span>
                <input value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={100} autoComplete="name" />
              </label>
              <div className={styles.locationFields}>
                <label>City
                  <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={100} autoComplete="address-level2" />
                </label>
                <label>Area
                  <input value={area} onChange={(event) => setArea(event.target.value)} maxLength={100} />
                </label>
              </div>
              <label>Bio
                <textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={5} maxLength={1000} />
                <span className={styles.characterCount}>{bio.length}/1000</span>
              </label>
              <div className={styles.formActions}>
                <button className={styles.secondaryButton} type="button" disabled={saving} onClick={handleCancel}>Cancel</button>
                <button className={styles.primaryButton} type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
              </div>
            </form>
          )}
        </div>
      </section>
      <p className={styles.privacyNote}>Your profile changes are saved to your KaamHub account.</p>
    </main>
  );
}
