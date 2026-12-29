import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import SettingsAppearance from "./settings-appearance";
import { getCurrentUser } from "@/lib/actions/auth";
import { Mail, UserRound } from "lucide-react";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyProfile } from "@/lib/actions/profiles";

export default function CustomerSettingsPage() {
  return (
    <div className="customer-dashboard">
      <Suspense
        fallback={
          <main className="customer-dashboard">
            <div className="customer-loading">Loading your settings…</div>
          </main>
        }
      >
        <CustomerSettingsContent />
      </Suspense>
    </div>
  );
}

async function CustomerSettingsContent() {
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
  const role = roles.join(", ");

  // ----- Account preferences -----
  const accountPrefs = (
    <section className="customer-section" aria-labelledby="settings-account-title">
      <div className="customer-section-heading">
        <div>
          <span className="customer-eyebrow"><span /> ACCOUNT PREFERENCES</span>
          <h2 id="settings-account-title">Account preferences</h2>
        </div>
      </div>
      <div className="profile-details-card">
        <dl className="profile-meta-list">
          <div>
            <dt><Mail aria-hidden="true" /> Email</dt>
            <dd>{email || "Email unavailable"}</dd>
          </div>
          <div>
            <dt><UserRound aria-hidden="true" /> Role</dt>
            <dd>{role || "Role unavailable"}</dd>
          </div>
        </dl>
      </div>
      <Link href="/customer/profile">
        Go to My Profile <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section>
  );

  // ----- Notifications -----
  const notifications = (
    <section className="customer-section" aria-labelledby="settings-notifications-title">
      <div className="customer-section-heading">
        <div>
          <span className="customer-eyebrow"><span /> NOTIFICATIONS</span>
          <h2 id="settings-notifications-title">Notifications</h2>
        </div>
      </div>
    </section>
  );

  // ----- Privacy & security -----
  const privacySecurity = (
    <section className="customer-section" aria-labelledby="settings-privacy-title">
      <div className="customer-section-heading">
        <div>
          <span className="customer-eyebrow"><span /> PRIVACY &amp; SECURITY</span>
          <h2 id="settings-privacy-title">Privacy &amp; security</h2>
        </div>
      </div>
      <div className="profile-details-card">
        <p>
          Account data, such as your profile details, is stored with your
          KaamHub account. You can review it on the profile page.
        </p>
      </div>
    </section>
  );

  return (
    <div className="customer-dashboard">
      <CustomerNav
        fullName={fullName}
        avatarUrl={profile?.avatar_url ?? null}
        activePage="settings"
      />
      <main className="customer-dashboard-main">
        <Link href="/customer" className="jobs-back-link">
          <ArrowLeft size={15} aria-hidden="true" /> Back to dashboard
        </Link>

        <section className="jobs-hero">
          <div className="jobs-hero-copy">
            <span>YOUR SETTINGS</span>
            <h1>Settings</h1>
            <p>Review your account details.</p>
          </div>
          <div aria-hidden="true">
            <small>KAAMHUB SETTINGS</small>
            <b>Your preferences, in one place.</b>
          </div>
        </section>

        {accountPrefs}

        {notifications}

        {privacySecurity}

        <SettingsAppearance />

        <footer className="customer-dashboard-footer">
          <span>KaamHub · Good help, closer to home.</span>
          <Link href="/customer">Back to your dashboard</Link>
        </footer>
      </main>
    </div>
  );
}