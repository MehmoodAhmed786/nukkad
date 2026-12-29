import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, House, ListFilter, ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/admin/require-admin";
import { getAdminPayments } from "@/lib/actions/payments";
import AdminPaymentsBoard from "./admin-payments-board";

export default function AdminPaymentsPage() {
  return (
    <Suspense
      fallback={
        <main className="destination-page">
          <p>Checking Admin access…</p>
        </main>
      }
    >
      <AdminPaymentsContent />
    </Suspense>
  );
}

async function AdminPaymentsContent() {
  try {
    await requireAdmin();
  } catch {
    return (
      <main className="destination-page">
        <div className="destination-card">
          <span className="auth-brand-mark">
            <House size={20} />
          </span>
          <span className="auth-form-kicker">KAAMHUB · ADMIN</span>
          <h1>Admin access required.</h1>
          <p>
            Payment verification is only available to signed-in accounts with
            the admin role.
          </p>
          <Link className="button" href="/login">
            <ArrowLeft size={16} /> Back to login
          </Link>
        </div>
      </main>
    );
  }

  const paymentsResult = await getAdminPayments();
  const payments = paymentsResult.success ? paymentsResult.payments : [];

  return (
    <div className="admin-payments-page">
      <header className="admin-payments-topbar">
        <div className="admin-payments-topbar-main">
          <Link href="/admin" className="customer-brand" aria-label="KaamHub admin home">
            <span className="customer-brand-mark">
              <House size={18} strokeWidth={2.3} />
            </span>
            <span>
              kaam<span>hub</span>
              <i>.</i>
            </span>
          </Link>
          <span className="admin-badge">
            <ShieldCheck size={13} aria-hidden="true" /> Admin
          </span>
          <Link href="/admin" className="admin-back-link" aria-label="Admin home">
            <ArrowLeft size={14} aria-hidden="true" />
            <span className="admin-back-label">Admin home</span>
          </Link>
        </div>
      </header>

      <main className="admin-payments-shell">
        <section className="admin-payments-hero" aria-labelledby="admin-payments-title">
          <div>
            <span className="customer-eyebrow">
              <span /> MANUAL PAYMENT VERIFICATION
            </span>
            <h1 id="admin-payments-title">Payment review</h1>
            <p>
              Review payment records created for accepted applications. Online
              payment processing is not connected, so only verify a payment as
              PAID after confirming the offline payment independently. The
              marked-paid date records when an admin verified the payment, not
              necessarily when the offline payment was made.
            </p>
          </div>
          <div className="admin-payments-hero-note">
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <strong>Admin-only controls</strong>
              <span>
                Pending records can be marked PAID, FAILED, or CANCELLED. PAID
                records can only be marked REFUNDED.
              </span>
            </div>
          </div>
        </section>

        <section
          className="admin-payments-listing"
          aria-labelledby="admin-payments-list-title"
        >
          <div className="customer-section-heading">
            <div>
              <span className="customer-eyebrow">
                <span /> PAYMENT RECORDS
              </span>
              <h2 id="admin-payments-list-title">All payment records</h2>
            </div>
            <p>
              <ListFilter size={13} aria-hidden="true" /> Search by job,
              customer, professional, or reference, and filter by status.
            </p>
          </div>
          <AdminPaymentsBoard
            payments={payments}
            loadError={
              paymentsResult.success
                ? null
                : paymentsResult.error || "Could not load payments."
            }
          />
        </section>

        <footer className="admin-payments-footer">
          <span>KaamHub · Admin payment verification</span>
          <Link href="/admin">Back to admin home</Link>
        </footer>
      </main>
    </div>
  );
}
