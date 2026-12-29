"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BriefcaseBusiness, FileText, Loader2, MapPin, MessageCircle } from "lucide-react";
import { getOrCreateConversation } from "@/lib/actions/chat";
import type { WorkerApplicationsData } from "./data";
import styles from "./applications.module.css";

const filters = [
  { label: "All Applications", status: null },
  { label: "Pending", status: "PENDING" },
  { label: "Accepted", status: "ACCEPTED" },
  { label: "Rejected", status: "REJECTED" },
] as const;

export default function WorkerApplications({ data }: { data: WorkerApplicationsData }) {
  const router = useRouter();
  const [activeFilter, setActiveFilter] = useState<(typeof filters)[number]["status"]>(null);
  const [openingChatId, setOpeningChatId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<{ applicationId: string; message: string } | null>(null);

  async function handleOpenConversation(applicationId: string) {
    if (openingChatId) return;
    setOpeningChatId(applicationId);
    setChatError(null);

    try {
      const result = await getOrCreateConversation(applicationId);
      if (!result.success) {
        setChatError({ applicationId, message: result.error });
        return;
      }
      router.push(`/worker/chat/${encodeURIComponent(result.conversationId)}`);
    } catch {
      setChatError({
        applicationId,
        message: "The conversation could not be opened right now. Please try again.",
      });
    } finally {
      setOpeningChatId(null);
    }
  }

  const filteredApplications = useMemo(() => {
    if (activeFilter === null) return data.state === "loaded" ? data.applications : [];
    if (data.state !== "loaded") return [];
    return data.applications.filter((application) => application.status === activeFilter);
  }, [activeFilter, data]);

  if (data.state === "signed-out" || data.state === "forbidden" || data.state === "unavailable") {
    const title = data.state === "signed-out"
      ? "Sign in to view your applications"
      : data.state === "forbidden"
        ? "Worker access required"
        : "Your applications couldn’t be checked";
    const message = data.state === "signed-out"
      ? "Sign in with your Worker account to view applications you have submitted."
      : data.state === "forbidden"
        ? "This page is available to Worker accounts."
        : data.message;
    return <div className={styles.page}><PageHeader count="" /><StatePanel title={title} message={message} /></div>;
  }

  if (data.state === "error") {
    return <div className={styles.page}><PageHeader count="" /><StatePanel title="Applications couldn’t be loaded" message={data.message} /></div>;
  }

  return (
    <div className={styles.page}>
      <PageHeader count={`${data.applications.length} ${data.applications.length === 1 ? "application" : "applications"}`} />

      <nav className={styles.filters} aria-label="Filter applications">
        {filters.map((filter) => {
          const count = filter.status === null
            ? data.applications.length
            : data.applications.filter((application) => application.status === filter.status).length;
          const selected = activeFilter === filter.status;
          return (
            <button
              className={selected ? `${styles.filterButton} ${styles.filterActive}` : styles.filterButton}
              type="button"
              key={filter.label}
              aria-pressed={selected}
              onClick={() => setActiveFilter(filter.status)}
            >
              {filter.label}<span>{count}</span>
            </button>
          );
        })}
      </nav>

      {data.jobsError && (
        <div className={styles.relatedError} role="status">
          <strong>Some job details are unavailable.</strong> {data.jobsError}
        </div>
      )}

      {data.applications.length === 0 ? (
        <StatePanel title="No applications yet" message="Applications you submit for open jobs will appear here." icon={<FileText size={20} aria-hidden="true" />} />
      ) : filteredApplications.length === 0 ? (
        <StatePanel title={`No ${activeFilter?.toLowerCase() ?? "matching"} applications`} message="Applications with this status will appear here." icon={<BriefcaseBusiness size={20} aria-hidden="true" />} />
      ) : (
        <div className={styles.applicationList}>
          {filteredApplications.map((application) => {
            const location = [application.area, application.city].filter(Boolean).join(", ");
            return (
              <article className={styles.applicationCard} key={application.id}>
                <div className={styles.cardTop}>
                  <span className={styles.category}>{application.category ?? "KaamHub opportunity"}</span>
                  <span className={`${styles.statusBadge} ${statusClass(application.status)}`}>{statusLabel(application.status)}</span>
                </div>
                <h2>{application.jobTitle ?? "Job details unavailable"}</h2>
                <div className={styles.facts}>
                  <span><strong>Proposed price</strong>{formatPrice(application.proposedPrice, application.currency)}</span>
                  <span><strong>Application date</strong>{formatDate(application.createdAt) ?? "Date unavailable"}</span>
                  <span><strong>Location</strong>{location ? <><MapPin size={13} aria-hidden="true" /> {location}</> : "Location unavailable"}</span>
                </div>
                {application.message && <p className={styles.applicationMessage}><strong>Your application message</strong>{application.message}</p>}
                <div className={styles.cardActions}>
                  <Link className={styles.detailsLink} href={`/worker/jobs/${encodeURIComponent(application.jobId)}`}>
                    View Job Details <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <button
                    className={styles.chatButton}
                    type="button"
                    onClick={() => void handleOpenConversation(application.id)}
                    disabled={openingChatId !== null}
                  >
                    {openingChatId === application.id ? (
                      <Loader2 size={14} aria-hidden="true" />
                    ) : (
                      <MessageCircle size={14} aria-hidden="true" />
                    )}
                    {openingChatId === application.id ? "Opening chat…" : "Message Customer"}
                  </button>
                </div>
                {chatError?.applicationId === application.id && (
                  <p className={styles.chatError} role="alert">{chatError.message}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PageHeader({ count }: { count: string }) {
  return (
    <header className={styles.pageHeader}>
      <div><span className={styles.eyebrow}>Your activity</span><h1>My Applications</h1><p>Track the applications you’ve sent for KaamHub jobs.</p></div>
      {count && <span className={styles.resultCount}>{count}</span>}
    </header>
  );
}

function StatePanel({ title, message, icon }: { title: string; message: string; icon?: React.ReactNode }) {
  return <section className={styles.statePanel} role="status">{icon && <span className={styles.stateIcon}>{icon}</span>}<h2>{title}</h2><p>{message}</p></section>;
}

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusClass(status: string) {
  switch (status) {
    case "PENDING": return styles.statusPending;
    case "ACCEPTED": return styles.statusAccepted;
    case "REJECTED": return styles.statusRejected;
    case "COMPLETED": return styles.statusCompleted;
    default: return styles.statusNeutral;
  }
}

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function formatPrice(value: number | null, currency: string | null) {
  if (value === null) return "Price unavailable";
  return `${currency ? `${currency} ` : ""}${value.toLocaleString("en-PK")}`;
}
