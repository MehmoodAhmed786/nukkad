import Link from "next/link";
import {
  ArrowRight,
  Ban,
  BadgeCheck,
  BriefcaseBusiness,
  FileText,
  Tags,
  Users,
  Wallet,
} from "lucide-react";
import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminOverview } from "@/lib/actions/admin";
import { getAdminPayments } from "@/lib/actions/payments";
import {
  formatCurrencyTotals,
  normalizePaymentStatus,
  sumPaymentsByCurrency,
} from "@/lib/payments/format";
import type { CustomerPayment } from "@/lib/payments/types";
import AdminAccessRequired from "./_components/admin-access";
import AdminPageHeader from "./_components/page-header";
import styles from "./admin.module.css";

const overviewCards = [
  { key: "profiles", label: "Users", href: "/admin/users", icon: Users, hint: "Registered profiles in the marketplace" },
  { key: "jobs", label: "Jobs", href: "/admin/jobs", icon: BriefcaseBusiness, hint: "All posted jobs across every status" },
  { key: "applications", label: "Applications", href: "/admin/applications", icon: FileText, hint: "Worker applications submitted to jobs" },
  { key: "professional_skills", label: "Skill records", href: "/admin/skills", icon: BadgeCheck, hint: "Professional skill verification records" },
  { key: "categories", label: "Categories", href: "/admin/categories", icon: Tags, hint: "Service categories available on the platform" },
  { key: "job_cancellation_requests", label: "Cancellation requests", href: "/admin/cancellations", icon: Ban, hint: "Mutual job cancellation requests" },
] as const;

const quickLinks = [
  { href: "/admin/users", label: "Users", description: "Browse and search registered profiles", icon: Users },
  { href: "/admin/jobs", label: "Jobs", description: "Review jobs and their current status", icon: BriefcaseBusiness },
  { href: "/admin/applications", label: "Applications", description: "Inspect worker applications and proposals", icon: FileText },
  { href: "/admin/skills", label: "Skill verification", description: "Verify pending professional skills", icon: BadgeCheck },
  { href: "/admin/categories", label: "Categories", description: "Inspect the service category catalogue", icon: Tags },
  { href: "/admin/cancellations", label: "Cancellations", description: "Review mutual cancellation requests", icon: Ban },
  { href: "/admin/payments", label: "Payments", description: "Verify offline payments and issue refunds", icon: Wallet },
] as const;

