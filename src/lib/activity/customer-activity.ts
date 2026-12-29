import {
  applicationStatusTone,
  formatApplicationStatus,
  formatProposedPrice,
  getApplicantName,
  getApplicationProfessional,
  normalizeApplicationStatus,
} from "@/lib/applications/format";
import type { CustomerApplication } from "@/lib/applications/types";
import { formatJobStatus, normalizeJobStatus } from "@/lib/jobs/format";
import type { CustomerJob } from "@/lib/jobs/types";
import {
  formatPaymentAmount,
  formatPaymentStatus,
  normalizePaymentStatus,
  paymentStatusTone,
} from "@/lib/payments/format";
import type { CustomerPayment } from "@/lib/payments/types";

export type CustomerActivityType =
  | "APPLICATION_RECEIVED"
  | "APPLICATION_STATUS"
  | "JOB_STATUS"
  | "PAYMENT_STATUS";

export type CustomerActivityFilter = "ALL" | CustomerActivityType;

export const CUSTOMER_ACTIVITY_FILTERS: Array<{
  label: string;
  value: CustomerActivityFilter;
}> = [
  { label: "All", value: "ALL" },
  { label: "Applications received", value: "APPLICATION_RECEIVED" },
  { label: "Application status", value: "APPLICATION_STATUS" },
  { label: "Job status", value: "JOB_STATUS" },
  { label: "Payment status", value: "PAYMENT_STATUS" },
];

/**
 * "exact" means the timestamp represents the named event (for example,
 * an application's submission time or a payment's admin-verified paid time).
 * "last_updated" means the timestamp only proves when the record last changed,
 * not when the displayed status was set.
 */
export type CustomerActivityTimestampKind = "exact" | "last_updated";

export type CustomerActivityItem = {
  id: string;
  type: CustomerActivityType;
  label: string;
  title: string;
  description: string;
  statusLabel: string;
  statusTone: string;
  timestamp: string | null;
  timestampPrefix: string;
  timestampKind: CustomerActivityTimestampKind;
  href: string;
};

export type CustomerActivityInput = {
  jobs?: CustomerJob[] | null;
  applications?: CustomerApplication[] | null;
  payments?: CustomerPayment[] | null;
};

const MESSAGE_EXCERPT_LIMIT = 140;

function validTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? value : null;
}

function timestampValue(value: string | null): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
}

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

function normalizeLabel(value: string | null | undefined, fallback: string) {
  const trimmed = value?.trim();
  return trimmed || fallback;
}

function applicationStatusLabel(status: string | null | undefined) {
  const normalized = normalizeApplicationStatus(status ?? "");
  if (normalized) return formatApplicationStatus(normalized);
  const trimmed = status?.trim();
  return trimmed ? formatApplicationStatus(trimmed) : "Status unavailable";
}

function applicationStatusToneSafe(status: string | null | undefined) {
  return applicationStatusTone(status ?? "");
}

function jobStatusLabel(status: string | null | undefined) {
  const trimmed = status?.trim();
  return trimmed ? formatJobStatus(trimmed) : "Status unavailable";
}

