"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, MapPin, Search } from "lucide-react";
import type { getWorkerBrowseData, WorkerJob } from "./data";
import { loadWorkerJobPage } from "./actions";
import styles from "./jobs.module.css";

type BrowseData = Awaited<ReturnType<typeof getWorkerBrowseData>>;
const emptyJobs: WorkerJob[] = [];

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function formatBudget(min: number | null, max: number | null, currency: string | null) {
  if (min === null && max === null) return null;
  const prefix = currency ? `${currency} ` : "";
  const amount = (value: number) => value.toLocaleString("en-PK");
  if (min !== null && max !== null) return `${prefix}${amount(min)} – ${amount(max)}`;
  return min !== null ? `From ${prefix}${amount(min)}` : `Up to ${prefix}${amount(max as number)}`;
}

function locationLabel(area: string | null, city: string | null) {
  return [area, city].filter(Boolean).join(", ");
}

export default function BrowseJobs({ data }: { data: BrowseData }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [jobType, setJobType] = useState("");
  const [sort, setSort] = useState("newest");
  const [jobs, setJobs] = useState<WorkerJob[]>(data.state === "loaded" ? data.jobs : emptyJobs);
  const [total, setTotal] = useState(data.state === "loaded" ? data.total : 0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);

  const categories = useMemo(
    () => [...new Set(jobs.map((job) => job.category).filter((value): value is string => Boolean(value)))].sort(),
    [jobs],
  );

  const filteredJobs = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    const filtered = jobs.filter((job) => {
      const searchable = [job.title, job.description ?? "", ...job.skills].join(" ").toLocaleLowerCase();
      return (!needle || searchable.includes(needle)) &&
        (!category || job.category === category) &&
        (!jobType || job.type === jobType);
    });

    return filtered.sort((a, b) => {
      if (sort === "budget") {
        const budgetA = a.budgetMax ?? a.budgetMin ?? -1;
        const budgetB = b.budgetMax ?? b.budgetMin ?? -1;
        return budgetB - budgetA;
      }
      return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
    });
  }, [jobs, search, category, jobType, sort]);

  const hasFilters = Boolean(search || category || jobType || sort !== "newest");
  function clearFilters() {
    setSearch("");
    setCategory("");
    setJobType("");
    setSort("newest");
  }

  async function loadMore() {
    if (loadingMore || jobs.length >= total) return;
    setLoadingMore(true);
    setLoadMoreFailed(false);
    try {
      const nextPage = page + 1;
      const result = await loadWorkerJobPage(nextPage);
      if (result.state !== "loaded") {
        setLoadMoreFailed(true);
        return;
      }
      setJobs((current) => {
        const existing = new Set(current.map((job) => job.id));
        return [...current, ...result.jobs.filter((job) => !existing.has(job.id))];
      });
      setTotal(result.total);
      setPage(nextPage);
    } catch {
      setLoadMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  if (data.state === "auth") {
    return (
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div><span className={styles.eyebrow}>KaamHub marketplace</span><h1>Browse Jobs</h1></div>
        </header>
        <StatePanel
          title={data.authState === "signed-out" ? "Sign in to browse jobs" : "Your sign-in couldn’t be checked"}
          message={data.authState === "signed-out"
            ? "Open opportunities are available from your worker account."
            : "Please try again shortly. Job data has not been loaded."}
          icon={<BriefcaseBusiness size={20} aria-hidden="true" />}
        />
      </div>
    );
  }

  if (data.state === "error") {
    return (
      <div className={styles.page}>
        <PageHeading count="" />
        <StatePanel
          title="Jobs couldn’t be loaded"
          message="The marketplace request failed. Please try again in a little while."
          icon={<BriefcaseBusiness size={20} aria-hidden="true" />}
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeading count={`${filteredJobs.length} ${filteredJobs.length === 1 ? "match" : "matches"} in ${jobs.length} loaded${total > jobs.length ? ` · ${total} open jobs` : ""}`} />

      <section className={styles.toolbar} aria-label="Filter jobs">
        <div className={styles.searchField}>
          <label htmlFor="job-search">Search jobs</label>
          <div className={styles.searchBox}>
            <Search size={16} aria-hidden="true" />
            <input
              id="job-search"
              className={styles.searchInput}
              type="search"
              placeholder="Title, description or skill"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
        <div className={styles.filterField}>
          <label htmlFor="job-category">Category</label>
          <select id="job-category" className={styles.select} value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div className={styles.filterField}>
          <label htmlFor="job-type">Job type</label>
          <select id="job-type" className={styles.select} value={jobType} onChange={(event) => setJobType(event.target.value)}>
            <option value="">All types</option>
            <option value="SKILL">Skill required</option>
            <option value="NO_SKILL">No specific skill</option>
          </select>
        </div>
        <div className={styles.filterField}>
          <label htmlFor="job-sort">Sort by</label>
          <select id="job-sort" className={styles.select} value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">Newest</option>
            <option value="budget">Highest budget</option>
          </select>
        </div>
        <button className={styles.clearButton} type="button" onClick={clearFilters} disabled={!hasFilters}>Clear Filters</button>
      </section>

      {jobs.length === 0 ? (
        <StatePanel
          title="No open jobs right now"
          message="New opportunities will appear here when customers post open jobs."
          icon={<BriefcaseBusiness size={20} aria-hidden="true" />}
        />
      ) : filteredJobs.length === 0 ? (
        <StatePanel
          title="No jobs match these filters"
          message="Try another search or clear your filters to see more open opportunities."
          icon={<Search size={20} aria-hidden="true" />}
          action={<button type="button" className={styles.clearButton} onClick={clearFilters}>Clear Filters</button>}
        />
      ) : (
        <div className={styles.jobGrid}>
          {filteredJobs.map((job) => {
            const posted = formatDate(job.createdAt);
            const location = locationLabel(job.area, job.city);
            const budget = formatBudget(job.budgetMin, job.budgetMax, job.currency);
            return (
              <Link
                className={styles.jobCard}
                href={`/worker/jobs/${encodeURIComponent(job.id)}`}
                key={job.id}
                aria-label={`View details for ${job.title}`}
              >
                <div className={styles.jobMetaTop}>
                  {job.category && <span className={styles.category}>{job.category}</span>}
                  {posted && <time className={styles.postedDate} dateTime={job.createdAt ?? undefined}>{posted}</time>}
                </div>
                <h2>{job.title}</h2>
                {job.description && <p className={styles.description}>{job.description}</p>}
                <div className={styles.jobFacts}>
                  {location && <span className={styles.jobFact}><MapPin size={14} aria-hidden="true" />{location}</span>}
                  {job.type && <span className={styles.jobFact}>{job.type === "SKILL" ? "Skill required" : "No specific skill"}</span>}
                  {budget && <strong className={styles.budget}>{budget}</strong>}
                </div>
                {job.skills.length > 0 && (
                  <div className={styles.skillList} aria-label="Required skills">
                    {job.skills.slice(0, 4).map((skill) => <span className={styles.skill} key={skill}>{skill}</span>)}
                    {job.skills.length > 4 && <span className={styles.skill}>+{job.skills.length - 4}</span>}
                  </div>
                )}
                <span className={styles.jobLink}>
                  View Details <ArrowRight size={14} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      )}
      {total > jobs.length && (
        <div className={styles.loadMoreWrap}>
          {loadMoreFailed && <p className={styles.loadMoreError} role="status">More jobs couldn’t be loaded. Please try again.</p>}
          <button className={styles.clearButton} type="button" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading jobs…" : "Load More Jobs"}
          </button>
        </div>
      )}
    </div>
  );
}

function PageHeading({ count }: { count: string }) {
  return (
    <header className={styles.pageHeader}>
      <div>
        <span className={styles.eyebrow}>KaamHub marketplace</span>
        <h1>Browse Jobs</h1>
        <p>Explore open jobs and find work that fits your skills.</p>
      </div>
      {count && <p className={styles.resultCount} aria-live="polite">{count}</p>}
    </header>
  );
}

function StatePanel({
  title,
  message,
  icon,
  action,
}: {
  title: string;
  message: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className={styles.statePanel} role="status">
      <span className={styles.stateIcon}>{icon}</span>
      <h2>{title}</h2>
      <p>{message}</p>
      {action}
    </section>
  );
}
