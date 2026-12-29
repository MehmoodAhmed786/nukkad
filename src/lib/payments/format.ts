import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type CustomerPayment,
  type PaymentMethod,
  type PaymentStatus,
  type PaymentStatusFilter,
} from "@/lib/payments/types";

export const PAYMENT_STATUS_FILTERS: Array<{
  label: string;
  value: PaymentStatusFilter;
}> = [
  { label: "All", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Paid", value: "PAID" },
  { label: "Failed", value: "FAILED" },
  { label: "Cancelled", value: "CANCELLED" },
  { label: "Refunded", value: "REFUNDED" },
];

export const MANUAL_PAYMENT_METHODS: PaymentMethod[] = [
  "MANUAL",
  "CASH",
  "UPI",
  "BANK_TRANSFER",
  "OTHER",
];

export function normalizePaymentStatus(
  status: string
): PaymentStatus | null {
  const value = status.trim().toUpperCase();
  return (PAYMENT_STATUSES as readonly string[]).includes(value)
    ? (value as PaymentStatus)
    : null;
}

export function normalizePaymentMethod(
  method: string
): PaymentMethod | null {
  const value = method.trim().toUpperCase();
  return (PAYMENT_METHODS as readonly string[]).includes(value)
    ? (value as PaymentMethod)
    : null;
}

export function formatPaymentStatus(status: string) {
  const normalized = normalizePaymentStatus(status);
  if (normalized) {
    return normalized.charAt(0) + normalized.slice(1).toLowerCase();
  }

  return (
    status
      .trim()
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ") || "Unknown"
  );
}

export function paymentStatusTone(status: string) {
  switch (normalizePaymentStatus(status)) {
    case "PENDING":
      return "pending";
    case "PAID":
      return "paid";
    case "FAILED":
      return "failed";
    case "CANCELLED":
      return "cancelled";
    case "REFUNDED":
      return "refunded";
    default:
      return "neutral";
  }
}

export function formatPaymentMethod(method: string) {
  switch (normalizePaymentMethod(method)) {
    case "MANUAL":
      return "Manual / Offline";
    case "CASH":
      return "Cash";
    case "UPI":
      return "UPI";
    case "BANK_TRANSFER":
      return "Bank transfer";
    case "OTHER":
      return "Other";
    default:
      return (
        method
          .trim()
          .toLowerCase()
          .split("_")
          .filter(Boolean)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(" ") || "Unknown"
      );
  }
}

export function formatPaymentAmount(
  amount: number | string | null | undefined,
  currency: string | null | undefined
) {
  const value =
    typeof amount === "number"
      ? amount
      : typeof amount === "string" && amount.trim() !== ""
        ? Number(amount)
        : Number.NaN;

  if (!Number.isFinite(value)) {
    return "Amount unavailable";
  }

  const code = currency?.trim();
  return `${code ? `${code} ` : ""}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPaymentDate(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatPaymentDateTime(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function formatPaymentReference(value: string | null | undefined) {
  const reference = value?.trim();
  return reference || "Not provided";
}

export function sumPaymentsByCurrency(
  payments: CustomerPayment[],
  status: PaymentStatus
) {
  const totals = new Map<string, number>();

  for (const payment of payments) {
    if (normalizePaymentStatus(payment.payment_status) !== status) continue;
    if (!Number.isFinite(payment.amount)) continue;

    const currency = payment.currency?.trim().toUpperCase() || "Currency";
    totals.set(currency, (totals.get(currency) ?? 0) + payment.amount);
  }

  return Array.from(totals.entries()).map(([currency, amount]) => ({
    currency,
    amount,
  }));
}

export function formatCurrencyTotals(
  totals: Array<{ currency: string; amount: number }>,
  fallback = "No verified payments yet"
) {
  if (totals.length === 0) return fallback;
  return totals
    .map(({ currency, amount }) => formatPaymentAmount(amount, currency))
    .join(" · ");
}
