export const JOB_PROGRESS_STAGES = [
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

export type JobProgressStageId = (typeof JOB_PROGRESS_STAGES)[number];
export type JobKnownStatus = JobProgressStageId | "CANCELLED";
export type JobTrackingStatus = JobKnownStatus | "UNKNOWN";
export type JobStageState = "completed" | "current" | "upcoming" | "cancelled";
export type JobStatusTone =
  | "open"
  | "assigned"
  | "in-progress"
  | "completed"
  | "cancelled"
  | "neutral";

export type JobTrackingAction = {
  label: string;
  href: string;
};

export type JobTrackingStage = {
  id: JobProgressStageId;
  label: string;
  description: string;
  state: JobStageState;
};

export type JobTracking = {
  rawStatus: string;
  status: JobTrackingStatus;
  isKnown: boolean;
  isCancelled: boolean;
  isLinear: boolean;
  statusLabel: string;
  statusTone: JobStatusTone;
  stages: JobTrackingStage[];
  currentStage: JobTrackingStage | null;
  currentStageIndex: number;
  currentStageNumber: number | null;
  totalStages: number;
  description: string;
  nextStep: string;
  action: JobTrackingAction | null;
};

type StageDefinition = {
  label: string;
  description: string;
  nextStep: string;
  action?: JobTrackingAction;
};

const STAGE_DEFINITIONS: Record<JobProgressStageId, StageDefinition> = {
  OPEN: {
    label: "Open",
    description:
      "Your job is posted and open for applications. Professionals can find it and send you a proposal.",
    nextStep:
      "Review the applications you receive and choose the professional who best fits your job.",
    action: {
      label: "Review applications",
      href: "/customer/applications",
    },
  },
  ASSIGNED: {
    label: "Assigned",
    description:
      "A professional has been selected for this job. The details are set and the work is ready to begin.",
    nextStep:
      "Coordinate with your professional and watch for the status to move to In Progress.",
  },
  IN_PROGRESS: {
    label: "In Progress",
    description:
      "Your professional is working on the job. Keep communication clear while the work is underway.",
    nextStep:
      "When the work is finished, the job will move to Completed.",
  },
  COMPLETED: {
    label: "Completed",
    description:
      "The job has been finished and is now complete.",
    nextStep:
      "No further action is needed for this job. You can review your other jobs or post a new one when you are ready.",
  },
};

const CANCELLED_DEFINITION = {
  label: "Cancelled",
  description: "This job was cancelled and is no longer active.",
  nextStep:
    "No further action is needed for this job. You can post a new job if you still need help.",
} as const;

export function normalizeJobTrackingStatus(status: string): JobTrackingStatus {
  if (typeof status !== "string") return "UNKNOWN";

  const value = status.trim().toUpperCase();
  if (
    value === "OPEN" ||
    value === "ASSIGNED" ||
    value === "IN_PROGRESS" ||
    value === "COMPLETED" ||
    value === "CANCELLED"
  ) {
    return value;
  }

  return "UNKNOWN";
}

export function formatTrackingStatusLabel(status: string) {
  if (typeof status !== "string") return "Unknown";

  return (
    status
      .trim()
      .toLowerCase()
      .split(/[\s_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ") || "Unknown"
  );
}

export function getJobStatusTone(status: string): JobStatusTone {
  switch (normalizeJobTrackingStatus(status)) {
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

export function getJobTracking(status: string): JobTracking {
  const rawStatus = typeof status === "string" ? status : "";
  const normalized = normalizeJobTrackingStatus(rawStatus);
  const totalStages = JOB_PROGRESS_STAGES.length;

  if (normalized === "CANCELLED") {
    return {
      rawStatus,
      status: normalized,
      isKnown: true,
      isCancelled: true,
      isLinear: false,
      statusLabel: CANCELLED_DEFINITION.label,
      statusTone: "cancelled",
      stages: JOB_PROGRESS_STAGES.map((id) => ({
        id,
        label: STAGE_DEFINITIONS[id].label,
        description: STAGE_DEFINITIONS[id].description,
        state: "cancelled",
      })),
      currentStage: null,
      currentStageIndex: -1,
      currentStageNumber: null,
      totalStages,
      description: CANCELLED_DEFINITION.description,
      nextStep: CANCELLED_DEFINITION.nextStep,
      action: null,
    };
  }

  if (normalized === "UNKNOWN") {
    return {
      rawStatus,
      status: normalized,
      isKnown: false,
      isCancelled: false,
      isLinear: false,
      statusLabel: formatTrackingStatusLabel(rawStatus),
      statusTone: "neutral",
      stages: JOB_PROGRESS_STAGES.map((id) => ({
        id,
        label: STAGE_DEFINITIONS[id].label,
        description: STAGE_DEFINITIONS[id].description,
        state: "upcoming",
      })),
      currentStage: null,
      currentStageIndex: -1,
      currentStageNumber: null,
      totalStages,
      description:
        "We do not have progress guidance for this job status yet. The current status is shown above.",
      nextStep:
        "Refresh the page or return to My Jobs to check for the latest update.",
      action: null,
    };
  }

  const currentStageIndex = JOB_PROGRESS_STAGES.indexOf(normalized);
  const stages: JobTrackingStage[] = JOB_PROGRESS_STAGES.map((id, index) => ({
    id,
    label: STAGE_DEFINITIONS[id].label,
    description: STAGE_DEFINITIONS[id].description,
    state:
      index < currentStageIndex
        ? "completed"
        : index === currentStageIndex
          ? "current"
          : "upcoming",
  }));
  const definition = STAGE_DEFINITIONS[normalized];
  const currentStage = stages[currentStageIndex] ?? null;

  return {
    rawStatus,
    status: normalized,
    isKnown: true,
    isCancelled: false,
    isLinear: true,
    statusLabel: definition.label,
    statusTone: getJobStatusTone(normalized),
    stages,
    currentStage,
    currentStageIndex,
    currentStageNumber: currentStageIndex + 1,
    totalStages,
    description: definition.description,
    nextStep: definition.nextStep,
    action: definition.action ?? null,
  };
}
