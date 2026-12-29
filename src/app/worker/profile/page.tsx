import Link from "next/link";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMySkills } from "@/lib/actions/skills";
import WorkerProfile from "./worker-profile";
import styles from "./profile.module.css";
import type { WorkerProfileRecord } from "./profile-types";

export default async function WorkerProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string | string[] }>;
}) {
  const roles = await getMyRoles();
  if (!roles.success) {
    return (
      <main className={styles.page}>
        <div className={styles.stateCard} role="alert">
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Your profile couldn’t be checked</h1>
          <p>Please sign in again and retry.</p>
          <Link className={styles.backLink} href="/login">Go to sign in</Link>
        </div>
      </main>
    );
  }
  if (!roles.roles.some((role) => role === "worker" || role === "both")) {
    return (
      <main className={styles.page}>
        <div className={styles.stateCard} role="alert">
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Worker access required</h1>
          <p>This profile page is available to Worker accounts.</p>
          <Link className={styles.backLink} href="/worker/dashboard">Back to dashboard</Link>
        </div>
      </main>
    );
  }

  const [result, skillsResult] = await Promise.all([
    getMyProfile(),
    getMySkills(),
  ]);
  if (!result.success) {
    if ("profileMissing" in result && result.profileMissing) {
      return (
        <main className={styles.page}>
          <div className={styles.stateCard} role="status">
            <span className={styles.eyebrow}>Worker workspace</span>
            <h1>Worker profile not set up yet</h1>
            <p>Your worker profile hasn’t been set up yet. Return to your dashboard to continue.</p>
            <Link className={styles.backLink} href="/worker/dashboard">Back to dashboard</Link>
          </div>
        </main>
      );
    }

    return (
      <main className={styles.page}>
        <div className={styles.stateCard} role="alert">
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Your profile couldn’t be loaded</h1>
          <p>{result.error ?? "Your profile couldn’t be loaded right now. Please try again."}</p>
          <Link className={styles.backLink} href="/worker/dashboard">Back to dashboard</Link>
        </div>
      </main>
    );
  }

  const verifiedSkillNames = skillsResult.success
    ? skillsResult.skills
        .map((item) => {
          const skill = Array.isArray(item.skills) ? item.skills[0] : item.skills;
          return (skill as { name?: string | null } | null)?.name?.trim() || null;
        })
        .filter((name): name is string => Boolean(name))
    : null;

  const params = await searchParams;
  const initialEdit = params.edit === "true";
  return (
    <WorkerProfile
      profile={result.profile as WorkerProfileRecord}
      initialEdit={initialEdit}
      verifiedSkillNames={verifiedSkillNames}
    />
  );
}
