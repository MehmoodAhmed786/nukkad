"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, BriefcaseBusiness, CalendarDays, LoaderCircle, MapPin, MessageCircle, RefreshCw, Search, Wallet } from "lucide-react";
import type { ApplicationStatus, CustomerApplication } from "@/lib/applications/types";
import {
  APPLICATION_STATUS_FILTERS,
  applicationStatusTone,
  formatApplicantLocation,
  formatApplicationDate,
  formatApplicationStatus,
  formatProposedPrice,
  getApplicantInitials,
  getApplicantName,
  getApplicationProfessional,
  normalizeApplicationStatus,
} from "@/lib/applications/format";
import { formatJobStatus, normalizeJobStatus } from "@/lib/jobs/format";

type StatusFilter = "ALL" | ApplicationStatus;

function jobStatusTone(status: string) {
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

export default function ApplicationsBoard({ applications, loadError }: { applications: CustomerApplication[]; loadError: string | null }) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [query, setQuery] = useState("");
  const [isRefreshing, startTransition] = useTransition();

  const counts = useMemo(() => {
    const totals: Record<StatusFilter, number> = {
      ALL: applications.length,
      PENDING: 0,
      ACCEPTED: 0,
      REJECTED: 0,
      WITHDRAWN: 0,
    };

    for (const application of applications) {
      const status = normalizeApplicationStatus(application.status);
      if (status) totals[status] += 1;
    }

    return totals;
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();

    return applications.filter((application) => {
      const status = normalizeApplicationStatus(application.status);
      const matchesStatus = statusFilter === "ALL" || status === statusFilter;
      if (!matchesStatus) return false;
      if (!term) return true;

      const profile = getApplicationProfessional(application);
      const searchable = [
        getApplicantName(profile),
        profile?.city ?? "",
        profile?.area ?? "",
        profile?.bio ?? "",
        application.job.title,
        application.message ?? "",
      ].join(" ").toLocaleLowerCase();

      return searchable.includes(term);
    });
  }, [applications, query, statusFilter]);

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
        <h3>We couldn&apos;t load your applications.</h3>
        <p>Something went wrong while fetching applications for your jobs. Check your connection and try again.</p>
        <div className="jobs-empty-actions">
          <button className="customer-button customer-button-primary jobs-retry-button" type="button" onClick={handleRetry} disabled={isRefreshing}>
            {isRefreshing ? <><LoaderCircle className="jobs-spinner" size={15} /> Retrying…</> : <><RefreshCw size={15} /> Try again</>}
          </button>
        </div>
      </div>
    </div>;
  }

  if (applications.length === 0) {
    return <div className="customer-empty jobs-empty-state applications-empty-state">
      <span className="customer-empty-icon"><BriefcaseBusiness size={22} /></span>
      <div>
        <h3>No applications yet.</h3>
        <p>When professionals apply to your posted jobs, their proposals will appear here so you can review them in one place.</p>
        <div className="jobs-empty-actions">
          <Link className="customer-button customer-button-primary" href="/customer/jobs">View My Jobs <ArrowRight size={15} /></Link>
          <Link className="customer-button customer-button-secondary" href="/customer#post-job">Post a job</Link>
        </div>
      </div>
    </div>;
  }

  const hasActiveFilters = statusFilter !== "ALL" || query.trim() !== "";

  return <>
    <div className="jobs-toolbar applications-toolbar">
      <div className="jobs-search-wrap">
        <label className="services-search jobs-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search applications</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search applicants, jobs, or messages" />
        </label>
        {query && <button className="services-clear-search" type="button" onClick={() => setQuery("")}>Clear</button>}
      </div>
      <div className="jobs-filters" role="group" aria-label="Filter applications by status">
        {APPLICATION_STATUS_FILTERS.map((filter) => <button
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
      Showing {filteredApplications.length} of {applications.length} {applications.length === 1 ? "application" : "applications"}
    </p>

    {counts.PENDING > 0 && <p className="applications-review-note">
      <AlertCircle size={14} aria-hidden="true" />
      Review decisions are not available in the dashboard yet while application permissions are being verified.
    </p>}

    {filteredApplications.length === 0 ? <div className="customer-empty jobs-empty-state">
      <span className="customer-empty-icon"><Search size={21} /></span>
      <div>
        <h3>No applications match your filters.</h3>
        <p>Try a different applicant, job title, message, or application status.</p>
        <div className="jobs-empty-actions">
          <button className="customer-button customer-button-secondary" type="button" onClick={clearFilters}>Clear filters</button>
        </div>
      </div>
    </div> : <div className="applications-grid">
      {filteredApplications.map((application) => {
        const profile = getApplicationProfessional(application);
        const applicantName = getApplicantName(profile);
        const initials = getApplicantInitials(profile);
        const statusTone = applicationStatusTone(application.status);
        const jobTone = jobStatusTone(application.job.status);
        const jobHref = `/customer/jobs/${encodeURIComponent(application.job_id)}`;
        const chatHref = `/customer/messages?application=${encodeURIComponent(application.id)}`;

        return <article className="application-card" key={application.id}>
          <div className="application-card-top">
            <Link className="application-job-link" href={jobHref}>{application.job.title}</Link>
            <span className={`application-status application-status-${statusTone}`}>{formatApplicationStatus(application.status)}</span>
          </div>

          <div className="application-applicant">
            <span className="application-avatar" aria-hidden="true">
              {profile?.avatar_url ? <span style={{ backgroundImage: `url(${profile.avatar_url})` }} /> : initials}
            </span>
            <div className="application-applicant-copy">
              <h3>{applicantName}</h3>
              <p><MapPin size={12} aria-hidden="true" /> {formatApplicantLocation(profile)}</p>
            </div>
          </div>

          {profile?.bio ? <p className="application-bio">{profile.bio}</p> : <p className="application-bio application-bio-muted">No profile bio provided.</p>}

          <div className="application-offer">
            <div>
              <span>Proposed price</span>
              <strong><Wallet size={14} aria-hidden="true" /> {formatProposedPrice(application.proposed_price, application.job.currency)}</strong>
            </div>
            <div>
              <span>Job status</span>
              <span className={`jobs-status jobs-status-${jobTone}`}>{formatJobStatus(application.job.status)}</span>
            </div>
          </div>

          <div className="application-message">
            <span>Message</span>
            <p>{application.message?.trim() || "No message included with this application."}</p>
          </div>

          <div className="application-card-footer">
            <span className="application-date"><CalendarDays size={13} aria-hidden="true" /> Applied <time dateTime={application.created_at}>{formatApplicationDate(application.created_at)}</time></span>
            <div className="application-card-actions">
              <Link className="application-chat-link" href={chatHref} prefetch={false}><MessageCircle size={14} aria-hidden="true" /> Message</Link>
              <Link className="jobs-card-link" href={jobHref}>View job <ArrowRight size={14} /></Link>
            </div>
          </div>
        </article>;
      })}
    </div>}

    {hasActiveFilters && <div className="jobs-filter-footer">
      <button className="jobs-clear-filters-link" type="button" onClick={clearFilters}>Reset all filters</button>
    </div>}
  </>;
}
