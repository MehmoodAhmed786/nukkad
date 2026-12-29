import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, ListFilter } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyJobs } from "@/lib/actions/jobs";
import JobsBoard from "./jobs-board";

export default function CustomerJobsPage() {
  return <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Loading your jobs…</div></main>}><CustomerJobsContent /></Suspense>;
}

async function CustomerJobsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? roleResult.roles as string[] : [];
  if (roles.includes("admin")) redirect("/admin");
  if (!roleResult.success || (!roles.includes("hirer") && !roles.includes("both"))) return <RolePlaceholder role="customer" />;

  const [profileResult, jobsResult] = await Promise.all([getMyProfile(), getMyJobs()]);
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";
  const jobs = jobsResult.success ? jobsResult.jobs : [];

  return <div className="customer-dashboard">
    <CustomerNav fullName={fullName} avatarUrl={profile?.avatar_url ?? null} activePage="jobs" />
    <main className="customer-dashboard-main customer-jobs-main">
      <section className="jobs-hero" aria-labelledby="my-jobs-title">
        <div className="jobs-hero-copy">
          <span className="customer-eyebrow"><span /> YOUR PROJECTS, IN ONE PLACE</span>
          <h1 id="my-jobs-title">My Jobs</h1>
          <p>Track every job you&apos;ve posted on KaamHub. Search by title, filter by status, and open any job to see the complete details.</p>
          <div className="jobs-hero-actions">
            <Link className="customer-button customer-button-primary" href="/customer#post-job">Post a new job <ArrowRight size={15} /></Link>
          </div>
        </div>
        <div className="jobs-hero-art" aria-hidden="true">
          <span className="jobs-art-orbit" />
          <span className="jobs-art-icon"><BriefcaseBusiness size={24} /></span>
          <div>
            <small>KAAMHUB MY JOBS</small>
            <b>Every project,<br />clearly tracked.</b>
          </div>
        </div>
      </section>

      <section className="customer-section jobs-listing" aria-labelledby="jobs-list-title">
        <div className="customer-section-heading">
          <div>
            <span className="customer-eyebrow"><span /> YOUR POSTED JOBS</span>
            <h2 id="jobs-list-title">All your jobs</h2>
          </div>
          <p><ListFilter size={13} aria-hidden="true" /> Filter by status or search by job title to find a project quickly.</p>
        </div>
        <JobsBoard jobs={jobs} loadError={jobsResult.success ? null : (jobsResult.error || "Could not load your jobs.")} />
      </section>

      <footer className="customer-dashboard-footer"><span>KaamHub · Good help, closer to home.</span><Link href="/customer">Back to your dashboard</Link></footer>
    </main>
  </div>;
}
