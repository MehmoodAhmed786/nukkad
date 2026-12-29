import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ListFilter, Wallet } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyApplications } from "@/lib/actions/applications";
import { getMyPayments } from "@/lib/actions/payments";
import { normalizeApplicationStatus } from "@/lib/applications/format";
import { normalizeJobStatus } from "@/lib/jobs/format";
import type { PayableApplication } from "@/lib/payments/types";
import PaymentsBoard from "./payments-board";

export default function CustomerPaymentsPage() {
  return (
    <Suspense
      fallback={
        <main className="customer-dashboard">
          <div className="customer-loading">Loading your payments…</div>
        </main>
      }
    >
      <CustomerPaymentsContent />
    </Suspense>
  );
}

async function CustomerPaymentsContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? (roleResult.roles as string[]) : [];
  if (roles.includes("admin")) redirect("/admin");
  if (
    !roleResult.success ||
    (!roles.includes("hirer") && !roles.includes("both"))
  ) {
    return <RolePlaceholder role="customer" />;
  }

  const [profileResult, paymentsResult, applicationsResult] = await Promise.all([
    getMyProfile(),
    getMyPayments(),
    getMyApplications(),
  ]);

  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";
  const payments = paymentsResult.success ? paymentsResult.payments : [];
  const applications = applicationsResult.success
    ? applicationsResult.applications
    : [];

  const activePaymentJobIds = new Set(
    payments
      .filter(
        (payment) =>
          payment.payment_status === "PENDING" ||
          payment.payment_status === "PAID"
      )
      .map((payment) => payment.job_id)
  );
  const activePaymentApplicationIds = new Set(
    payments
      .filter(
        (payment) =>
          payment.payment_status === "PENDING" ||
          payment.payment_status === "PAID"
      )
      .map((payment) => payment.application_id)
  );

  const payableApplications: PayableApplication[] = applications
    .filter(
      (application) =>
        normalizeApplicationStatus(application.status) === "ACCEPTED"
    )
    .filter((application) =>
      ["ASSIGNED", "IN_PROGRESS", "COMPLETED"].includes(
        normalizeJobStatus(application.job.status)
      )
    )
    .filter(
      (application) =>
        !activePaymentJobIds.has(application.job_id) &&
        !activePaymentApplicationIds.has(application.id)
    )
    .filter(
      (application) =>
        Number.isFinite(application.proposed_price) &&
        application.proposed_price > 0 &&
        Boolean(application.job.currency?.trim())
    )
    .map((application) => ({
      applicationId: application.id,
      jobId: application.job_id,
      jobTitle: application.job.title,
      jobStatus: application.job.status,
      proposedPrice: application.proposed_price,
      currency: application.job.currency?.trim() ?? "",
    }));

  return (
    <div className="customer-dashboard">
      <CustomerNav
        fullName={fullName}
        avatarUrl={profile?.avatar_url ?? null}
        activePage="payments"
      />
      <main className="customer-dashboard-main customer-jobs-main payments-main">
        <section className="jobs-hero payments-hero" aria-labelledby="payments-title">
          <div className="jobs-hero-copy">
            <span className="customer-eyebrow">
              <span /> YOUR PAYMENT RECORDS
            </span>
            <h1 id="payments-title">Payment History</h1>
            <p>
              See payment records for your accepted jobs in one place. Online
              payment processing is not connected yet, so new records stay
              pending until an admin verifies them. The marked-paid date shows
              when an admin verified the record, not necessarily when an
              offline payment was made.
            </p>
            <div className="jobs-hero-actions">
              <Link className="customer-button customer-button-primary" href="/customer/jobs">
                View My Jobs <ArrowRight size={15} />
              </Link>
              <Link className="customer-button customer-button-secondary" href="/customer#post-job">
                Post a job
              </Link>
            </div>
          </div>
          <div className="jobs-hero-art payments-hero-art" aria-hidden="true">
            <span className="jobs-art-orbit" />
            <span className="jobs-art-icon"><Wallet size={24} /></span>
            <div>
              <small>KAAMHUB PAYMENTS</small>
              <b>Every record,<br />clear and verified.</b>
            </div>
          </div>
        </section>

        <section
          className="customer-section jobs-listing payments-listing"
          aria-labelledby="payments-list-title"
        >
          <div className="customer-section-heading">
            <div>
              <span className="customer-eyebrow">
                <span /> YOUR PAYMENT ACTIVITY
              </span>
              <h2 id="payments-list-title">All payments</h2>
            </div>
            <p>
              <ListFilter size={13} aria-hidden="true" /> Search by job title
              or transaction reference, and filter by payment status.
            </p>
          </div>
          <PaymentsBoard
            payments={payments}
            loadError={
              paymentsResult.success
                ? null
                : paymentsResult.error || "Could not load your payments."
            }
            payableApplications={payableApplications}
          />
        </section>

        <footer className="customer-dashboard-footer">
          <span>KaamHub · Good help, closer to home.</span>
          <Link href="/customer">Back to your dashboard</Link>
        </footer>
      </main>
    </div>
  );
}
