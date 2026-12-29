"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Search,
  UserRound,
  Wallet,
} from "lucide-react";
import {
  CUSTOMER_ACTIVITY_FILTERS,
  type CustomerActivityFilter,
  type CustomerActivityItem,
  type CustomerActivityType,
} from "@/lib/activity/customer-activity";

export type ActivitySourceErrors = {
  jobs: string | null;
  applications: string | null;
  payments: string | null;
};

type ActivityBoardProps = {
  activities: CustomerActivityItem[];
  sourceErrors: ActivitySourceErrors;
};

function ActivityIcon({ type }: { type: CustomerActivityType }) {
  switch (type) {
    case "APPLICATION_RECEIVED":
      return <UserRound size={18} aria-hidden="true" />;
    case "APPLICATION_STATUS":
      return <CheckCircle2 size={18} aria-hidden="true" />;
    case "JOB_STATUS":
      return <BriefcaseBusiness size={18} aria-hidden="true" />;
    case "PAYMENT_STATUS":
      return <Wallet size={18} aria-hidden="true" />;
  }
}

function iconTone(type: CustomerActivityType) {
  switch (type) {
    case "APPLICATION_RECEIVED":
      return "received";
    case "APPLICATION_STATUS":
      return "application";
    case "JOB_STATUS":
      return "job";
    case "PAYMENT_STATUS":
      return "payment";
  }
}

function linkLabel(type: CustomerActivityType) {
  switch (type) {
    case "APPLICATION_RECEIVED":
    case "APPLICATION_STATUS":
      return "View applications";
    case "JOB_STATUS":
      return "View job";
    case "PAYMENT_STATUS":
      return "View payments";
  }
}

function formatActivityTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export default function ActivityBoard({
  activities,
  sourceErrors,
}: ActivityBoardProps) {
  const router = useRouter();
  const [typeFilter, setTypeFilter] = useState<CustomerActivityFilter>("ALL");
  const [query, setQuery] = useState("");
  const [isRefreshing, startTransition] = useTransition();

  const counts = useMemo(() => {
    const totals: Record<CustomerActivityFilter, number> = {
      ALL: activities.length,
      APPLICATION_RECEIVED: 0,
      APPLICATION_STATUS: 0,
      JOB_STATUS: 0,
      PAYMENT_STATUS: 0,
    };

    for (const activity of activities) {
      totals[activity.type] += 1;
    }

    return totals;
  }, [activities]);

  const filteredActivities = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();

    return activities.filter((activity) => {
      if (typeFilter !== "ALL" && activity.type !== typeFilter) return false;
      if (!term) return true;

      const searchable = [
        activity.label,
        activity.title,
        activity.description,
        activity.statusLabel,
        activity.timestampPrefix,
      ]
        .join(" ")
        .toLocaleLowerCase();

      return searchable.includes(term);
    });
  }, [activities, query, typeFilter]);

  const sourceNotices = useMemo(() => {
    const notices: Array<{ key: keyof ActivitySourceErrors; label: string }> = [];
    if (sourceErrors.jobs) {
      notices.push({ key: "jobs", label: "Job activity could not be loaded right now." });
    }
    if (sourceErrors.applications) {
      notices.push({
        key: "applications",
        label: "Application activity could not be loaded right now.",
      });
    }
    if (sourceErrors.payments) {
      notices.push({
        key: "payments",
        label: "Payment activity could not be loaded right now.",
      });
    }
    return notices;
  }, [sourceErrors]);

  function handleRefresh() {
    startTransition(() => router.refresh());
  }

  function clearFilters() {
    setTypeFilter("ALL");
    setQuery("");
  }

  const allSourcesFailed = Boolean(
    sourceErrors.jobs && sourceErrors.applications && sourceErrors.payments
  );

  if (allSourcesFailed) {
    return (
      <div className="customer-empty jobs-empty-state jobs-error-state">
        <span className="customer-empty-icon">
          <AlertCircle size={22} aria-hidden="true" />
        </span>
        <div>
          <h3>We couldn&apos;t load your recent activity.</h3>
          <p>
            Something went wrong while loading your jobs, applications, and
            payments. Check your connection and try again.
          </p>
          <div className="jobs-empty-actions">
            <button
              className="customer-button customer-button-primary jobs-retry-button"
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              {isRefreshing ? (
                <>
                  <LoaderCircle className="jobs-spinner" size={15} aria-hidden="true" />{" "}
                  Retrying…
                </>
              ) : (
                <>
                  <RefreshCw size={15} aria-hidden="true" /> Try again
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasActiveFilters = typeFilter !== "ALL" || query.trim() !== "";

  return (
    <>
      {sourceNotices.length > 0 && (
        <div className="activity-source-notices" role="status" aria-live="polite">
          {sourceNotices.map((notice) => (
            <p className="activity-source-notice" key={notice.key}>
              <AlertCircle size={14} aria-hidden="true" />
              <span>
                {notice.label} Other available activity is shown below.
              </span>
            </p>
          ))}
        </div>
      )}

      {activities.length === 0 ? (
        <div className="customer-empty jobs-empty-state activity-empty-state">
          <span className="customer-empty-icon">
            <Bell size={22} aria-hidden="true" />
          </span>
          <div>
            <h3>No recent activity yet.</h3>
            <p>
              When professionals apply to your jobs, or when your jobs and
              payment records update, the latest activity will appear here.
            </p>
            <div className="jobs-empty-actions">
              <Link className="customer-button customer-button-primary" href="/customer/jobs">
                View My Jobs <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link className="customer-button customer-button-secondary" href="/customer#post-job">
                Post a job
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="jobs-toolbar activity-toolbar">
            <div className="jobs-search-wrap">
              <label className="services-search jobs-search">
                <Search size={18} aria-hidden="true" />
                <span className="sr-only">Search recent activity</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search jobs, applicants, or status"
                />
              </label>
              {query && (
                <button
                  className="services-clear-search"
                  type="button"
                  onClick={() => setQuery("")}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="activity-toolbar-controls">
              <div
                className="jobs-filters"
                role="group"
                aria-label="Filter activity by type"
              >
                {CUSTOMER_ACTIVITY_FILTERS.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    className={
                      typeFilter === filter.value
                        ? "jobs-filter active"
                        : "jobs-filter"
                    }
                    aria-pressed={typeFilter === filter.value}
                    onClick={() => setTypeFilter(filter.value)}
                  >
                    {filter.label}
                    <span>{counts[filter.value]}</span>
                  </button>
                ))}
              </div>
              <button
                className="customer-button customer-button-secondary activity-refresh-button"
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                aria-label="Refresh recent activity"
              >
                {isRefreshing ? (
                  <>
                    <LoaderCircle className="jobs-spinner" size={14} aria-hidden="true" />{" "}
                    Refreshing…
                  </>
                ) : (
                  <>
                    <RefreshCw size={14} aria-hidden="true" /> Refresh
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="jobs-result-summary" role="status" aria-live="polite">
            Showing {filteredActivities.length} of {activities.length}{" "}
            {activities.length === 1 ? "activity item" : "activity items"}
          </p>

          {filteredActivities.length === 0 ? (
            <div className="customer-empty jobs-empty-state">
              <span className="customer-empty-icon">
                <Search size={21} aria-hidden="true" />
              </span>
              <div>
                <h3>No activity matches your filters.</h3>
                <p>
                  Try a different job, applicant, status, or activity type.
                </p>
                <div className="jobs-empty-actions">
                  <button
                    className="customer-button customer-button-secondary"
                    type="button"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="activity-list">
              {filteredActivities.map((activity) => (
                <article className="activity-card" key={activity.id}>
                  <span
                    className={`activity-icon activity-icon-${iconTone(activity.type)}`}
                    aria-hidden="true"
                  >
                    <ActivityIcon type={activity.type} />
                  </span>
                  <div className="activity-card-body">
                    <div className="activity-card-top">
                      <span className="activity-kicker">{activity.label}</span>
                      <span
                        className={`activity-status activity-status-${activity.statusTone}`}
                      >
                        {activity.statusLabel}
                      </span>
                    </div>
                    <h3>
                      <Link href={activity.href}>{activity.title}</Link>
                    </h3>
                    <p className="activity-description">{activity.description}</p>
                    <div className="activity-card-footer">
                      <span className="activity-time">
                        <CalendarDays size={13} aria-hidden="true" />
                        {activity.timestamp ? (
                          <>
                            <span>{activity.timestampPrefix} </span>
                            <time dateTime={activity.timestamp}>
                              {formatActivityTimestamp(activity.timestamp)}
                            </time>
                          </>
                        ) : (
                          <span>{activity.timestampPrefix} time unavailable</span>
                        )}
                      </span>
                      <Link className="jobs-card-link" href={activity.href}>
                        {linkLabel(activity.type)}{" "}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="activity-timestamp-note">
            <Clock3 size={13} aria-hidden="true" />
            <span>
              &ldquo;Last updated&rdquo; shows when a record was most recently
              changed and may not be the exact time the displayed status was
              set. &ldquo;Marked paid&rdquo; shows when an admin verified the
              payment record.
            </span>
          </p>

          {hasActiveFilters && (
            <div className="jobs-filter-footer">
              <button
                className="jobs-clear-filters-link"
                type="button"
                onClick={clearFilters}
              >
                Reset all filters
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
