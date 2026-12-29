import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, CalendarDays, CheckCircle2, Clock3, Droplets, Hammer, House, MapPin, Paintbrush, ShieldCheck, Sparkles, UserRound, Wallet, XCircle, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyProfile } from "@/lib/actions/profiles";
import { getCategories } from "@/lib/actions/categories";
import { getCustomerDashboardStats, getMyRecentJobs, type CustomerDashboardStats, type CustomerRecentJob } from "@/lib/actions/jobs";
import JobPostForm from "@/app/customer/job-post-form";
import JobProgressTracker from "@/app/customer/jobs/job-progress-tracker";

const categoryIcon = (name: string, slug: string): LucideIcon => {
  const value = `${name} ${slug}`.toLowerCase();
  if (/clean|housekeep/.test(value)) return Sparkles;
  if (/plumb|water|pipe/.test(value)) return Droplets;
  if (/electric|wiring|power/.test(value)) return Zap;
  if (/paint|decor/.test(value)) return Paintbrush;
  if (/repair|handyman|carpenter/.test(value)) return Hammer;
  return House;
};

const dashboardStatCards: Array<{
  Icon: LucideIcon;
  label: string;
  stat: keyof CustomerDashboardStats;
}> = [
  { Icon: BriefcaseBusiness, label: "Total Jobs Posted", stat: "totalJobsPosted" },
  { Icon: Clock3, label: "Active Jobs", stat: "activeJobs" },
  { Icon: UserRound, label: "Applications Received", stat: "applicationsReceived" },
  { Icon: CheckCircle2, label: "Completed Jobs", stat: "completedJobs" },
];

const progressOverviewCards: Array<{
  Icon: LucideIcon;
  label: string;
  stat: keyof CustomerDashboardStats;
  hint: string;
  tone: string;
}> = [
  { Icon: BriefcaseBusiness, label: "Open", stat: "openJobs", hint: "Waiting for applications", tone: "open" },
  { Icon: UserRound, label: "Assigned", stat: "assignedJobs", hint: "Professional selected", tone: "assigned" },
  { Icon: Clock3, label: "In Progress", stat: "inProgressJobs", hint: "Work underway", tone: "in-progress" },
  { Icon: CheckCircle2, label: "Completed", stat: "completedJobs", hint: "Finished successfully", tone: "completed" },
  { Icon: XCircle, label: "Cancelled", stat: "cancelledJobs", hint: "No longer active", tone: "cancelled" },
];

function formatJobBudget(job: CustomerRecentJob) {
  const formatAmount = (amount: number) => `${job.currency ? `${job.currency} ` : ""}${amount.toLocaleString()}`;
  const minimum = job.budget_min;
  const maximum = job.budget_max;
  if (minimum === null) return maximum === null ? "Budget not provided" : `Up to ${formatAmount(maximum)}`;
  if (maximum === null) return `From ${formatAmount(minimum)}`;
  if (minimum === maximum) return formatAmount(minimum);
  return `${formatAmount(minimum)} - ${formatAmount(maximum)}`;
}

