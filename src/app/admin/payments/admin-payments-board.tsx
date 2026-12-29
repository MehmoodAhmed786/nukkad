"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { updatePaymentStatusAsAdmin } from "@/lib/actions/payments";
import {
  PAYMENT_STATUS_FILTERS,
  formatCurrencyTotals,
  formatPaymentAmount,
  formatPaymentDate,
  formatPaymentDateTime,
  formatPaymentMethod,
  formatPaymentReference,
  formatPaymentStatus,
  normalizePaymentStatus,
  paymentStatusTone,
  sumPaymentsByCurrency,
} from "@/lib/payments/format";
import type {
  AdminPayment,
  PaymentStatusFilter,
  PaymentUpdatableStatus,
} from "@/lib/payments/types";

type AdminPaymentsBoardProps = {
  payments: AdminPayment[];
  loadError: string | null;
};

function normalizeJobStatusLabel(status: string) {
  return (
    status
      .trim()
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ") || "Unavailable"
  );
}

function getConfirmationMessage(
  payment: AdminPayment,
  status: PaymentUpdatableStatus
) {
  const amount = formatPaymentAmount(payment.amount, payment.currency);
  if (status === "PAID") {
    return `Mark ${amount} for "${payment.job?.title || "this job"}" as PAID? Only confirm after verifying the offline payment.`;
  }
  if (status === "REFUNDED") {
    return `Mark ${amount} for "${payment.job?.title || "this job"}" as REFUNDED? This is only for a verified paid payment that was refunded.`;
  }
  if (status === "CANCELLED") {
    return `Cancel this pending payment record for ${amount}?`;
  }
  return `Mark this pending payment record for ${amount} as FAILED?`;
}

