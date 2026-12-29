import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ListFilter, UserRound } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyApplications } from "@/lib/actions/applications";
import ApplicationsBoard from "./applications-board";

export default function CustomerApplicationsPage() {
  return <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Loading your applications…</div></main>}><CustomerApplicationsContent /></Suspense>;
}

async function CustomerApplicationsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? roleResult.roles as string[] : [];
  if (roles.includes("admin")) redirect("/admin");
  if (!roleResult.success || (!roles.includes("hirer") && !roles.includes("both"))) return <RolePlaceholder role="customer" />;

  const [profileResult, applicationsResult] = await Promise.all([getMyProfile(), getMyApplications()]);
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";
  const applications = applicationsResult.success ? applicationsResult.applications : [];

  return <div className="customer-dashboard">
    <CustomerNav fullName={fullName} avatarUrl={profile?.avatar_url ?? null} activePage="applications" />
    <main className="customer-dashboard-main customer-jobs-main applications-main">
      <section className="jobs-hero applications-hero" aria-labelledby="applications-title">
        <div className="jobs-hero-copy">
          <span className="customer-eyebrow"><span /> APPLICATIONS TO YOUR PROJECTS</span>
          <h1 id="applications-title">Applications</h1>
          <p>Review the professionals who have applied to your posted jobs. Compare their proposed prices and messages, then open the related job for full context.</p>
          <div className="jobs-hero-actions">
            <Link className="customer-button customer-button-primary" href="/customer/jobs">View My Jobs <ArrowRight size={15} /></Link>
            <Link className="customer-button customer-button-secondary" href="/customer#post-job">Post a job</Link>
          </div>
        </div>
        <div className="jobs-hero-art applications-hero-art" aria-hidden="true">
          <span className="jobs-art-orbit" />
          <span className="jobs-art-icon"><UserRound size={24} /></span>
          <div>
            <small>KAAMHUB APPLICATIONS</small>
            <b>Good help,<br />one response at a time.</b>
          </div>
        </div>
      </section>

      <section className="customer-section jobs-listing applications-listing" aria-labelledby="applications-list-title">
        <div className="customer-section-heading">
          <div>
            <span className="customer-eyebrow"><span /> YOUR CANDIDATES</span>
            <h2 id="applications-list-title">All applications</h2>
          </div>
          <p><ListFilter size={13} aria-hidden="true" /> Search by applicant, job, or message, and filter by application status.</p>
        </div>
        <ApplicationsBoard applications={applications} loadError={applicationsResult.success ? null : (applicationsResult.error || "Could not load your applications.")} />
      </section>

      <footer className="customer-dashboard-footer"><span>KaamHub · Good help, closer to home.</span><Link href="/customer">Back to your dashboard</Link></footer>
    </main>
  </div>;
}
