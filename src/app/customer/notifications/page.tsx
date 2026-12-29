import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Bell, ListFilter } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyJobs } from "@/lib/actions/jobs";
import { getMyApplications } from "@/lib/actions/applications";
import { getMyPayments } from "@/lib/actions/payments";
import { buildCustomerActivity } from "@/lib/activity/customer-activity";
import ActivityBoard, { type ActivitySourceErrors } from "./activity-board";

export default function CustomerRecentActivityPage() {
  return (
    <Suspense
      fallback={
        <main className="customer-dashboard">
          <div className="customer-loading">Loading your recent activity…</div>
        </main>
      }
    >
      <CustomerRecentActivityContent />
    </Suspense>
  );
}

async function CustomerRecentActivityContent() {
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

  const [profileResult, jobsResult, applicationsResult, paymentsResult] =
    await Promise.all([
      getMyProfile(),
      getMyJobs(),
      getMyApplications(),
      getMyPayments(),
    ]);

  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";

  const jobs = jobsResult.success ? jobsResult.jobs : [];
  const applications = applicationsResult.success
    ? applicationsResult.applications
    : [];
  const payments = paymentsResult.success ? paymentsResult.payments : [];

  const activities = buildCustomerActivity({ jobs, applications, payments });

  const sourceErrors: ActivitySourceErrors = {
    jobs: jobsResult.success
      ? null
      : jobsResult.error || "Could not load your jobs.",
    applications: applicationsResult.success
      ? null
      : applicationsResult.error || "Could not load your applications.",
    payments: paymentsResult.success
      ? null
      : paymentsResult.error || "Could not load your payments.",
  };

  return (
    <div className="customer-dashboard">
      <CustomerNav
        fullName={fullName}
        avatarUrl={profile?.avatar_url ?? null}
        activePage="activity"
      />
      <main className="customer-dashboard-main customer-jobs-main activity-main">
        <section
          className="jobs-hero activity-hero"
          aria-labelledby="activity-title"
        >
          <div className="jobs-hero-copy">
            <span className="customer-eyebrow">
              <span /> YOUR RECENT ACTIVITY
            </span>
            <h1 id="activity-title">Recent Activity</h1>
            <p>
              See the latest updates from your jobs, applications, and payment
              records in one place. This read-only view is built from your
              existing records; it does not create persistent notifications or
              track unread items.
            </p>
            <div className="jobs-hero-actions">
              <Link
                className="customer-button customer-button-primary"
                href="/customer/jobs"
              >
                View My Jobs <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                className="customer-button customer-button-secondary"
                href="/customer#post-job"
              >
                Post a job
              </Link>
            </div>
          </div>
          <div className="jobs-hero-art activity-hero-art" aria-hidden="true">
            <span className="jobs-art-orbit" />
            <span className="jobs-art-icon">
              <Bell size={24} aria-hidden="true" />
            </span>
            <div>
              <small>KAAMHUB ACTIVITY</small>
              <b>
                Your updates,
                <br />
                in one clear place.
              </b>
            </div>
          </div>
        </section>

        <section
          className="customer-section jobs-listing activity-listing"
          aria-labelledby="activity-list-title"
        >
          <div className="customer-section-heading">
            <div>
              <span className="customer-eyebrow">
                <span /> ACTIVITY FROM YOUR RECORDS
              </span>
              <h2 id="activity-list-title">Latest updates</h2>
            </div>
            <p>
              <ListFilter size={13} aria-hidden="true" /> Search by job,
              applicant, or status, and filter by activity type.
            </p>
          </div>
          <ActivityBoard activities={activities} sourceErrors={sourceErrors} />
        </section>

        <footer className="customer-dashboard-footer">
          <span>KaamHub · Good help, closer to home.</span>
          <Link href="/customer">Back to your dashboard</Link>
        </footer>
      </main>
    </div>
  );
}