function AdminPaymentCard({ payment }: { payment: AdminPayment }) {
  const router = useRouter();
  const submitLock = useRef(false);
  const [providerReference, setProviderReference] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [updatingStatus, setUpdatingStatus] =
    useState<PaymentUpdatableStatus | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const status = normalizePaymentStatus(payment.payment_status);
  const jobTitle = payment.job?.title || "Linked job unavailable";
  const isPending = status === "PENDING";
  const isPaid = status === "PAID";
  const canUpdate = isPending || isPaid;
  const referenceLabel = isPaid
    ? "Refund / provider reference"
    : "Provider / verification reference";
  const referencePlaceholder = isPaid
    ? "Refund reference or note (optional)"
    : "Bank UTR, receipt no., or gateway reference (optional)";

  async function handleUpdate(statusToApply: PaymentUpdatableStatus) {
    if (submitLock.current) return;

    setMessage("");
    setError("");

    const cleanReference = providerReference.trim() || null;
    if (cleanReference && cleanReference.length > 160) {
      setError("Provider reference must be 160 characters or fewer.");
      return;
    }

    const cleanNote = eventNote.trim() || null;
    if (cleanNote && cleanNote.length > 500) {
      setError("Audit note must be 500 characters or fewer.");
      return;
    }

    if (!window.confirm(getConfirmationMessage(payment, statusToApply))) {
      return;
    }

    submitLock.current = true;
    setUpdatingStatus(statusToApply);

    try {
      const result = await updatePaymentStatusAsAdmin(
        payment.id,
        statusToApply,
        cleanReference,
        cleanNote
      );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setMessage(result.message);
      setProviderReference("");
      setEventNote("");
      router.refresh();
    } catch {
      setError("Could not update this payment. Please try again.");
    } finally {
      submitLock.current = false;
      setUpdatingStatus(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <article className="payment-card admin-payment-card">
      <div className="payment-card-top">
        <div>
          <span className="payment-card-kicker">ADMIN PAYMENT REVIEW</span>
          <h3>{jobTitle}</h3>
        </div>
        <span
          className={`payment-status payment-status-${paymentStatusTone(
            payment.payment_status
          )}`}
        >
          {formatPaymentStatus(payment.payment_status)}
        </span>
      </div>

      <div className="payment-card-amount">
        <span>Amount</span>
        <strong>
          <Wallet size={15} aria-hidden="true" />
          {formatPaymentAmount(payment.amount, payment.currency)}
        </strong>
      </div>

      <dl className="payment-card-meta admin-payment-meta">
        <div>
          <dt>Customer</dt>
          <dd>{payment.customer_name}</dd>
        </div>
        <div>
          <dt>Professional</dt>
          <dd>{payment.professional_name}</dd>
        </div>
        <div>
          <dt>Payment method</dt>
          <dd>{formatPaymentMethod(payment.payment_method)}</dd>
        </div>
        <div>
          <dt>Job status</dt>
          <dd>
            {payment.job
              ? normalizeJobStatusLabel(payment.job.status)
              : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Transaction reference</dt>
          <dd>{formatPaymentReference(payment.transaction_reference)}</dd>
        </div>
        <div>
          <dt>Provider reference</dt>
          <dd>{formatPaymentReference(payment.provider_reference)}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>
            <time dateTime={payment.created_at}>
              {formatPaymentDate(payment.created_at)}
            </time>
          </dd>
        </div>
        <div>
          <dt>Marked paid</dt>
          <dd>
            {payment.paid_at ? (
              <time dateTime={payment.paid_at}>
                {formatPaymentDate(payment.paid_at)}
              </time>
            ) : (
              "Not marked paid"
            )}
          </dd>
        </div>
        <div>
          <dt>Verified</dt>
          <dd>
            {payment.verified_at
              ? formatPaymentDateTime(payment.verified_at)
              : "Not verified yet"}
          </dd>
        </div>
        <div>
          <dt>Job ID</dt>
          <dd className="payment-reference-code">{payment.job_id}</dd>
        </div>
        <div>
          <dt>Payment ID</dt>
          <dd className="payment-reference-code">{payment.id}</dd>
        </div>
      </dl>

      {message && (
        <p
          className="profile-success-alert admin-payment-message"
          role="status"
          aria-live="polite"
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{message}</span>
        </p>
      )}

      {error && (
        <p
          className="profile-error-alert admin-payment-message"
          role="alert"
          aria-live="assertive"
        >
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {canUpdate ? (
        <form
          className="admin-payment-actions"
          onSubmit={handleSubmit}
          noValidate
        >
          <label className="profile-field" htmlFor={`provider-ref-${payment.id}`}>
            <span>
              {referenceLabel} <small>Optional</small>
            </span>
            <input
              id={`provider-ref-${payment.id}`}
              type="text"
              value={providerReference}
              onChange={(event) => {
                setProviderReference(event.target.value);
                if (error) setError("");
              }}
              placeholder={referencePlaceholder}
              maxLength={160}
              disabled={Boolean(updatingStatus)}
            />
          </label>

          <label className="profile-field" htmlFor={`event-note-${payment.id}`}>
            <span>
              Audit note / reason <small>Optional</small>
            </span>
            <input
              id={`event-note-${payment.id}`}
              type="text"
              value={eventNote}
              onChange={(event) => {
                setEventNote(event.target.value);
                if (error) setError("");
              }}
              placeholder={
                isPaid
                  ? "Refund reason or note for the audit history"
                  : "Verification note or reason for this status"
              }
              maxLength={500}
              disabled={Boolean(updatingStatus)}
            />
          </label>

          <div className="admin-payment-buttons">
            {isPending && (
              <>
                <button
                  className="customer-button customer-button-primary admin-action-button"
                  type="button"
                  onClick={() => handleUpdate("PAID")}
                  disabled={Boolean(updatingStatus)}
                >
                  {updatingStatus === "PAID" ? (
                    <>
                      <LoaderCircle
                        className="profile-spinner"
                        size={14}
                        aria-hidden="true"
                      />
                      Verifying…
                    </>
                  ) : (
                    "Mark as PAID"
                  )}
                </button>
                <button
                  className="customer-button customer-button-secondary admin-action-button"
                  type="button"
                  onClick={() => handleUpdate("FAILED")}
                  disabled={Boolean(updatingStatus)}
                >
                  {updatingStatus === "FAILED" ? (
                    <>
                      <LoaderCircle
                        className="profile-spinner"
                        size={14}
                        aria-hidden="true"
                      />
                      Updating…
                    </>
                  ) : (
                    "Mark as FAILED"
                  )}
                </button>
                <button
                  className="customer-button customer-button-secondary admin-action-button"
                  type="button"
                  onClick={() => handleUpdate("CANCELLED")}
                  disabled={Boolean(updatingStatus)}
                >
                  {updatingStatus === "CANCELLED" ? (
                    <>
                      <LoaderCircle
                        className="profile-spinner"
                        size={14}
                        aria-hidden="true"
                      />
                      Updating…
                    </>
                  ) : (
                    "Mark as CANCELLED"
                  )}
                </button>
              </>
            )}

            {isPaid && (
              <button
                className="customer-button customer-button-secondary admin-action-button"
                type="button"
                onClick={() => handleUpdate("REFUNDED")}
                disabled={Boolean(updatingStatus)}
              >
                {updatingStatus === "REFUNDED" ? (
                  <>
                    <LoaderCircle
                      className="profile-spinner"
                      size={14}
                      aria-hidden="true"
                    />
                    Updating…
                  </>
                ) : (
                  "Mark as REFUNDED"
                )}
              </button>
            )}
          </div>

          <p className="admin-payment-note">
            {isPending
              ? "Verify the offline payment before marking it PAID. PAID records can only be changed to REFUNDED. FAILED and CANCELLED records are final."
              : "A PAID record can only be moved to REFUNDED. This action is final."}
          </p>
        </form>
      ) : (
        <p className="admin-payment-note admin-payment-final-note">
          <ShieldCheck size={14} aria-hidden="true" />
          This payment record is final and cannot be changed.
        </p>
      )}
    </article>
  );
}

export default function AdminPaymentsBoard({
  payments,
  loadError,
}: AdminPaymentsBoardProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>("ALL");
  const [query, setQuery] = useState("");
  const [isRefreshing, startTransition] = useTransition();

  const counts = useMemo(() => {
    const totals: Record<PaymentStatusFilter, number> = {
      ALL: payments.length,
      PENDING: 0,
      PAID: 0,
      FAILED: 0,
      CANCELLED: 0,
      REFUNDED: 0,
    };

    for (const payment of payments) {
      const status = normalizePaymentStatus(payment.payment_status);
      if (status) totals[status] += 1;
    }

    return totals;
  }, [payments]);

  const filteredPayments = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();

    return payments.filter((payment) => {
      const status = normalizePaymentStatus(payment.payment_status);
      const matchesStatus = statusFilter === "ALL" || status === statusFilter;
      if (!matchesStatus) return false;
      if (!term) return true;

      const searchable = [
        payment.job?.title ?? "",
        payment.customer_name ?? "",
        payment.professional_name ?? "",
        payment.transaction_reference ?? "",
        payment.provider_reference ?? "",
        payment.id,
      ]
        .join(" ")
        .toLocaleLowerCase();

      return searchable.includes(term);
    });
  }, [payments, query, statusFilter]);

  const paidTotals = useMemo(
    () => sumPaymentsByCurrency(payments, "PAID"),
    [payments]
  );
  const pendingTotals = useMemo(
    () => sumPaymentsByCurrency(payments, "PENDING"),
    [payments]
  );

  function handleRetry() {
    startTransition(() => router.refresh());
  }

  function clearFilters() {
    setStatusFilter("ALL");
    setQuery("");
  }

  if (loadError) {
    return (
      <div
        className="customer-empty jobs-empty-state jobs-error-state"
        role="alert"
      >
        <span className="customer-empty-icon">
          <AlertCircle size={22} />
        </span>
        <div>
          <h3>We couldn&apos;t load payment records.</h3>
          <p>
            Something went wrong while fetching payment records for review.
            Check the connection and try again.
          </p>
          <div className="jobs-empty-actions">
            <button
              className="customer-button customer-button-primary jobs-retry-button"
              type="button"
              onClick={handleRetry}
              disabled={isRefreshing}
            >
              {isRefreshing ? (
                <>
                  <LoaderCircle className="jobs-spinner" size={15} /> Retrying…
                </>
              ) : (
                <>
                  <RefreshCw size={15} /> Try again
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasActiveFilters = statusFilter !== "ALL" || query.trim() !== "";

  return (
    <>
      <div
        className="payments-summary-grid admin-payments-summary"
        aria-label="Payment review summary"
      >
        <article className="payments-summary-card">
          <span className="payments-summary-icon">
            <Wallet size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Total records</span>
          <strong>{payments.length}</strong>
          <small>All payment attempts</small>
        </article>
        <article className="payments-summary-card payments-summary-pending">
          <span className="payments-summary-icon">
            <Clock3 size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Pending review</span>
          <strong>{counts.PENDING}</strong>
          <small>
            {pendingTotals.length > 0
              ? formatCurrencyTotals(pendingTotals)
              : "Nothing awaiting verification"}
          </small>
        </article>
        <article className="payments-summary-card payments-summary-paid">
          <span className="payments-summary-icon">
            <CheckCircle2 size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Verified paid</span>
          <strong className="payments-summary-amount">
            {formatCurrencyTotals(paidTotals)}
          </strong>
          <small>Confirmed by an admin</small>
        </article>
        <article className="payments-summary-card">
          <span className="payments-summary-icon">
            <ShieldCheck size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Refunded</span>
          <strong>{counts.REFUNDED}</strong>
          <small>Paid records later refunded</small>
        </article>
      </div>

      {payments.length === 0 ? (
        <div className="customer-empty jobs-empty-state admin-payments-empty">
          <span className="customer-empty-icon">
            <Wallet size={22} />
          </span>
          <div>
            <h3>No payment records to review.</h3>
            <p>
              When a customer records an offline payment for an accepted
              application, it will appear here as PENDING for admin review.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="jobs-toolbar payments-toolbar">
            <div className="jobs-search-wrap">
              <label className="services-search jobs-search">
                <Search size={18} aria-hidden="true" />
                <span className="sr-only">Search payment records</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by job, customer, professional, or reference"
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
            <div
              className="jobs-filters"
              role="group"
              aria-label="Filter payment records by status"
            >
              {PAYMENT_STATUS_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  className={
                    statusFilter === filter.value
                      ? "jobs-filter active"
                      : "jobs-filter"
                  }
                  aria-pressed={statusFilter === filter.value}
                  onClick={() => setStatusFilter(filter.value)}
                >
                  {filter.label}
                  <span>{counts[filter.value]}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="jobs-result-summary" role="status" aria-live="polite">
            Showing {filteredPayments.length} of {payments.length}{" "}
            {payments.length === 1 ? "payment record" : "payment records"}
          </p>

          {filteredPayments.length === 0 ? (
            <div className="customer-empty jobs-empty-state">
              <span className="customer-empty-icon">
                <Search size={21} />
              </span>
              <div>
                <h3>No payment records match your filters.</h3>
                <p>
                  Try a different job, customer, professional, reference, or
                  status.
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
            <div className="payments-grid admin-payments-grid">
              {filteredPayments.map((payment) => (
                <AdminPaymentCard key={payment.id} payment={payment} />
              ))}
            </div>
          )}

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
