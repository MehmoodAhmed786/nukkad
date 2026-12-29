import {
  ArrowRight,
  BriefcaseBusiness,
  Check,
  Clock3,
  FileText,
  MapPin,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { io } from "next/cache";
import { getWorkerDashboardData, type WorkerDashboardData } from "./data";
import styles from "./overview.module.css";

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatBudget(min: number | null, max: number | null, currency: string | null) {
  if (min === null && max === null) return null;
  const amount = (value: number) => value.toLocaleString("en-PK");
  const unit = currency ? `${currency} ` : "";
  if (min !== null && max !== null) return `${unit}${amount(min)}–${amount(max)}`;
  return min !== null ? `From ${unit}${amount(min)}` : `Up to ${unit}${amount(max as number)}`;
}

function formatPrice(value: number | null, currency: string | null) {
  if (value === null) return "Price unavailable";
  return `${currency ? `${currency} ` : ""}${value.toLocaleString("en-PK")}`;
}

function locationLabel(city: string | null, area: string | null) {
  return [area, city].filter(Boolean).join(", ");
}

function statusClass(status: string) {
  switch (status.toUpperCase()) {
    case "PENDING": return styles.statusPending;
    case "ACCEPTED": return styles.statusAccepted;
    case "REJECTED": return styles.statusRejected;
    case "COMPLETED": return styles.statusCompleted;
    default: return styles.statusNeutral;
  }
}

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function OverviewStat({
  icon,
  value,
  label,
  detail,
}: {
  icon: React.ReactNode;
  value: number | null;
  label: string;
  detail: string;
}) {
  return (
    <article className={styles.statCard}>
      <div className={styles.statCardHeader}>
        <span className={styles.statIcon} aria-hidden="true">{icon}</span>
        <span className={styles.statLabel}>{label}</span>
      </div>
      <strong className={value === null ? styles.statUnavailable : styles.statValue}>
        {value === null ? "—" : value.toLocaleString("en-PK")}
      </strong>
      <span className={styles.statDetail}>{detail}</span>
    </article>
  );
}

function Applications({ data }: { data: WorkerDashboardData }) {
  return (
    <section className={styles.applicationsSection} aria-labelledby="applications-title">
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.sectionEyebrow}>Your activity</span>
          <h2 id="applications-title">Recent Applications</h2>
        </div>
        <span className={styles.sectionSupport}>A quick look at your latest applications</span>
      </div>

      {!data.authenticated && data.authenticationUnavailable ? (
        <div className={styles.compactError} role="status">
          <span className={styles.errorMark}>!</span>
          <div><strong>Your sign-in couldn&apos;t be checked</strong><span>Please try again later.</span></div>
        </div>
      ) : !data.authenticated ? (
        <div className={styles.compactEmpty} role="status">
          <FileText size={18} aria-hidden="true" />
          <span>Sign in to view your applications.</span>
        </div>
      ) : data.applications === null ? (
        <div className={styles.compactError} role="status">
          <span className={styles.errorMark}>!</span>
          <div><strong>Applications couldn&apos;t be loaded</strong><span>Please try again later.</span></div>
        </div>
      ) : data.applications.length === 0 ? (
        <div className={styles.compactEmpty}>
          <FileText size={18} aria-hidden="true" />
          <div><strong>No applications yet</strong><span>Your applications will appear here after you apply for your first job.</span></div>
        </div>
      ) : (
        <>
          {data.jobSummariesUnavailable && (
            <p className={styles.applicationNotice} role="status">
              Some job details couldn&apos;t be loaded. Your applications are still shown below.
            </p>
          )}
          <ul className={styles.applicationList}>
            {data.applications.map((application) => (
              <li className={styles.applicationRow} key={application.id}>
                <span className={styles.applicationMark} aria-hidden="true"><BriefcaseBusiness size={17} /></span>
                <div className={styles.applicationJob}>
                  <strong>{application.title ?? "Job details unavailable"}</strong>
                  <span>{application.category ?? "Category unavailable"} · {application.location ?? "Location unavailable"}</span>
                  <span>{formatPrice(application.proposedPrice, application.currency)} · Applied {formatDate(application.createdAt) ?? "date unavailable"}</span>
                </div>
                <span className={`${styles.statusBadge} ${statusClass(application.status)}`}>
                  {statusLabel(application.status)}
                </span>
                <Link className={styles.applicationDetailsLink} href={`/worker/jobs/${encodeURIComponent(application.jobId)}`}>
                  View Details <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link className={styles.viewAllLink} href="/worker/applications">View All Applications <ArrowRight size={12} aria-hidden="true" /></Link>
    </section>
  );
}

function ProfilePanel({ data }: { data: WorkerDashboardData }) {
  const profile = data.profile;
  const name = profile?.full_name?.trim() || data.firstName || "Worker profile";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "W";
  const location = locationLabel(profile?.city ?? null, profile?.area ?? null);

  return (
    <aside className={styles.profilePanel} aria-labelledby="profile-title">
      <div className={styles.profileCover} aria-hidden="true">
        <span>Worker Profile</span>
        <span className={styles.profileCoverMotif} />
      </div>
      <div className={styles.profileBody}>
        <div className={styles.identityRow}>
          {data.profileState === "available" && profile?.avatar_url ? (
            // User-provided profile URLs can come from any host.
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.profileAvatar} src={profile.avatar_url} alt="" />
          ) : (
            <span className={styles.profileAvatarFallback} aria-hidden="true">{initials}</span>
          )}
          <div className={styles.identityText}>
            <h2 id="profile-title">{name}</h2>
          </div>
        </div>
        {profile?.bio && data.profileState === "available" && (
          <p className={styles.profileBio}>{profile.bio}</p>
        )}

        <div className={styles.profileLocation}>
          <MapPin size={15} aria-hidden="true" />
          <span>
            {!data.authenticated
              ? data.authenticationUnavailable
                ? "Account details could not be checked"
                : "Sign in to view your worker profile"
              : data.profileState === "error"
                ? "Profile details couldn’t be loaded"
                : data.profileState === "missing"
                  ? "Worker profile not set up yet"
                  : location || "Location not provided"}
          </span>
        </div>

        <div className={styles.skillsArea}>
          <div className={styles.skillsTitle}><h3>Skills &amp; Expertise</h3><Wrench size={16} aria-hidden="true" /></div>
          {!data.authenticated && data.authenticationUnavailable ? (
            <p className={styles.skillsEmpty}>Your sign-in couldn&apos;t be checked right now.</p>
          ) : !data.authenticated ? (
            <p className={styles.skillsEmpty}>Sign in to view your skills.</p>
          ) : (
            <>
              <div className={styles.skillGroup}>
                <span className={styles.skillGroupLabel}>Verified skills</span>
                {data.skills === null ? (
                  <p className={styles.skillsEmpty}>Skills couldn&apos;t be loaded right now.</p>
                ) : data.skills.length === 0 ? (
                  <p className={styles.skillsEmpty}>No verified skills yet</p>
                ) : (
                  <div className={styles.skillChips}>
                    {data.skills.map((skill) => <span className={styles.skillChip} key={skill}>{skill}</span>)}
                  </div>
                )}
              </div>
              <div className={styles.pendingSkills}>
                <span className={styles.skillGroupLabel}>Pending verification</span>
                {data.pendingSkillRequests === null ? (
                  <p className={styles.skillsEmpty}>Pending requests couldn&apos;t be loaded right now.</p>
                ) : data.pendingSkillRequests === 0 ? (
                  <p className={styles.skillsEmpty}>No pending skill requests</p>
                ) : (
                  <p className={styles.pendingSkillSummary}>
                    <span className={styles.pendingSkillBadge}>
                      <Clock3 size={12} aria-hidden="true" />
                      {data.pendingSkillRequests.toLocaleString("en-PK")}
                    </span>
                    <span>
                      {data.pendingSkillRequests === 1
                        ? "skill request awaiting verification"
                        : "skill requests awaiting verification"}
                    </span>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        {data.authenticated && (
          <div className={styles.profileActions}>
            <Link className={styles.profileActionLink} href="/worker/profile">
              View Profile
            </Link>
            <Link className={styles.profileActionLink} href="/worker/profile?edit=true">
              Edit Profile
            </Link>
            <Link className={styles.profileActionLink} href="/worker/skills">
              My Skills
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}

function Opportunities({ data }: { data: WorkerDashboardData }) {
  return (
    <section className={styles.opportunities} aria-labelledby="opportunities-title">
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.sectionEyebrow}>Find your next project</span>
          <h2 id="opportunities-title">Available Opportunities</h2>
          <p className={styles.sectionDescription}>Explore the latest jobs available on KaamHub.</p>
        </div>
      </div>

      {!data.authenticated && data.authenticationUnavailable ? (
        <div className={styles.opportunityEmpty} role="status">
          <span className={styles.emptyBriefcase}><BriefcaseBusiness size={21} /></span>
          <strong>Your sign-in couldn&apos;t be checked</strong>
          <p>Please try again in a little while.</p>
        </div>
      ) : !data.authenticated ? (
        <div className={styles.opportunityEmpty} role="status">
          <span className={styles.emptyBriefcase}><BriefcaseBusiness size={21} /></span>
          <strong>Sign in to explore opportunities</strong>
          <p>Open jobs will be ready to browse when you&apos;re signed in.</p>
        </div>
      ) : data.jobs === null ? (
        <div className={styles.opportunityEmpty} role="status">
          <span className={styles.emptyBriefcase}><BriefcaseBusiness size={21} /></span>
          <strong>Opportunities couldn&apos;t be loaded</strong>
          <p>Please try again in a little while.</p>
        </div>
      ) : data.jobs.length === 0 ? (
        <div className={styles.opportunityEmpty}>
          <span className={styles.emptyBriefcase}><BriefcaseBusiness size={21} /></span>
          <strong>No open jobs right now</strong>
          <p>New local opportunities will appear here when they&apos;re posted.</p>
        </div>
      ) : (
        <div className={styles.jobList}>
          {data.jobs.map((job) => {
            const postedDate = formatDate(job.createdAt);
            const location = locationLabel(job.city, job.area);
            const budget = formatBudget(job.budgetMin, job.budgetMax, job.currency);
            return (
              <article className={styles.jobCard} key={job.id}>
                <div className={styles.jobCardHeader}>
                  <span className={styles.categoryChip}><Wrench size={12} aria-hidden="true" />{job.category ?? "Opportunity"}</span>
                  {postedDate && <span className={styles.jobDate}><Clock3 size={13} aria-hidden="true" />{postedDate}</span>}
                </div>
                <h3>{job.title}</h3>
                {job.description && <p className={styles.jobDescription}>{job.description}</p>}
                <div className={styles.jobMeta}>
                  {location && <span><MapPin size={14} aria-hidden="true" />{location}</span>}
                  {budget && <strong>{budget}</strong>}
                </div>
                {job.skills.length > 0 && (
                  <div className={styles.jobSkills}>
                    {job.skills.slice(0, 3).map((skill) => <span key={skill}>{skill}</span>)}
                    {job.skills.length > 3 && <span>+{job.skills.length - 3}</span>}
                  </div>
                )}
                <Link className={styles.detailsLink} href={`/worker/jobs/${encodeURIComponent(job.id)}`}>
                  View Details <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default async function WorkerDashboardPage() {
  await io();
  const data = await getWorkerDashboardData();

  if (data.workerAccess === "forbidden" || data.workerAccess === "unavailable") {
    const forbidden = data.workerAccess === "forbidden";
    return (
      <div className={styles.dashboard}>
        <section className={styles.fatalError} role="alert">
          <span className={styles.emptyBriefcase} aria-hidden="true">
            <BriefcaseBusiness size={21} />
          </span>
          <h1>{forbidden ? "Worker access required" : "Worker access couldn’t be verified"}</h1>
          <p>
            {forbidden
              ? "This dashboard is available to Worker accounts."
              : "Your Worker account could not be verified right now. Please try again shortly."}
          </p>
          <Link className={styles.retryButton} href="/">
            Back to KaamHub
          </Link>
        </section>
      </div>
    );
  }

  const greeting = !data.authenticated
    ? "Worker Dashboard"
    : data.firstName
      ? `Welcome back, ${data.firstName}`
      : "Welcome to KaamHub";

  return (
    <div className={styles.dashboard}>
      <section className={styles.welcomeHero} aria-labelledby="worker-welcome-title">
        <div className={styles.heroCopy}>
          <span className={styles.welcomeEyebrow}>Worker Workspace</span>
          <h1 id="worker-welcome-title">{greeting}</h1>
          <p>
            {data.authenticated
              ? "Explore opportunities, manage applications and showcase your professional skills."
              : data.authenticationUnavailable
                ? "Your sign-in couldn’t be checked. Please try again shortly."
              : "Sign in through KaamHub to explore work and manage your professional profile."}
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.heroPrimaryAction} href="/worker/jobs">
              Explore Jobs <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className={styles.heroSecondaryAction} href="/worker/applications">
              My Applications <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className={styles.heroArt} aria-hidden="true">
          <span className={styles.heroArchOuter} />
          <span className={styles.heroArchInner} />
          <span className={styles.heroArtLine} />
          <span className={styles.heroArtDot} />
        </div>
      </section>

      <section className={styles.statsStrip} aria-label="Worker activity overview">
        <OverviewStat
          icon={<BriefcaseBusiness size={18} />}
          value={data.availableJobs}
          label="Available Jobs"
          detail={data.availableJobs === null ? "Count unavailable" : "Total open jobs across KaamHub"}
        />
        <OverviewStat
          icon={<FileText size={18} />}
          value={data.totalApplications}
          label="My Applications"
          detail={data.totalApplications === null ? "Count unavailable" : "Applications submitted"}
        />
        <OverviewStat
          icon={<Check size={18} />}
          value={data.acceptedApplications}
          label="Accepted Applications"
          detail={data.acceptedApplications === null ? "Count unavailable" : "Applications accepted"}
        />
        <OverviewStat
          icon={<Wrench size={18} />}
          value={data.skills?.length ?? null}
          label="Verified Skills"
          detail={data.skills === null ? "Status unavailable" : "Verified skills"}
        />
      </section>

      <div className={styles.mainGrid}>
        <Opportunities data={data} />
        <ProfilePanel data={data} />
      </div>

      <Applications data={data} />
    </div>
  );
}
