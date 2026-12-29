"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { getMyPaymentById, initiatePayment } from "@/lib/actions/payments";
import {
  MANUAL_PAYMENT_METHODS,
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
  CustomerPayment,
  PayableApplication,
  PaymentStatusFilter,
} from "@/lib/payments/types";

type PaymentsBoardProps = {
  payments: CustomerPayment[];
  loadError: string | null;
  payableApplications: PayableApplication[];
};

function getJobHref(jobId: string) {
  return `/customer/jobs/${encodeURIComponent(jobId)}`;
}

function normalizeJobStatusLabel(status: string) {
  return status
    .trim()
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ") || "Status unavailable";
}

export default function PaymentsBoard({
  payments,
  loadError,
  payableApplications,
}: PaymentsBoardProps) {
  const router = useRouter();
  const manualSubmitLock = useRef(false);
  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>("ALL");
  const [query, setQuery] = useState("");
  const [isRefreshing, startTransition] = useTransition();

  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [detailPayment, setDetailPayment] = useState<CustomerPayment | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  const [applicationId, setApplicationId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("MANUAL");
  const [transactionReference, setTransactionReference] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [manualError, setManualError] = useState("");
  const [manualMessage, setManualMessage] = useState("");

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
        payment.transaction_reference ?? "",
        payment.provider_reference ?? "",
        payment.currency ?? "",
        formatPaymentMethod(payment.payment_method),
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

  const selectedPayableApplication =
    payableApplications.find(
      (application) => application.applicationId === applicationId
    ) ?? null;

  function handleRetry() {
    startTransition(() => router.refresh());
  }

  function clearFilters() {
    setStatusFilter("ALL");
    setQuery("");
  }

  async function handleViewDetails(paymentId: string) {
    setDetailsId(paymentId);
    setDetailPayment(null);
    setDetailsError("");
    setDetailsLoading(true);

    try {
      const result = await getMyPaymentById(paymentId);
      if (!result.success) {
        setDetailsError(result.error);
        return;
      }
      setDetailPayment(result.payment);
    } catch {
      setDetailsError("Could not load payment details. Please try again.");
    } finally {
      setDetailsLoading(false);
    }
  }

  function closeDetails() {
    if (detailsLoading) return;
    setDetailsId(null);
    setDetailPayment(null);
    setDetailsError("");
  }

  async function handleInitiatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (manualSubmitLock.current) return;

    setManualError("");
    setManualMessage("");

    if (!applicationId) {
      setManualError("Select an accepted application first.");
      return;
    }

    if (transactionReference.trim().length > 120) {
      setManualError("Transaction reference must be 120 characters or fewer.");
      return;
    }

    manualSubmitLock.current = true;
    setSubmittingPayment(true);

    try {
      const result = await initiatePayment({
        applicationId,
        paymentMethod,
        transactionReference: transactionReference.trim() || null,
      });

      if (!result.success) {
        setManualError(result.error);
        return;
      }

      setManualMessage(result.message);
      setApplicationId("");
      setPaymentMethod("MANUAL");
      setTransactionReference("");
      router.refresh();
    } catch {
      setManualError("Could not record this payment. Please try again.");
    } finally {
      manualSubmitLock.current = false;
      setSubmittingPayment(false);
    }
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
          <h3>We couldn&apos;t load your payments.</h3>
          <p>
            Something went wrong while fetching your payment records. Check
            your connection and try again.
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
      <div className="payments-summary-grid" aria-label="Payment summary">
        <article className="payments-summary-card">
          <span className="payments-summary-icon">
            <Wallet size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Total payments</span>
          <strong>{payments.length}</strong>
          <small>
            {payments.length === 1
              ? "Recorded payment record"
              : "Recorded payment records"}
          </small>
        </article>
        <article className="payments-summary-card payments-summary-paid">
          <span className="payments-summary-icon">
            <CheckCircle2 size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Paid amount</span>
          <strong className="payments-summary-amount">
            {formatCurrencyTotals(paidTotals)}
          </strong>
          <small>Verified PAID records only</small>
        </article>
        <article className="payments-summary-card payments-summary-pending">
          <span className="payments-summary-icon">
            <Clock3 size={17} aria-hidden="true" />
          </span>
          <span className="payments-summary-label">Pending payments</span>
          <strong className="payments-summary-amount">
            {counts.PENDING} {counts.PENDING === 1 ? "record" : "records"}
          </strong>
          <small>
            {pendingTotals.length > 0
              ? formatCurrencyTotals(pendingTotals)
              : "Awaiting admin verification"}
          </small>
        </article>
      </div>

      {payableApplications.length > 0 && (
        <details className="payment-manual-card">
          <summary>
            <span className="payment-manual-icon">
              <Wallet size={17} aria-hidden="true" />
            </span>
            <span className="payment-manual-copy">
              <strong>Record an offline payment</strong>
              <small>
                Online payment processing is not connected. This creates a
                PENDING record that an admin must verify before it becomes PAID.
              </small>
            </span>
          </summary>
          <form
            className="payment-manual-form"
            onSubmit={handleInitiatePayment}
            noValidate
          >
            <div className="payment-manual-grid">
              <label className="profile-field payment-manual-field-wide" htmlFor="payment-application">
                <span>
                  Accepted application <b>*</b>
                </span>
                <select
                  id="payment-application"
                  value={applicationId}
                  onChange={(event) => {
                    setApplicationId(event.target.value);
                    if (manualError) setManualError("");
                  }}
                  disabled={submittingPayment}
                >
                  <option value="">Select an accepted application</option>
                  {payableApplications.map((application) => (
                    <option key={application.applicationId} value={application.applicationId}>
                      {application.jobTitle} —{" "}
                      {formatPaymentAmount(application.proposedPrice, application.currency)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="profile-field" htmlFor="payment-method">
                <span>Payment method</span>
                <select
                  id="payment-method"
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  disabled={submittingPayment}
                >
                  {MANUAL_PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {formatPaymentMethod(method)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="profile-field" htmlFor="payment-reference">
                <span>
                  Transaction reference <small>Optional</small>
                </span>
                <input
                  id="payment-reference"
                  type="text"
                  value={transactionReference}
                  onChange={(event) => setTransactionReference(event.target.value)}
                  placeholder="Receipt no., UPI ref, or transfer note"
                  maxLength={120}
                  disabled={submittingPayment}
                />
              </label>
            </div>

            {selectedPayableApplication && (
              <p className="payment-manual-amount">
                <CheckCircle2 size={14} aria-hidden="true" />
                Amount from accepted application:{" "}
                <strong>
                  {formatPaymentAmount(
                    selectedPayableApplication.proposedPrice,
                    selectedPayableApplication.currency
                  )}
                </strong>{" "}
                for {selectedPayableApplication.jobTitle}
              </p>
            )}

            {manualMessage && (
              <p className="profile-success-alert payment-manual-message" role="status" aria-live="polite">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{manualMessage}</span>
              </p>
            )}

            {manualError && (
              <p className="profile-error-alert payment-manual-message" role="alert" aria-live="assertive">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{manualError}</span>
              </p>
            )}

            <div className="payment-manual-actions">
              <button
                className="customer-button customer-button-primary"
                type="submit"
                disabled={submittingPayment || !applicationId}
              >
                {submittingPayment ? (
                  <>
                    <LoaderCircle className="profile-spinner" size={15} aria-hidden="true" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Wallet size={15} aria-hidden="true" /> Record pending payment
                  </>
                )}
              </button>
            </div>
          </form>
        </details>
      )}

      {payments.length === 0 ? (
        <div className="customer-empty jobs-empty-state payments-empty-state">
          <span className="customer-empty-icon">
            <Wallet size={22} />
          </span>
          <div>
            <h3>No payments recorded yet.</h3>
            <p>
              When you record an offline payment for an accepted application,
              it will appear here and stay pending until an admin verifies it.
              Online payment processing is not connected yet.
            </p>
            <div className="jobs-empty-actions">
              <Link className="customer-button customer-button-primary" href="/customer/jobs">
                View My Jobs <ArrowRight size={15} />
              </Link>
              <Link className="customer-button customer-button-secondary" href="/customer/applications">
                Review applications
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="jobs-toolbar payments-toolbar">
            <div className="jobs-search-wrap">
              <label className="services-search jobs-search">
                <Search size={18} aria-hidden="true" />
                <span className="sr-only">Search payments</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by job title or transaction reference"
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
            <div className="jobs-filters" role="group" aria-label="Filter payments by status">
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
            {payments.length === 1 ? "payment" : "payments"}
          </p>

          {filteredPayments.length === 0 ? (
            <div className="customer-empty jobs-empty-state">
              <span className="customer-empty-icon">
                <Search size={21} />
              </span>
              <div>
                <h3>No payments match your filters.</h3>
                <p>
                  Try a different job title, transaction reference, or payment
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
            <div className="payments-grid">
              {filteredPayments.map((payment) => {
                const jobHref = getJobHref(payment.job_id);
                const tone = paymentStatusTone(payment.payment_status);
                const jobTitle = payment.job?.title || "Linked job unavailable";

                return (
                  <article className="payment-card" key={payment.id}>
                    <div className="payment-card-top">
                      <div>
                        <span className="payment-card-kicker">PAYMENT RECORD</span>
                        <h3>
                          <Link href={jobHref}>{jobTitle}</Link>
                        </h3>
                      </div>
                      <span className={`payment-status payment-status-${tone}`}>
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

                    <dl className="payment-card-meta">
                      <div>
                        <dt>Method</dt>
                        <dd>{formatPaymentMethod(payment.payment_method)}</dd>
                      </div>
                      <div>
                        <dt>Reference</dt>
                        <dd>
                          {formatPaymentReference(payment.transaction_reference)}
                        </dd>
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
                    </dl>

                    <div className="payment-card-footer">
                      <span className="payment-date">
                        <CalendarDays size={13} aria-hidden="true" /> Job status:{" "}
                        {payment.job
                          ? normalizeJobStatusLabel(payment.job.status)
                          : "Unavailable"}
                      </span>
                      <div className="payment-card-actions">
                        <button
                          className="payment-details-button"
                          type="button"
                          onClick={() => handleViewDetails(payment.id)}
                        >
                          View details
                        </button>
                        <Link className="jobs-card-link" href={jobHref}>
                          View job <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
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

      {detailsId && (
        <div
          className="payment-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetails();
          }}
        >
          <div
            className="payment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-details-title"
          >
            <div className="payment-modal-header">
              <div>
                <span className="customer-eyebrow">
                  <span /> PAYMENT DETAILS
                </span>
                <h2 id="payment-details-title">Payment record</h2>
              </div>
              <button
                className="payment-modal-close"
                type="button"
                onClick={closeDetails}
                disabled={detailsLoading}
                aria-label="Close payment details"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            {detailsLoading ? (
              <div className="payment-modal-state" role="status">
                <LoaderCircle className="profile-spinner" size={20} aria-hidden="true" />
                Loading payment details…
              </div>
            ) : detailsError ? (
              <div className="payment-modal-state payment-modal-error" role="alert">
                <AlertCircle size={20} aria-hidden="true" />
                <p>{detailsError}</p>
                <button
                  className="customer-button customer-button-secondary"
                  type="button"
                  onClick={() => handleViewDetails(detailsId)}
                >
                  <RefreshCw size={14} /> Try again
                </button>
              </div>
            ) : detailPayment ? (
              <>
                <div className="payment-modal-highlight">
                  <div>
                    <span>Amount</span>
                    <strong>
                      {formatPaymentAmount(
                        detailPayment.amount,
                        detailPayment.currency
                      )}
                    </strong>
                  </div>
                  <span
                    className={`payment-status payment-status-${paymentStatusTone(
                      detailPayment.payment_status
                    )}`}
                  >
                    {formatPaymentStatus(detailPayment.payment_status)}
                  </span>
                </div>

                <dl className="payment-modal-list">
                  <div>
                    <dt>Linked job</dt>
                    <dd>
                      {detailPayment.job ? (
                        <Link href={getJobHref(detailPayment.job_id)}>
                          {detailPayment.job.title}
                        </Link>
                      ) : (
                        "Job unavailable"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Job status</dt>
                    <dd>
                      {detailPayment.job
                        ? normalizeJobStatusLabel(detailPayment.job.status)
                        : "Unavailable"}
                    </dd>
                  </div>
                  <div>
                    <dt>Payment method</dt>
                    <dd>{formatPaymentMethod(detailPayment.payment_method)}</dd>
                  </div>
                  <div>
                    <dt>Transaction reference</dt>
                    <dd>
                      {formatPaymentReference(
                        detailPayment.transaction_reference
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Provider reference</dt>
                    <dd>
                      {formatPaymentReference(detailPayment.provider_reference)}
                    </dd>
                  </div>
                  <div>
                    <dt>Payment ID</dt>
                    <dd className="payment-reference-code">{detailPayment.id}</dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{formatPaymentDateTime(detailPayment.created_at)}</dd>
                  </div>
                  <div>
                    <dt>Last updated</dt>
                    <dd>{formatPaymentDateTime(detailPayment.updated_at)}</dd>
                  </div>
                  <div>
                    <dt>Marked paid</dt>
                    <dd>
                      {detailPayment.paid_at
                        ? formatPaymentDateTime(detailPayment.paid_at)
                        : "Not marked paid"}
                    </dd>
                  </div>
                </dl>

                <p className="payment-date-note">
                  &ldquo;Marked paid&rdquo; records when an admin verified this
                  payment, not necessarily when the offline payment was made.
                </p>

                <div className="payment-modal-actions">
                  <Link
                    className="customer-button customer-button-primary"
                    href={getJobHref(detailPayment.job_id)}
                  >
                    View linked job <ArrowRight size={15} />
                  </Link>
                  <button
                    className="customer-button customer-button-secondary"
                    type="button"
                    onClick={closeDetails}
                  >
                    Close
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
