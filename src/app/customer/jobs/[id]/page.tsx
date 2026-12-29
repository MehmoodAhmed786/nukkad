import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, Clock3, MapPin, MessageCircle, Tag, Wallet, Wrench } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyJobById } from "@/lib/actions/jobs";
import { getJobReviewState } from "@/lib/actions/reviews";
import JobProgressTracker from "@/app/customer/jobs/job-progress-tracker";
import JobReviewSection from "./job-review-section";
import {
  formatJobBudget,
  formatJobDate,
  formatJobDateTime,
  formatJobLocation,
  formatJobStatus,
  getJobCategory,
  getJobSkills,
  normalizeJobStatus,
} from "@/lib/jobs/format";

function statusTone(status: string) {
  switch (normalizeJobStatus(status)) {
    case "OPEN":
      return "open";
    case "ASSIGNED":
      return "assigned";
    case "IN_PROGRESS":
      return "in-progress";
    case "COMPLETED":
      return "completed";
    case "CANCELLED":
      return "cancelled";
    default:
      return "neutral";
  }
}

export default function CustomerJobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Loading job details…</div></main>}><CustomerJobDetailContent params={params} /></Suspense>;
}

async function CustomerJobDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? roleResult.roles as string[] : [];
  if (roles.includes("admin")) redirect("/admin");
  if (!roleResult.success || (!roles.includes("hirer") && !roles.includes("both"))) return <RolePlaceholder role="customer" />;

  const [profileResult, jobResult] = await Promise.all([getMyProfile(), getMyJobById(id)]);
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";
  const reviewStateResult =
    jobResult.success && normalizeJobStatus(jobResult.job.status) === "COMPLETED"
      ? await getJobReviewState(jobResult.job.id)
      : null;

  return <div className="customer-dashboard">
    <CustomerNav fullName={fullName} avatarUrl={profile?.avatar_url ?? null} activePage="jobs" />
    <main className="customer-dashboard-main jobs-detail-main">
      <Link className="jobs-back-link" href="/customer/jobs"><ArrowLeft size={15} /> Back to My Jobs</Link>

      {!jobResult.success ? <section className="customer-empty jobs-empty-state jobs-detail-error" role="alert">
        <span className="customer-empty-icon"><AlertCircle size={22} /></span>
        <div>
          <h1>We couldn&apos;t open this job.</h1>
          <p>This job may no longer be available, or it isn&apos;t part of your account. Return to My Jobs to view the jobs you&apos;ve posted.</p>
          <div className="jobs-detail-error-actions">
            <Link className="customer-button customer-button-primary" href="/customer/jobs">Back to My Jobs <ArrowRight size={15} /></Link>
            <Link className="customer-button customer-button-secondary" href="/customer">Customer dashboard</Link>
          </div>
        </div>
      </section> : (() => {
        const job = jobResult.job;
        const category = getJobCategory(job);
        const skills = getJobSkills(job);
        const status = normalizeJobStatus(job.status);
        return <>
          <section className="jobs-detail-hero" aria-labelledby="job-detail-title">
            <div className="jobs-detail-hero-top">
              <span className="customer-eyebrow"><span /> {category?.name || "JOB DETAILS"}</span>
              <span className={`jobs-status jobs-status-${statusTone(job.status)}`}>{formatJobStatus(job.status)}</span>
            </div>
            <h1 id="job-detail-title">{job.title}</h1>
            <div className="jobs-detail-meta">
              <span><MapPin size={14} aria-hidden="true" /> {formatJobLocation(job)}</span>
              <span><Wallet size={14} aria-hidden="true" /> {formatJobBudget(job)}</span>
              <span><CalendarDays size={14} aria-hidden="true" /> Posted <time dateTime={job.created_at}>{formatJobDate(job.created_at)}</time></span>
              <span><Tag size={14} aria-hidden="true" /> {category?.name || "Category unavailable"}</span>
            </div>
          </section>

          <JobProgressTracker status={job.status} createdAt={job.created_at} updatedAt={job.updated_at} variant="full" />

          <div className="jobs-detail-grid">
            <div>
              <section className="jobs-detail-card" aria-labelledby="job-description-title">
                <span className="customer-eyebrow"><span /> WHAT NEEDS TO BE DONE</span>
                <h2 id="job-description-title">Job description</h2>
                <p className="jobs-detail-description">{job.description}</p>
              </section>

              <section className="jobs-detail-card" aria-labelledby="job-skills-title">
                <span className="customer-eyebrow"><span /> SKILLS FOR THIS JOB</span>
                <h2 id="job-skills-title">Required skills</h2>
                {skills.length > 0 ? <div className="jobs-detail-skills">
                  {skills.map((skill) => <span className="jobs-skill-chip" key={skill.id}>{skill.name}</span>)}
                </div> : <p className="jobs-detail-note">{job.type === "NO_SKILL" ? "This job was posted without specific skill requirements." : "No specific skills are listed for this job."}</p>}
              </section>
            </div>

            <aside className="jobs-detail-card jobs-detail-side" aria-labelledby="job-summary-title">
              <span className="customer-eyebrow"><span /> AT A GLANCE</span>
              <h2 id="job-summary-title">Job details</h2>
              <dl className="jobs-detail-list">
                <div><dt>Status</dt><dd>{formatJobStatus(job.status)}</dd></div>
                <div><dt>Category</dt><dd>{category?.name || "Category unavailable"}</dd></div>
                <div><dt>Job type</dt><dd>{job.type === "NO_SKILL" ? "No specific skill" : "Specific skills"}</dd></div>
                <div><dt>City</dt><dd>{job.city?.trim() || "Not provided"}</dd></div>
                <div><dt>Area</dt><dd>{job.area?.trim() || "Not provided"}</dd></div>
                <div><dt>Address</dt><dd>{job.address?.trim() || "Not provided"}</dd></div>
                <div><dt>Budget</dt><dd>{formatJobBudget(job)}</dd></div>
                <div><dt>Preferred time</dt><dd>{job.scheduled_at ? <><Clock3 size={13} aria-hidden="true" /> {formatJobDateTime(job.scheduled_at)}</> : "Not provided"}</dd></div>
                <div><dt>Posted</dt><dd><time dateTime={job.created_at}>{formatJobDateTime(job.created_at)}</time></dd></div>
                <div><dt>Last updated</dt><dd><time dateTime={job.updated_at}>{formatJobDateTime(job.updated_at)}</time></dd></div>
              </dl>
              <div className="jobs-detail-side-actions">
                <Link className="customer-button customer-button-secondary" href="/customer/jobs"><ArrowLeft size={15} /> All My Jobs</Link>
                <Link className="customer-button customer-button-secondary" href="/customer/messages"><MessageCircle size={15} /> Messages</Link>
              </div>
            </aside>
          </div>

          {status === "CANCELLED" && <p className="jobs-detail-note jobs-detail-status-note"><BriefcaseBusiness size={14} aria-hidden="true" /> This job has been cancelled.</p>}
          {status === "COMPLETED" && <p className="jobs-detail-note jobs-detail-status-note"><Wrench size={14} aria-hidden="true" /> This job has been completed.</p>}

          {status === "COMPLETED" && (reviewStateResult?.success ? (
            <JobReviewSection jobId={job.id} initialState={reviewStateResult.state} />
          ) : (
            <section className="jobs-review-section" aria-labelledby="job-review-title">
              <div className="jobs-review-header">
                <div>
                  <span className="customer-eyebrow"><span /> YOUR EXPERIENCE</span>
                  <h2 id="job-review-title">Job review</h2>
                </div>
              </div>
              <p className="jobs-review-notice jobs-review-notice-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{reviewStateResult && !reviewStateResult.success ? reviewStateResult.error : "Could not load review details for this job."}</span>
              </p>
            </section>
          ))}
        </>;
      })()}

      <footer className="customer-dashboard-footer"><span>KaamHub · Good help, closer to home.</span><Link href="/customer">Back to your dashboard</Link></footer>
    </main>
  </div>;
}