function jobStatusTone(status: string | null | undefined) {
  switch (normalizeJobStatus(status ?? "")) {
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

function paymentStatusLabel(status: string | null | undefined) {
  const normalized = normalizePaymentStatus(status ?? "");
  if (normalized) return formatPaymentStatus(normalized);
  const trimmed = status?.trim();
  return trimmed ? formatPaymentStatus(trimmed) : "Status unavailable";
}

function paymentStatusToneSafe(status: string | null | undefined) {
  return paymentStatusTone(status ?? "");
}

function paymentTimestamp(payment: CustomerPayment): {
  timestamp: string | null;
  timestampPrefix: string;
  timestampKind: CustomerActivityTimestampKind;
} {
  const status = normalizePaymentStatus(payment.payment_status ?? "");

  if (status === "PAID") {
    const paidAt = validTimestamp(payment.paid_at);
    if (paidAt) {
      return {
        timestamp: paidAt,
        timestampPrefix: "Marked paid",
        timestampKind: "exact",
      };
    }
  }

  if (status === "PENDING") {
    const createdAt = validTimestamp(payment.created_at);
    if (createdAt) {
      return {
        timestamp: createdAt,
        timestampPrefix: "Recorded",
        timestampKind: "exact",
      };
    }
  }

  return {
    timestamp: validTimestamp(payment.updated_at),
    timestampPrefix: "Last updated",
    timestampKind: "last_updated",
  };
}

export function buildCustomerActivity(
  input: CustomerActivityInput
): CustomerActivityItem[] {
  const jobs = Array.isArray(input?.jobs) ? input.jobs : [];
  const applications = Array.isArray(input?.applications)
    ? input.applications
    : [];
  const payments = Array.isArray(input?.payments) ? input.payments : [];

  const itemsById = new Map<string, CustomerActivityItem>();

  function addItem(item: CustomerActivityItem) {
    if (!item.id || itemsById.has(item.id)) return;
    itemsById.set(item.id, item);
  }

  for (const job of jobs) {
    if (!job?.id) continue;

    const jobTitle = normalizeLabel(job.title, "Untitled job");
    const statusLabel = jobStatusLabel(job.status);

    addItem({
      id: `job-status:${job.id}`,
      type: "JOB_STATUS",
      label: "Job status",
      title: jobTitle,
      description: `Current job status: ${statusLabel}.`,
      statusLabel,
      statusTone: jobStatusTone(job.status),
      timestamp: validTimestamp(job.updated_at),
      timestampPrefix: "Last updated",
      timestampKind: "last_updated",
      href: `/customer/jobs/${encodeURIComponent(job.id)}`,
    });
  }

  for (const application of applications) {
    if (!application?.id) continue;

    const jobTitle = normalizeLabel(application.job?.title, "Untitled job");
    const professional = getApplicationProfessional(application);
    const applicantName = getApplicantName(professional);
    const statusLabel = applicationStatusLabel(application.status);
    const statusTone = applicationStatusToneSafe(application.status);
    const normalizedStatus = normalizeApplicationStatus(application.status ?? "");
    const createdAt = validTimestamp(application.created_at);

    const message = application.message?.trim();
    const priceText = formatProposedPrice(
      application.proposed_price,
      application.job?.currency ?? null
    );
    const descriptionParts = [`Proposed price: ${priceText}.`];
    if (message) {
      descriptionParts.push(`Message: “${truncate(message, MESSAGE_EXCERPT_LIMIT)}”`);
    }

    addItem({
      id: `application-received:${application.id}`,
      type: "APPLICATION_RECEIVED",
      label: "Application received",
      title: `${applicantName} applied for ${jobTitle}`,
      description: descriptionParts.join(" "),
      statusLabel,
      statusTone,
      timestamp: createdAt,
      timestampPrefix: "Applied",
      timestampKind: "exact",
      href: "/customer/applications",
    });

    // A pending application is already represented by its received entry.
    // Only add a separate current-status entry when the status is no longer pending.
    if (normalizedStatus === "PENDING") continue;

    addItem({
      id: `application-status:${application.id}`,
      type: "APPLICATION_STATUS",
      label: "Application status",
      title: `${applicantName}'s application for ${jobTitle}`,
      description: `Current application status: ${statusLabel}.`,
      statusLabel,
      statusTone,
      timestamp: validTimestamp(application.updated_at),
      timestampPrefix: "Last updated",
      timestampKind: "last_updated",
      href: "/customer/applications",
    });
  }

  for (const payment of payments) {
    if (!payment?.id) continue;

    const jobTitle = normalizeLabel(payment.job?.title, "a linked job");
    const statusLabel = paymentStatusLabel(payment.payment_status);
    const statusTone = paymentStatusToneSafe(payment.payment_status);
    const amountText = formatPaymentAmount(payment.amount, payment.currency);
    const timestamp = paymentTimestamp(payment);

    addItem({
      id: `payment-status:${payment.id}`,
      type: "PAYMENT_STATUS",
      label: "Payment status",
      title: `Payment for ${jobTitle}`,
      description: `Amount: ${amountText}. Current payment status: ${statusLabel}.`,
      statusLabel,
      statusTone,
      timestamp: timestamp.timestamp,
      timestampPrefix: timestamp.timestampPrefix,
      timestampKind: timestamp.timestampKind,
      href: "/customer/payments",
    });
  }

  return Array.from(itemsById.values()).sort((first, second) => {
    const firstTime = timestampValue(first.timestamp);
    const secondTime = timestampValue(second.timestamp);

    if (firstTime !== secondTime) {
      if (firstTime === Number.NEGATIVE_INFINITY) return 1;
      if (secondTime === Number.NEGATIVE_INFINITY) return -1;
      return secondTime - firstTime;
    }

    return first.id.localeCompare(second.id);
  });
}
