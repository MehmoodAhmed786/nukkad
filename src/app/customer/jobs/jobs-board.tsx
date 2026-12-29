"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, BriefcaseBusiness, CalendarDays, LoaderCircle, MapPin, RefreshCw, Search, Wallet } from "lucide-react";
import JobProgressTracker from "@/app/customer/jobs/job-progress-tracker";
import type { CustomerJob } from "@/lib/jobs/types";
import {
  formatJobBudget,
  formatJobDate,
  formatJobLocation,
  formatJobStatus,
  getJobCategory,
  getJobSkills,
  normalizeJobStatus,
} from "@/lib/jobs/format";

type StatusFilter = "ALL" | "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

const STATUS_FILTERS: Array<{ label: string; value: StatusFilter }> = [
  { label: "All", value: "ALL" },
  { label: "Open", value: "OPEN" },
  { label: "Assigned", value: "ASSIGNED" },
  { label: "In Progress", value: "IN_PROGRESS" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Cancelled", value: "CANCELLED" },
];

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

export default function JobsBoard({ jobs, loadError }: { jobs: CustomerJob[]; loadError: string | null }) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [query, setQuery] = useState("");
  const [isRefreshing, startTransition] = useTransition();

  const counts = useMemo(() => {
    const totals: Record<StatusFilter, number> = {
      ALL: jobs.length,
      OPEN: 0,
      ASSIGNED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };

    for (const job of jobs) {
      const status = normalizeJobStatus(job.status);
      if (status === "OPEN" || status === "ASSIGNED" || status === "IN_PROGRESS" || status === "COMPLETED" || status === "CANCELLED") {
        totals[status] += 1;
      }
    }

    return totals;
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return jobs.filter((job) => {
      const matchesStatus = statusFilter === "ALL" || normalizeJobStatus(job.status) === statusFilter;
      const matchesQuery = !term || job.title.toLocaleLowerCase().includes(term);
      return matchesStatus && matchesQuery;
    });
  }, [jobs, query, statusFilter]);

  function handleRetry() {
    startTransition(() => router.refresh());
  }

  function clearFilters() {
    setStatusFilter("ALL");
    setQuery("");
  }

  if (loadError) {
    return <div className="customer-empty jobs-empty-state jobs-error-state" role="alert">
      <span className="customer-empty-icon"><AlertCircle size={22} /></span>
      <div>
        <h3>We couldn&apos;t load your jobs.</h3>
        <p>Something went wrong while fetching your posted jobs. Check your connection and try again.</p>
        <div className="jobs-empty-actions">
          <button className="customer-button customer-button-primary jobs-retry-button" type="button" onClick={handleRetry} disabled={isRefreshing}>
            {isRefreshing ? <><LoaderCircle className="jobs-spinner" size={15} /> Retrying…</> : <><RefreshCw size={15} /> Try again</>}
          </button>
        </div>
      </div>
    </div>;
  }

  if (jobs.length === 0) {
    return <div className="customer-empty jobs-empty-state">
      <span className="customer-empty-icon"><BriefcaseBusiness size={22} /></span>
      <div>
        <h3>You haven&apos;t posted any jobs yet.</h3>
        <p>When you post a job, it will appear here so you can follow its status and keep every detail in one place.</p>
        <div className="jobs-empty-actions">
          <Link className="customer-button customer-button-primary" href="/customer#post-job">Post your first job <ArrowRight size={15} /></Link>
          <Link className="customer-button customer-button-secondary" href="/customer/services">Browse services</Link>
        </div>
      </div>
    </div>;
  }

  const hasActiveFilters = statusFilter !== "ALL" || query.trim() !== "";

  return <>
    <div className="jobs-toolbar">
      <div className="jobs-search-wrap">
        <label className="services-search jobs-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search jobs by title</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search jobs by title" />
        </label>
        {query && <button className="services-clear-search" type="button" onClick={() => setQuery("")}>Clear</button>}
      </div>
      <div className="jobs-filters" role="group" aria-label="Filter jobs by status">
        {STATUS_FILTERS.map((filter) => <button
          key={filter.value}
          type="button"
          className={statusFilter === filter.value ? "jobs-filter active" : "jobs-filter"}
          aria-pressed={statusFilter === filter.value}
          onClick={() => setStatusFilter(filter.value)}
        >
          {filter.label}<span>{counts[filter.value]}</span>
        </button>)}
      </div>
    </div>

    <p className="jobs-result-summary" role="status" aria-live="polite">
      Showing {filteredJobs.length} of {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
    </p>

    {filteredJobs.length === 0 ? <div className="customer-empty jobs-empty-state">
      <span className="customer-empty-icon"><Search size={21} /></span>
      <div>
        <h3>No jobs match your filters.</h3>
        <p>Try a different job title or choose another status to see more of your posted jobs.</p>
        <div className="jobs-empty-actions">
          <button className="customer-button customer-button-secondary" type="button" onClick={clearFilters}>Clear filters</button>
        </div>
      </div>
    </div> : <div className="jobs-grid">
      {filteredJobs.map((job) => {
        const category = getJobCategory(job);
        const skills = getJobSkills(job);
        const detailHref = `/customer/jobs/${encodeURIComponent(job.id)}`;
        return <article className="jobs-card" key={job.id}>
          <div className="jobs-card-top">
            <span className="jobs-card-category">{category?.name || "Category unavailable"}</span>
            <span className={`jobs-status jobs-status-${statusTone(job.status)}`}>{formatJobStatus(job.status)}</span>
          </div>
          <h3><Link href={detailHref}>{job.title}</Link></h3>
          <p className="jobs-card-description">{job.description}</p>
          {skills.length > 0 && <div className="jobs-card-skills">
            {skills.slice(0, 3).map((skill) => <span className="jobs-skill-chip" key={skill.id}>{skill.name}</span>)}
            {skills.length > 3 && <span className="jobs-skill-chip">+{skills.length - 3} more</span>}
          </div>}
          <dl className="jobs-card-meta">
            <div>
              <dt><MapPin size={12} aria-hidden="true" /> Location</dt>
              <dd>{formatJobLocation(job)}</dd>
            </div>
            <div>
              <dt><Wallet size={12} aria-hidden="true" /> Budget</dt>
              <dd>{formatJobBudget(job)}</dd>
            </div>
            <div>
              <dt><CalendarDays size={12} aria-hidden="true" /> Posted</dt>
              <dd><time dateTime={job.created_at}>{formatJobDate(job.created_at)}</time></dd>
            </div>
          </dl>
          <JobProgressTracker status={job.status} updatedAt={job.updated_at} variant="compact" />
          <div className="jobs-card-footer">
            <span className="jobs-card-type">{job.type === "NO_SKILL" ? "No specific skill" : "Specific skills"}</span>
            <Link className="jobs-card-link" href={detailHref}>View details <ArrowRight size={14} /></Link>
          </div>
        </article>;
      })}
    </div>}

    {hasActiveFilters && <div className="jobs-filter-footer">
      <button className="jobs-clear-filters-link" type="button" onClick={clearFilters}>Reset all filters</button>
    </div>}
  </>;
}
