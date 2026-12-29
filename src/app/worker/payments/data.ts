import { createClient } from "@/lib/supabase/server";
import { isMissingAuthSession } from "../session-errors";

type PaymentRow = {
  id: string;
  job_id?: string | null;
  application_id?: string | null;
  professional_id?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  payment_status?: string | null;
  status?: string | null;
  payment_method?: string | null;
  method?: string | null;
  transaction_reference?: string | null;
  transaction_ref?: string | null;
  reference?: string | null;
  payment_date?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type JobSummaryRow = {
  id: string;
  title: string | null;
  currency: string | null;
};

export type WorkerPayment = {
  id: string;
  jobId: string | null;
  applicationId: string | null;
  jobTitle: string | null;
  amount: number | null;
  currency: string | null;
  status: string;
  method: string | null;
  transactionReference: string | null;
  paymentDate: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type PaymentCurrencyTotal = {
  currency: string | null;
  amount: number;
};

export type WorkerPaymentSummary = {
  totalPaidByCurrency: PaymentCurrencyTotal[];
  pendingByCurrency: PaymentCurrencyTotal[];
  totalTransactions: number;
};

export type WorkerPaymentsData =
  | { state: "signed-out" }
  | { state: "unavailable"; message: string }
  | { state: "forbidden" }
  | { state: "error"; message: string }
  | {
      state: "loaded";
      payments: WorkerPayment[];
      summary: WorkerPaymentSummary;
      jobsError: string | null;
    };

// Matches the payment status groups already shown in the Payment History UI.
const PAID_STATUSES = new Set([
  "PAID",
  "COMPLETED",
  "SUCCESS",
  "SUCCEEDED",
  "RELEASED",
  "CAPTURED",
]);
const PENDING_STATUSES = new Set(["PENDING", "PROCESSING", "INITIATED"]);

function buildPaymentSummary(payments: WorkerPayment[]): WorkerPaymentSummary {
  const paidByCurrency = new Map<string, { currency: string | null; cents: number }>();
  const pendingByCurrency = new Map<string, { currency: string | null; cents: number }>();

  function addAmount(
    totals: Map<string, { currency: string | null; cents: number }>,
    payment: WorkerPayment,
  ) {
    if (payment.amount === null || payment.amount === undefined || !Number.isFinite(payment.amount)) {
      return;
    }
    const currency = payment.currency?.trim() || null;
    const key = currency ? currency.toUpperCase() : "";
    const entry = totals.get(key) ?? { currency, cents: 0 };
    entry.cents += Math.round(payment.amount * 100);
    totals.set(key, entry);
  }

  for (const payment of payments) {
    if (PAID_STATUSES.has(payment.status)) {
      addAmount(paidByCurrency, payment);
    } else if (PENDING_STATUSES.has(payment.status)) {
      addAmount(pendingByCurrency, payment);
    }
  }

  function toCurrencyTotals(
    totals: Map<string, { currency: string | null; cents: number }>,
  ): PaymentCurrencyTotal[] {
    return [...totals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, entry]) => ({
        currency: entry.currency,
        amount: entry.cents / 100,
      }));
  }

  return {
    totalPaidByCurrency: toCurrencyTotals(paidByCurrency),
    pendingByCurrency: toCurrencyTotals(pendingByCurrency),
    totalTransactions: payments.length,
  };
}

const PAYMENT_COLUMNS =
  "id, job_id, application_id, professional_id, amount, currency, payment_status, payment_method, transaction_reference, paid_at, created_at, updated_at";

function isMissingColumnError(error: { code?: string | null; message?: string | null } | null) {
  if (!error) return false;
  return error.code === "42703" || /column .* does not exist|could not find/i.test(error.message ?? "");
}

function parseAmount(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function textValue(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function dateValue(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

function timestamp(value: string | null) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export async function getWorkerPaymentsData(): Promise<WorkerPaymentsData> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      return isMissingAuthSession(authError)
        ? { state: "signed-out" }
        : { state: "unavailable", message: "Your signed-in account could not be checked." };
    }
    if (!user) return { state: "signed-out" };

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError) {
      return { state: "unavailable", message: "Your Worker account could not be verified." };
    }
    if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { state: "forbidden" };
    }

    let paymentsQuery = await supabase
      .from("payments")
      .select(PAYMENT_COLUMNS)
      .eq("professional_id", user.id);

    // The live payments schema is managed outside this repository. If an
    // optional field such as a transaction reference or date column has a
    // different name, retry with the full worker-scoped row and map known
    // fields below without exposing extra columns to the client.
    if (isMissingColumnError(paymentsQuery.error)) {
      paymentsQuery = await supabase
        .from("payments")
        .select("*")
        .eq("professional_id", user.id);
    }

    if (paymentsQuery.error) {
      return { state: "error", message: paymentsQuery.error.message };
    }

    const rows = (paymentsQuery.data ?? []) as PaymentRow[];
    const jobIds = [
      ...new Set(
        rows
          .map((payment) => payment.job_id)
          .filter((jobId): jobId is string => typeof jobId === "string" && jobId.length > 0),
      ),
    ];
    let jobsById = new Map<string, JobSummaryRow>();
    let jobsError: string | null = null;

    if (jobIds.length > 0) {
      const { data: jobs, error: jobsQueryError } = await supabase
        .from("jobs")
        .select("id, title, currency")
        .in("id", jobIds);

      if (jobsQueryError) {
        jobsError = jobsQueryError.message;
      } else {
        jobsById = new Map(((jobs ?? []) as JobSummaryRow[]).map((job) => [job.id, job]));
      }
    }

    const payments = rows
      .map((payment): WorkerPayment => {
        const job = payment.job_id ? jobsById.get(payment.job_id) : undefined;
        const createdAt = dateValue(payment.created_at);
        return {
          id: payment.id,
          jobId: payment.job_id ?? null,
          applicationId: payment.application_id ?? null,
          jobTitle: job?.title ?? null,
          amount: parseAmount(payment.amount),
          currency: textValue(payment.currency, job?.currency),
          status: textValue(payment.payment_status, payment.status) ?? "UNKNOWN",
          method: textValue(payment.payment_method, payment.method),
          transactionReference: textValue(
            payment.transaction_reference,
            payment.transaction_ref,
            payment.reference,
          ),
          paymentDate: dateValue(
            payment.paid_at,
            payment.payment_date,
            payment.created_at,
          ),
          createdAt,
          updatedAt: dateValue(payment.updated_at),
        };
      })
      .sort((a, b) => timestamp(b.paymentDate) - timestamp(a.paymentDate));

    return { state: "loaded", payments, summary: buildPaymentSummary(payments), jobsError };
  } catch {
    return { state: "unavailable", message: "Payments could not be loaded right now." };
  }
}