function formatJobStatus(status: string) {
  return status.toLowerCase().split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function getJobCategoryName(job: CustomerRecentJob) {
  return Array.isArray(job.categories) ? job.categories[0]?.name : job.categories?.name;
}

function formatPostedDate(createdAt: string) {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function CustomerPage() {
  return <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Loading your Customer Dashboard…</div></main>}><CustomerDashboard /></Suspense>;
}

async function CustomerDashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const userRoles: string[] = roleResult.success ? roleResult.roles as string[] : [];
  if (userRoles.includes("admin")) redirect("/admin");
  const isCustomer = roleResult.success && (
    userRoles.includes("hirer") ||
    userRoles.includes("both")
  );
  if (!isCustomer) return <RolePlaceholder role="customer" />;

  const [profileResult, categoriesResult, statsResult, recentJobsResult] = await Promise.all([
    getMyProfile(),
    getCategories(),
    getCustomerDashboardStats(),
    getMyRecentJobs(),
  ]);
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const fullName: string = profile?.full_name?.trim() || metadataName || "there";
  const firstName = fullName === "there" ? fullName : fullName.split(/\s+/)[0];
  const categories = categoriesResult.success ? categoriesResult.categories : [];

  return <div className="customer-dashboard">
    <CustomerNav fullName={fullName} avatarUrl={profile?.avatar_url ?? null} />
    <main className="customer-dashboard-main">
      <section className="customer-welcome" aria-labelledby="customer-welcome-title">
        <div className="customer-welcome-copy">
          <span className="customer-eyebrow"><span /> YOUR KAAMHUB HOME</span>
          <h1 id="customer-welcome-title">Welcome back, <em>{firstName}</em>.</h1>
          <p>Your home has a lot going on. We’re here to make getting the right help feel simple.</p>
          <div className="customer-welcome-actions">
            <Link href="#post-job" className="customer-button customer-button-primary">Post a Job <ArrowRight size={16} /></Link>
            <Link href="#categories" className="customer-button customer-button-secondary">Browse Services</Link>
          </div>
        </div>
        <div className="customer-welcome-art" aria-hidden="true">
          <div className="customer-welcome-photo" />
          <div className="customer-welcome-art-caption"><span><House size={16} /></span><b>A little more room<br />for the good stuff.</b></div>
          <span className="customer-welcome-orbit" />
        </div>
      </section>

      <section className="customer-stats" aria-label="Job statistics">
        {dashboardStatCards.map(({ Icon, label, stat }) => <article className="customer-stat-card" key={stat}><span className="customer-stat-icon"><Icon size={17} /></span><span className="customer-stat-label">{label}</span><strong>{statsResult.success ? statsResult.stats[stat] : "N/A"}</strong><small>{statsResult.success ? "Based on your activity" : "Statistics unavailable"}</small></article>)}
      </section>

      <section className="customer-section customer-progress-overview" id="job-progress-overview" aria-labelledby="job-progress-overview-title">
        <div className="customer-section-heading">
          <div><span className="customer-eyebrow"><span /> TRACK YOUR PROJECTS</span><h2 id="job-progress-overview-title">Job progress overview</h2></div>
          <p>See how your posted jobs are moving from open to completed. <Link className="customer-progress-link" href="/customer/jobs">Open My Jobs <ArrowRight size={13} aria-hidden="true" /></Link></p>
        </div>
        {statsResult.success ? <div className="customer-progress-grid">
          {progressOverviewCards.map(({ Icon, label, stat, hint, tone }) => <Link className={`customer-progress-card customer-progress-card-${tone}`} href="/customer/jobs" key={stat}>
            <span className="customer-progress-icon"><Icon size={17} /></span>
            <span className="customer-progress-copy"><span>{label}</span><strong>{statsResult.stats[stat]}</strong><small>{hint}</small></span>
          </Link>)}
        </div> : <div className="customer-empty customer-progress-empty" role="alert">
          <span className="customer-empty-icon"><BriefcaseBusiness size={20} /></span>
          <div><h3>Job progress is unavailable.</h3><p>We couldn&apos;t load the status breakdown for your jobs right now. Please try again later.</p></div>
        </div>}
      </section>

      <section className="customer-section customer-categories" id="categories" aria-labelledby="customer-categories-title">
        <div className="customer-section-heading"><div><span className="customer-eyebrow"><span /> FIND YOUR KIND OF HELP</span><h2 id="customer-categories-title">Browse services</h2></div><p>Start with what your home needs. We’ll help you take it from there.</p></div>
        {categories.length > 0 ? <div className="customer-category-grid">{categories.map((category) => {
          const Icon = categoryIcon(category.name, category.slug);
          return <Link className="customer-category-card" href={`/customer/services/${encodeURIComponent(category.slug)}`} aria-label={`Browse ${category.name} services`} key={category.id}><span className="customer-category-icon"><Icon size={20} strokeWidth={1.8} /></span><span className="customer-category-copy"><b>{category.name}</b><small>{category.description || "Explore this service"}</small></span><span className="customer-category-arrow" aria-hidden="true"><ArrowRight size={16} /></span></Link>;
        })}</div> : <div className="customer-empty customer-category-empty"><span className="customer-empty-icon"><House size={20} /></span><div><h3>{categoriesResult.success ? "Service categories are on their way." : "We couldn’t load service categories."}</h3><p>{categoriesResult.success ? "When services are available in your area, you’ll find them here." : "Please try again later. No sample categories are being shown."}</p></div></div>}
      </section>

      <div className="customer-lower-grid">
        <section className="customer-section customer-jobs" id="my-jobs" aria-labelledby="customer-jobs-title">
          <div className="customer-section-heading customer-section-heading-compact"><div><span className="customer-eyebrow"><span /> YOUR PROJECTS</span><h2 id="customer-jobs-title">My recent jobs</h2></div></div>
          {!recentJobsResult.success ? <div className="customer-empty customer-jobs-empty" role="alert"><span className="customer-empty-icon"><BriefcaseBusiness size={20} /></span><div><h3>Your recent jobs are unavailable.</h3><p>We couldn&apos;t load your jobs right now. Please try again later.</p><Link className="customer-inline-link" href="/customer/services">Browse services <ArrowRight size={15} /></Link></div></div> : recentJobsResult.jobs.length === 0 ? <div className="customer-empty customer-jobs-empty"><span className="customer-empty-icon"><BriefcaseBusiness size={20} /></span><div><h3>You haven&apos;t posted a job yet.</h3><p>Your recent jobs will appear here after you post one.</p><div className="customer-recent-job-actions"><Link className="customer-button customer-button-primary" href="#post-job">Job posting info</Link><Link className="customer-button customer-button-secondary" href="/customer/services">Browse Services</Link></div></div></div> : <div className="customer-recent-jobs">{recentJobsResult.jobs.map((job) => <article className="customer-recent-job" key={job.id}>
            <div className="customer-recent-job-heading"><div><span className="customer-recent-job-category">{getJobCategoryName(job) || "Category unavailable"}</span><h3>{job.title}</h3></div><span className="customer-recent-job-status">{formatJobStatus(job.status)}</span></div>
            <div className="customer-recent-job-details"><span><MapPin size={14} />{[job.area, job.city].filter(Boolean).join(", ") || "Location not provided"}</span><span><Wallet size={14} />{formatJobBudget(job)}</span><span><CalendarDays size={14} />Posted <time dateTime={job.created_at}>{formatPostedDate(job.created_at)}</time></span></div>
            <JobProgressTracker status={job.status} updatedAt={job.updated_at} variant="compact" />
          </article>)}</div>}
        </section>

        <section className="customer-profile-card" id="profile" aria-labelledby="customer-profile-title">
          <div className="customer-profile-top"><span className="customer-profile-avatar">{profile?.avatar_url ? <span style={{ backgroundImage: `url(${profile.avatar_url})` }} /> : fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span><span className="customer-eyebrow"><span /> YOUR PROFILE</span></div>
          <h2 id="customer-profile-title">{profile?.full_name || fullName}</h2>
          {profileResult.success && profile ? <><p className="customer-profile-location">{[profile.area, profile.city].filter(Boolean).join(", ") || "Add your area and city when you’re ready."}</p><p className="customer-profile-bio">{profile.bio || "A few details about you can help professionals understand who they’re working with."}</p></> : <p className="customer-profile-bio">Your profile details aren’t available right now.</p>}
          <div className="customer-profile-footer">
            <span className="customer-profile-note">Keep your details up to date for a more personal experience.</span>
            <Link className="customer-profile-edit-link" href="/customer/profile">Edit Profile <ArrowRight size={13} aria-hidden="true" /></Link>
          </div>
        </section>
      </div>

      <section className="customer-section customer-how" id="post-job" aria-labelledby="customer-how-title">
        <div className="customer-how-heading"><span className="customer-eyebrow"><span /> A SIMPLE WAY FORWARD</span><h2 id="customer-how-title">From “I need help” to<br /><em>“that’s taken care of.”</em></h2><p>Here’s how your KaamHub journey works.</p></div>
        <div className="customer-how-steps"><article><span>01</span><span className="customer-step-icon"><House size={18} /></span><h3>Choose a service</h3><p>Browse the categories and find the right kind of help for your home.</p></article><article><span>02</span><span className="customer-step-icon"><BriefcaseBusiness size={18} /></span><h3>Post your job</h3><p>Share the details, timing, and budget so experts know what you need.</p></article><article><span>03</span><span className="customer-step-icon"><UserRound size={18} /></span><h3>Review applications</h3><p>Look through the experts who respond to your project.</p></article><article><span>04</span><span className="customer-step-icon"><ShieldCheck size={18} /></span><h3>Hire with confidence</h3><p>Choose the professional who feels right for the job.</p></article></div>
        <JobPostForm categories={categories} categoryLoadError={categoriesResult.success ? null : "Categories are unavailable right now."} />
      </section>

      <footer className="customer-dashboard-footer"><span>KaamHub · Good help, closer to home.</span><Link href="/">Back to KaamHub</Link></footer>
    </main>
  </div>;
}
