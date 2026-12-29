import Link from "next/link";
import { AlertCircle, ArrowRight, Ban, CalendarDays, Check } from "lucide-react";
import { formatJobDate } from "@/lib/jobs/format";
import { getJobTracking, type JobTrackingStage } from "@/lib/jobs/tracking";

type JobProgressTrackerProps = {
  status: string;
  variant?: "full" | "compact";
  createdAt?: string | null;
  updatedAt?: string | null;
  className?: string;
};

function stageStateLabel(stage: JobTrackingStage) {
  switch (stage.state) {
    case "completed":
      return "Completed";
    case "current":
      return "Current stage";
    default:
      return "Upcoming";
  }
}

function TrackerDate({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;

  return (
    <div>
      <dt>
        <CalendarDays size={12} aria-hidden="true" /> {label}
      </dt>
      <dd>
        <time dateTime={value}>{formatJobDate(value)}</time>
      </dd>
    </div>
  );
}

export default function JobProgressTracker({
  status,
  variant = "full",
  createdAt,
  updatedAt,
  className,
}: JobProgressTrackerProps) {
  const tracking = getJobTracking(status);
  const classes = [
    "job-tracker",
    `job-tracker-${variant}`,
    `job-tracker-status-${tracking.statusTone}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (variant === "compact") {
    const progressLabel = tracking.isLinear
      ? `Job progress: ${tracking.statusLabel}, stage ${tracking.currentStageNumber} of ${tracking.totalStages}`
      : `Job progress: ${tracking.statusLabel}`;

    return (
      <div className={classes}>
        <div className="job-tracker-compact-top">
          <span className="job-tracker-compact-label">Job progress</span>
          <span className="job-tracker-compact-stage">
            {tracking.isLinear
              ? `Stage ${tracking.currentStageNumber} of ${tracking.totalStages} · ${tracking.statusLabel}`
              : tracking.statusLabel}
          </span>
        </div>

        {tracking.isLinear ? (
          <ol className="job-tracker-compact-rail" aria-label={progressLabel}>
            {tracking.stages.map((stage, index) => (
              <li
                key={stage.id}
                className={`job-tracker-compact-step job-tracker-compact-step-${stage.state}`}
                aria-current={stage.state === "current" ? "step" : undefined}
              >
                <span className="job-tracker-compact-dot" aria-hidden="true">
                  {stage.state === "completed" ||
                  (tracking.status === "COMPLETED" && stage.state === "current") ? (
                    <Check size={9} strokeWidth={3} />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="job-tracker-compact-step-label">{stage.label}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="job-tracker-compact-exception" role="status">
            {tracking.isCancelled ? (
              <Ban size={13} aria-hidden="true" />
            ) : (
              <AlertCircle size={13} aria-hidden="true" />
            )}
            <span>{tracking.description}</span>
          </p>
        )}

        <p className="job-tracker-compact-next">
          <strong>Next:</strong> {tracking.nextStep}
        </p>

        {updatedAt && (
          <p className="job-tracker-compact-updated">
            <CalendarDays size={11} aria-hidden="true" /> Last updated{" "}
            <time dateTime={updatedAt}>{formatJobDate(updatedAt)}</time>
          </p>
        )}
      </div>
    );
  }

  const progressLabel = tracking.isLinear
    ? `Job progress: ${tracking.statusLabel}, stage ${tracking.currentStageNumber} of ${tracking.totalStages}`
    : `Job progress: ${tracking.statusLabel}`;

  return (
    <section className={classes} aria-labelledby="job-progress-title">
      <div className="job-tracker-header">
        <div>
          <span className="customer-eyebrow">
            <span /> JOB PROGRESS
          </span>
          <h2 id="job-progress-title">Tracking this job</h2>
        </div>
        <span className={`jobs-status jobs-status-${tracking.statusTone}`}>
          {tracking.statusLabel}
        </span>
      </div>

      {tracking.isLinear ? (
        <ol className="job-tracker-steps" aria-label={progressLabel}>
          {tracking.stages.map((stage, index) => (
            <li
              key={stage.id}
              className={`job-tracker-step job-tracker-step-${stage.state}`}
              aria-current={stage.state === "current" ? "step" : undefined}
            >
              <div className="job-tracker-step-marker" aria-hidden="true">
                {stage.state === "completed" ||
                (tracking.status === "COMPLETED" && stage.state === "current") ? (
                  <Check size={14} strokeWidth={2.5} />
                ) : (
                  <span>{index + 1}</span>
                )}
              </div>
              <div className="job-tracker-step-copy">
                <span className="job-tracker-step-state">
                  {stageStateLabel(stage)}
                </span>
                <h3>{stage.label}</h3>
                <p>{stage.description}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : tracking.isCancelled ? (
        <div className="job-tracker-exception job-tracker-cancelled" role="status">
          <span className="job-tracker-exception-icon" aria-hidden="true">
            <Ban size={19} />
          </span>
          <div>
            <strong>This job was cancelled</strong>
            <p>{tracking.description}</p>
          </div>
        </div>
      ) : (
        <div className="job-tracker-exception" role="status">
          <span className="job-tracker-exception-icon" aria-hidden="true">
            <AlertCircle size={19} />
          </span>
          <div>
            <strong>Progress guidance is unavailable for this status</strong>
            <p>{tracking.description}</p>
          </div>
        </div>
      )}

      <div className="job-tracker-guidance">
        <div className="job-tracker-guidance-card">
          <span className="job-tracker-kicker">
            {tracking.isCancelled ? "Job outcome" : "Current stage"}
          </span>
          <h3>{tracking.statusLabel}</h3>
          <p>{tracking.description}</p>
        </div>
        <div className="job-tracker-next-card">
          <span className="job-tracker-kicker">What happens next</span>
          <p>{tracking.nextStep}</p>
          {tracking.action && (
            <Link className="job-tracker-action" href={tracking.action.href}>
              {tracking.action.label} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {(createdAt || updatedAt) && (
        <dl className="job-tracker-dates">
          <TrackerDate label="Posted" value={createdAt} />
          <TrackerDate label="Last updated" value={updatedAt} />
        </dl>
      )}
    </section>
  );
}
