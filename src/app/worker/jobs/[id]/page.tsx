import Link from "next/link";
import { ArrowLeft, BriefcaseBusiness, MapPin } from "lucide-react";
import { getWorkerJobDetails } from "../data";
import ApplyToJob from "../apply-to-job";
import styles from "../jobs.module.css";

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "long", year: "numeric" }).format(date);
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

function DetailState({ title, message }: { title: string; message: string }) {
  return (
    <section className={styles.statePanel} role="status">
      <span className={styles.stateIcon}><BriefcaseBusiness size={20} aria-hidden="true" /></span>
      <h2>{title}</h2>
      <p>{message}</p>
    </section>
  );
}

export default async function WorkerJobDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getWorkerJobDetails(id);

  if (data.state === "invalid") {
    return (
      <div className={styles.page}>
        <BackLink />
        <DetailState title="Invalid job address" message="This job link doesn’t have a valid job ID." />
      </div>
    );
  }

  if (data.state === "auth") {
    return (
      <div className={styles.page}>
        <BackLink />
        <DetailState
          title={data.authState === "signed-out" ? "Sign in to view job details" : "Your sign-in couldn’t be checked"}
          message={data.authState === "signed-out"
            ? "Use your KaamHub worker account to view this job."
            : "Please try again shortly. Job details have not been loaded."}
        />
      </div>
    );
  }

  if (data.state === "missing") {
    return (
      <div className={styles.page}>
        <BackLink />
        <DetailState title="Job not found" message="This job may have been removed or is not available to your account." />
      </div>
    );
  }

  if (data.state === "error") {
    return (
      <div className={styles.page}>
        <BackLink />
        <DetailState title="Job details couldn’t be loaded" message="The job request failed. Please try again in a little while." />
      </div>
    );
  }

  const { job } = data;
  const location = locationLabel(job.area, job.city);
  const budget = formatBudget(job.budgetMin, job.budgetMax, job.currency);
  const isOpen = job.status.toUpperCase() === "OPEN";

  return (
    <div className={styles.page}>
      <BackLink />
      <article className={styles.detailCard}>
        <header className={styles.detailHeader}>
          <span className={styles.eyebrow}>{job.category ?? "KaamHub opportunity"}</span>
          <div className={styles.detailTitleRow}>
            <h1>{job.title}</h1>
            <span className={styles.statusBadge}>{isOpen ? "Open" : "Closed"}</span>
          </div>
          {job.createdAt && <p>Posted {formatDate(job.createdAt) ?? "date unavailable"}</p>}
        </header>

        <div className={styles.detailBody}>
          <div className={styles.detailMain}>
            <section className={styles.detailSection}>
              <h2>About this job</h2>
              <p className={styles.detailDescription}>{job.description || "No description was provided."}</p>
            </section>
            {job.skills.length > 0 && (
              <section className={styles.detailSection}>
                <h2>Required skills</h2>
                <div className={`${styles.skillList} ${styles.detailSkills}`}>
                  {job.skills.map((skill) => <span className={styles.skill} key={skill}>{skill}</span>)}
                </div>
              </section>
            )}
          </div>

          <aside className={styles.detailAside} aria-label="Job information">
            <h2>Job information</h2>
            <dl className={styles.detailFacts}>
              {budget && <Fact label="Budget" value={budget} />}
              {location && <Fact label="Location" value={<><MapPin size={13} aria-hidden="true" /> {location}</>} />}
              {job.type && <Fact label="Job type" value={job.type === "SKILL" ? "Skill required" : "No specific skill"} />}
              {job.scheduledAt && <Fact label="Schedule" value={formatDate(job.scheduledAt) ?? "Date unavailable"} />}
            </dl>
            {isOpen ? (
              <ApplyToJob jobId={job.id} currency={job.currency} />
            ) : (
              <p className={styles.applyNote}>Applications are not available for this closed job.</p>
            )}
          </aside>
        </div>
      </article>
    </div>
  );
}

function BackLink() {
  return (
    <Link className={styles.backLink} href="/worker/jobs">
      <ArrowLeft size={15} aria-hidden="true" /> Back to Browse Jobs
    </Link>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className={styles.detailFact}><dt>{label}</dt><dd>{value}</dd></div>;
}
