import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, UserRound } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import ProfileForm, { ProfileLoadError } from "./profile-form";

export default function CustomerProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="customer-dashboard">
          <div className="customer-loading">Loading your profile…</div>
        </main>
      }
    >
      <CustomerProfileContent />
    </Suspense>
  );
}

async function CustomerProfileContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success
    ? (roleResult.roles as string[])
    : [];

  if (roles.includes("admin")) redirect("/admin");
  if (
    !roleResult.success ||
    (!roles.includes("hirer") && !roles.includes("both"))
  ) {
    return <RolePlaceholder role="customer" />;
  }

  const profileResult = await getMyProfile();
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";
  const email = typeof user.email === "string" ? user.email : null;

  return (
    <div className="customer-dashboard">
      <CustomerNav
        fullName={fullName}
        avatarUrl={profile?.avatar_url ?? null}
        activePage="profile"
      />
      <main className="customer-dashboard-main profile-main">
        <Link className="jobs-back-link" href="/customer">
          <ArrowLeft size={15} aria-hidden="true" /> Back to dashboard
        </Link>

        <section
          className="jobs-hero profile-hero"
          aria-labelledby="profile-page-title"
        >
          <div className="jobs-hero-copy">
            <span className="customer-eyebrow">
              <span /> YOUR KAAMHUB PROFILE
            </span>
            <h1 id="profile-page-title">My Profile</h1>
            <p>
              Keep your personal details up to date so professionals know who
              they are working with and your dashboard feels like home.
            </p>
          </div>
          <div
            className="jobs-hero-art profile-hero-art"
            aria-hidden="true"
          >
            <span className="jobs-art-orbit" />
            <span className="jobs-art-icon">
              <UserRound size={24} />
            </span>
            <div>
              <small>KAAMHUB PROFILE</small>
              <b>
                A few details,
                <br />
                a more personal experience.
              </b>
            </div>
          </div>
        </section>

        <div className="profile-content">
          {profileResult.success ? (
            <ProfileForm
              profile={profileResult.profile}
              email={email}
              fallbackName={fullName}
            />
          ) : (
            <ProfileLoadError message={profileResult.error} />
          )}
        </div>

        <footer className="customer-dashboard-footer">
          <span>KaamHub · Good help, closer to home.</span>
          <Link href="/customer">Back to your dashboard</Link>
        </footer>
      </main>
    </div>
  );
}