export default async function AdminOverviewPage() {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessRequired />;
  }

  const [overviewResult, paymentsResult] = await Promise.all([
    getAdminOverview(),
    getAdminPayments().catch(() => ({
      success: false as const,
      error: "Could not load payments.",
    })),
  ]);

  const payments = paymentsResult.success ? paymentsResult.payments : [];
  const stats = overviewResult.success ? overviewResult.stats : null;
  const failedTables = overviewResult.success ? overviewResult.failedTables : [];
  const failedTableLabels = overviewCards
    .filter((card) => failedTables.includes(card.key))
    .map((card) => card.label);
  const paymentCounts = payments.reduce<Record<string, number>>((counts, payment) => {
    const status = normalizePaymentStatus(payment.payment_status);
    if (status) counts[status] = (counts[status] ?? 0) + 1;
    return counts;
  }, {});
  const pendingTotals = sumPaymentsByCurrency(
    payments as CustomerPayment[],
    "PENDING",
  );
  const paidTotals = sumPaymentsByCurrency(
    payments as CustomerPayment[],
    "PAID",
  );

  return (
    <main className={styles.page}>
      <AdminPageHeader
        eyebrow="KaamHub Admin"
        title="Marketplace overview"
        description="Live counts from Supabase across users, jobs, applications, skills, categories, cancellations, and manual payment verification."
        actions={
          <Link className={styles.button} href="/admin/payments">
            <Wallet size={15} /> Review payments
          </Link>
        }
      />

      {failedTables.length > 0 && (
        <section className={styles.panel} role="status" aria-live="polite">
          <p className={`${styles.message} ${styles.messageError}`}>
            <Ban size={15} aria-hidden="true" />
            <span>
              Some statistics are unavailable because Supabase refused the Admin
              read query for: {failedTableLabels.join(", ")}. The table name,
              Supabase error code, and message are recorded in the server logs;
              available statistics continue to load below.
            </span>
          </p>
        </section>
      )}

      {!overviewResult.success ? (
        <section className={styles.panel} role="alert">
          <div className={styles.errorState}>
            <Ban size={24} />
            <h3>Dashboard statistics could not be loaded.</h3>
            <p>{overviewResult.error || "Please try again later."}</p>
          </div>
        </section>
      ) : (
        <section aria-label="Marketplace statistics" className={styles.statsGrid}>
          {overviewCards.map((card) => {
            const Icon = card.icon;
            const count = stats?.[card.key];
            const failed = failedTables.includes(card.key);
            return (
              <article className={styles.statCard} key={card.key}>
                <div className={styles.statTop}>
                  <span className={styles.statIcon}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <Link className={styles.sectionNote} href={card.href}>
                    Manage <ArrowRight size={12} style={{ verticalAlign: "middle" }} />
                  </Link>
                </div>
                <span className={styles.statLabel}>{card.label}</span>
                <strong className={styles.statValue}>
                  {typeof count === "number" ? count.toLocaleString("en") : "Unavailable"}
                </strong>
                <span className={styles.statHint}>
                  {failed
                    ? "Admin read access is unavailable for this table. Check the server logs for the exact Supabase error."
                    : card.hint}
                </span>
              </article>
            );
          })}
        </section>
      )}

      <section className={styles.section} aria-labelledby="payment-overview-title">
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle} id="payment-overview-title">
              Payment review snapshot
            </h2>
            <p className={styles.sectionNote} style={{ margin: "4px 0 0" }}>
              Real totals from the shared payment backend. Online payment processing is not connected.
            </p>
          </div>
          <Link className={styles.button} href="/admin/payments">
            Open payment review <ArrowRight size={14} />
          </Link>
        </div>

        {!paymentsResult.success ? (
          <section className={styles.panel} role="alert">
            <div className={styles.errorState}>
              <Wallet size={24} />
              <h3>Payment totals could not be loaded.</h3>
              <p>{paymentsResult.error || "Could not load payments."}</p>
            </div>
          </section>
        ) : (
          <div className={styles.paymentGrid}>
            <article className={styles.paymentCard}>
              <span>Total payment records</span>
              <strong>{payments.length.toLocaleString("en")}</strong>
            </article>
            <article className={styles.paymentCard}>
              <span>Pending verification</span>
              <strong>
                {(paymentCounts.PENDING ?? 0).toLocaleString("en")}
                <small style={{ display: "block", marginTop: 5, color: "#887b72", fontSize: 10, fontWeight: 600 }}>
                  {formatCurrencyTotals(pendingTotals, "Nothing pending")}
                </small>
              </strong>
            </article>
            <article className={styles.paymentCard}>
              <span>Verified paid</span>
              <strong>{formatCurrencyTotals(paidTotals, "No verified payments yet")}</strong>
            </article>
            <article className={styles.paymentCard}>
              <span>Refunded / Failed / Cancelled</span>
              <strong>
                {((paymentCounts.REFUNDED ?? 0) + (paymentCounts.FAILED ?? 0) + (paymentCounts.CANCELLED ?? 0)).toLocaleString("en")}
              </strong>
            </article>
          </div>
        )}
      </section>

      <section className={styles.section} aria-labelledby="admin-shortcuts-title">
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle} id="admin-shortcuts-title">
              Admin workspace
            </h2>
            <p className={styles.sectionNote} style={{ margin: "4px 0 0" }}>
              Jump into each management area.
            </p>
          </div>
        </div>

        <div className={styles.quickGrid}>
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link className={styles.quickCard} href={item.href} key={item.href}>
                <Icon size={19} aria-hidden="true" />
                <span>
                  <strong>{item.label}</strong>
                  <span>{item.description}</span>
                </span>
              </Link>
            );
          })}
          <Link className={styles.quickCard} href="/">
            <ArrowRight size={19} aria-hidden="true" />
            <span>
              <strong>KaamHub home</strong>
              <span>Open the public marketplace homepage</span>
            </span>
          </Link>
        </div>
      </section>
    </main>
  );
}