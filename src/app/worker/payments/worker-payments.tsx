"use client";

import { useMemo, useState } from "react";
import { BriefcaseBusiness, CircleDollarSign, Clock3, CreditCard, ReceiptText, Search } from "lucide-react";
import type { PaymentCurrencyTotal, WorkerPaymentsData, WorkerPaymentSummary } from "./data";
import styles from "./payments.module.css";

const statusOrder = ["PAID", "COMPLETED", "SUCCESS", "SUCCEEDED", "RELEASED", "PENDING", "PROCESSING", "FAILED", "CANCELLED", "REFUNDED"];

export default function WorkerPayments({ data }: { data: WorkerPaymentsData }) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const statusFilters = useMemo(() => {
    if (data.state !== "loaded") return [{ label: "All Payments", status: null as string | null, count: 0 }];
    const counts = new Map<string, number>();
    data.payments.forEach((payment) => {
      counts.set(payment.status, (counts.get(payment.status) ?? 0) + 1);
    });
    const statuses = [...counts.keys()].sort((a, b) => {
      const aIndex = statusOrder.indexOf(a);
      const bIndex = statusOrder.indexOf(b);
      if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });
    return [
      { label: "All Payments", status: null as string | null, count: data.payments.length },
      ...statuses.map((status) => ({
        label: statusLabel(status),
        status,
        count: counts.get(status) ?? 0,
      })),
    ];
  }, [data]);

  const filteredPayments = useMemo(() => {
    if (data.state !== "loaded") return [];
    const query = search.trim().toLowerCase();
    return data.payments.filter((payment) => {
      const matchesStatus = activeFilter === null || payment.status === activeFilter;
      if (!matchesStatus) return false;
      if (!query) return true;
      const haystack = [
        payment.jobTitle,
        payment.status,
        statusLabel(payment.status),
        payment.method,
        payment.transactionReference,
        formatPrice(payment.amount, payment.currency),
        payment.currency,
        formatDate(payment.paymentDate),
        formatDate(payment.createdAt),
        formatDate(payment.updatedAt),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [activeFilter, data, search]);

  if (data.state === "signed-out" || data.state === "forbidden" || data.state === "unavailable") {
    const title = data.state === "signed-out"
      ? "Sign in to view your payments"
      : data.state === "forbidden"
        ? "Worker access required"
        : "Your payments couldn’t be checked";
    const message = data.state === "signed-out"
      ? "Sign in with your Worker account to view your payment history."
      : data.state === "forbidden"
        ? "This page is available to Worker accounts."
        : data.message;
    return <div className={styles.page}><PageHeader count="" /><StatePanel title={title} message={message} /></div>;
  }

  if (data.state === "error") {
    return <div className={styles.page}><PageHeader count="" /><StatePanel title="Payments couldn’t be loaded" message={data.message} /></div>;
  }

  return (
    <div className={styles.page}>
      <PageHeader count={`${data.payments.length} ${data.payments.length === 1 ? "payment" : "payments"}`} />

      <PaymentSummary summary={data.summary} />

      <section className={styles.toolbar} aria-label="Search and filter payments">
        <label className={styles.searchBox}>
          <Search size={15} aria-hidden="true" />
          <span className={styles.searchLabel}>Search payments</span>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search job, reference, method, status or amount"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <nav className={styles.filters} aria-label="Filter payments by status">
          {statusFilters.map((filter) => {
            const selected = activeFilter === filter.status;
            return (
              <button
                className={selected ? `${styles.filterButton} ${styles.filterActive}` : styles.filterButton}
                type="button"
                key={filter.label}
                aria-pressed={selected}
                onClick={() => setActiveFilter(filter.status)}
              >
                {filter.label}<span>{filter.count}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {data.jobsError && (
        <div className={styles.relatedError} role="status">
          <strong>Some job details are unavailable.</strong> {data.jobsError}
        </div>
      )}

      {data.payments.length === 0 ? (
        <StatePanel title="No payments yet" message="Payments for your KaamHub jobs will appear here." icon={<CreditCard size={20} aria-hidden="true" />} />
      ) : filteredPayments.length === 0 ? (
        <StatePanel title="No matching payments" message="Try a different search term or payment status filter." icon={<BriefcaseBusiness size={20} aria-hidden="true" />} />
      ) : (
        <div className={styles.paymentList}>
          {filteredPayments.map((payment) => (
            <article className={styles.paymentCard} key={payment.id}>
              <div className={styles.cardTop}>
                <span className={styles.referencePill}>
                  {payment.transactionReference ? `Ref: ${payment.transactionReference}` : "Reference unavailable"}
                </span>
                <span className={`${styles.statusBadge} ${statusClass(payment.status)}`}>{statusLabel(payment.status)}</span>
              </div>
              <h2>{payment.jobTitle ?? "Job details unavailable"}</h2>
              <div className={styles.facts}>
                <span>
                  <strong>Amount</strong>
                  {formatPrice(payment.amount, payment.currency)}
                </span>
                <span>
                  <strong>Payment method</strong>
                  {payment.method ?? "Method unavailable"}
                </span>
                <span>
                  <strong>Payment date</strong>
                  {formatDate(payment.paymentDate) ?? "Date unavailable"}
                </span>
                <span>
                  <strong>Transaction reference</strong>
                  {payment.transactionReference ?? "Not available"}
                </span>
                <span>
                  <strong>Created</strong>
                  {formatDate(payment.createdAt) ?? "Date unavailable"}
                </span>
                {payment.updatedAt && payment.updatedAt !== payment.createdAt && (
                  <span>
                    <strong>Updated</strong>
                    {formatDate(payment.updatedAt) ?? "Date unavailable"}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function PaymentSummary({ summary }: { summary: WorkerPaymentSummary }) {
  return (
    <section className={styles.summaryGrid} aria-label="Payment summary">
      <article className={`${styles.summaryCard} ${styles.summaryPaid}`}>
        <div className={styles.summaryTop}>
          <span className={styles.summaryIcon} aria-hidden="true">
            <CircleDollarSign size={16} />
          </span>
          <span>Total Paid</span>
        </div>
        <CurrencyTotals totals={summary.totalPaidByCurrency} />
        <p>Sum of successfully paid payments.</p>
      </article>

      <article className={`${styles.summaryCard} ${styles.summaryPending}`}>
        <div className={styles.summaryTop}>
          <span className={styles.summaryIcon} aria-hidden="true">
            <Clock3 size={16} />
          </span>
          <span>Pending Amount</span>
        </div>
        <CurrencyTotals totals={summary.pendingByCurrency} />
        <p>Sum of payments still pending.</p>
      </article>

      <article className={`${styles.summaryCard} ${styles.summaryTransactions}`}>
        <div className={styles.summaryTop}>
          <span className={styles.summaryIcon} aria-hidden="true">
            <ReceiptText size={16} />
          </span>
          <span>Total Transactions</span>
        </div>
        <div className={styles.summaryValues}>
          <strong>{summary.totalTransactions.toLocaleString("en-PK")}</strong>
        </div>
        <p>All payment records on your account.</p>
      </article>
    </section>
  );
}

function CurrencyTotals({ totals }: { totals: PaymentCurrencyTotal[] }) {
  return (
    <div className={styles.summaryValues}>
      {totals.length === 0 ? (
        <strong>0</strong>
      ) : (
        totals.map((total) => (
          <strong key={total.currency ?? "no-currency"}>
            {formatPrice(total.amount, total.currency)}
          </strong>
        ))
      )}
    </div>
  );
}

function PageHeader({ count }: { count: string }) {
  return (
    <header className={styles.pageHeader}>
      <div>
        <span className={styles.eyebrow}>Your earnings</span>
        <h1>Payment History</h1>
        <p>Review payments connected to your KaamHub work.</p>
      </div>
      {count && <span className={styles.resultCount}>{count}</span>}
    </header>
  );
}

function StatePanel({ title, message, icon }: { title: string; message: string; icon?: React.ReactNode }) {
  return (
    <section className={styles.statePanel} role="status">
      {icon && <span className={styles.stateIcon}>{icon}</span>}
      <h2>{title}</h2>
      <p>{message}</p>
    </section>
  );
}

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusClass(status: string) {
  switch (status) {
    case "PAID":
    case "COMPLETED":
    case "SUCCESS":
    case "SUCCEEDED":
    case "RELEASED":
    case "CAPTURED":
      return styles.statusPaid;
    case "PENDING":
    case "PROCESSING":
    case "INITIATED":
      return styles.statusPending;
    case "FAILED":
    case "CANCELLED":
    case "CANCELED":
    case "REFUNDED":
    case "REVERSED":
      return styles.statusFailed;
    default:
      return styles.statusNeutral;
  }
}

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function formatPrice(value: number | null, currency: string | null) {
  if (value === null) return "Amount unavailable";
  return `${currency ? `${currency} ` : ""}${value.toLocaleString("en-PK")}`;
}
