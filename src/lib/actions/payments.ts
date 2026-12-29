"use server";

import { requireAdmin } from "@/lib/admin/require-admin";
import { createClient } from "@/lib/supabase/server";
import {
  normalizePaymentMethod,
  normalizePaymentStatus,
} from "@/lib/payments/format";
import {
  PAYMENT_METHODS,
  PAYMENT_UPDATABLE_STATUSES,
  type AdminPayment,
  type AdminPaymentUpdateResult,
  type AdminPaymentsResult,
  type CustomerPayment,
  type InitiatePaymentResult,
  type MyPaymentResult,
  type MyPaymentsResult,
  type PaymentMethod,
  type PaymentStatus,
  type PaymentUpdatableStatus,
} from "@/lib/payments/types";

type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

type RawJobSummary = {
  id: string;
  title: string;
  status: string;
  currency: string | null;
};

type RawPaymentRow = {
  id: string;
  job_id: string;
  application_id: string;
  amount: number | string;
  currency: string;
  payment_status: string;
  payment_method: string;
  transaction_reference: string | null;
  provider_reference: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  job?: RawJobSummary | RawJobSummary[] | null;
};

type RawAdminPaymentRow = Omit<RawPaymentRow, "job"> & {
  verified_at?: string | null;
  job_title?: string | null;
  job_status?: string | null;
  customer_name?: string | null;
  professional_name?: string | null;
};

export type InitiatePaymentInput = {
  applicationId: string;
  paymentMethod: string;
  transactionReference?: string | null;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CUSTOMER_PAYMENT_SELECT = `
  id,
  job_id,
  application_id,
  amount,
  currency,
  payment_status,
  payment_method,
  transaction_reference,
  provider_reference,
  created_at,
  updated_at,
  paid_at,
  job:jobs!payments_job_id_fkey (
    id,
    title,
    status,
    currency
  )
`;

function logSupabaseError(scope: string, error: SupabaseErrorLike) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Supabase query failed`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function logUnexpectedError(scope: string, error: unknown) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Unexpected failure`, {
    message: error instanceof Error ? error.message : "Unknown error",
  });
}

function firstJoined<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function normalizeCustomerPayment(row: RawPaymentRow): CustomerPayment {
  const numericAmount =
    typeof row.amount === "number" ? row.amount : Number(row.amount);
  const status = normalizePaymentStatus(row.payment_status);
  const method = normalizePaymentMethod(row.payment_method);

  return {
    id: row.id,
    job_id: row.job_id,
    application_id: row.application_id,
    amount: Number.isFinite(numericAmount) ? numericAmount : Number.NaN,
    currency: row.currency,
    payment_status: status ?? (row.payment_status as PaymentStatus),
    payment_method: method ?? (row.payment_method as PaymentMethod),
    transaction_reference: row.transaction_reference ?? null,
    provider_reference: row.provider_reference ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    paid_at: row.paid_at ?? null,
    job: firstJoined(row.job),
  };
}

function normalizeAdminPayment(row: RawAdminPaymentRow): AdminPayment {
  const base = normalizeCustomerPayment(row);
  const jobTitle = row.job_title?.trim() || "";
  const jobStatus = row.job_status?.trim() || "";
  const job = jobTitle || jobStatus
    ? {
        id: row.job_id,
        title: jobTitle || "Linked job unavailable",
        status: jobStatus || "UNKNOWN",
        currency: row.currency ?? null,
      }
    : null;

  return {
    ...base,
    job,
    customer_name: row.customer_name?.trim() || "Customer",
    professional_name: row.professional_name?.trim() || "Professional",
    verified_at: row.verified_at ?? null,
  };
}

function mapInitiationError(error: SupabaseErrorLike) {
  const message = error.message ?? "";
  const code = error.code ?? "";

  if (code === "28000" || /Authentication required/i.test(message)) {
    return "Authentication required";
  }
  if (code === "42501" || /Not authorized/i.test(message)) {
    return "You are not authorized to record a payment for this application.";
  }
  if (/Only accepted applications can be paid/i.test(message)) {
    return "Only accepted applications can be paid.";
  }
  if (/not eligible for payment/i.test(message)) {
    return "This job is not eligible for payment yet.";
  }
  if (/positive accepted price/i.test(message)) {
    return "This application does not have a valid accepted price.";
  }
  if (/currency is required/i.test(message)) {
    return "This job does not have a currency set, so a payment cannot be recorded.";
  }
  if (
    code === "23505" ||
    /duplicate payment|pending or paid payment/i.test(message)
  ) {
    return "A pending or paid payment already exists for this job or application, or this transaction reference was already used.";
  }

  return "Could not record this payment. Please try again.";
}

function mapAdminUpdateError(error: SupabaseErrorLike, fallback: string) {
  const message = error.message ?? "";
  const code = error.code ?? "";

  if (code === "28000" || /Authentication required/i.test(message)) {
    return "Authentication required";
  }
  if (code === "42501" || /Admin access required/i.test(message)) {
    return "Admin access required.";
  }
  if (/Payment not found/i.test(message)) {
    return "Payment not found or unavailable.";
  }
  if (
    code === "23505" ||
    /Provider reference is already used/i.test(message)
  ) {
    return "That provider reference is already used by another payment.";
  }
  if (/Audit note is too long/i.test(message)) {
    return "Audit note must be 500 characters or fewer.";
  }
  if (/can only|can no longer|Unsupported payment status/i.test(message)) {
    return "That payment status change is not allowed.";
  }

  return fallback;
}

export async function getMyPayments(): Promise<MyPaymentsResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const payments: CustomerPayment[] = [];
    const pageSize = 200;
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from("payments")
        .select(CUSTOMER_PAYMENT_SELECT)
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) {
        logSupabaseError("getMyPayments", error);
        return { success: false, error: "Could not load your payments." };
      }

      const page = (data ?? []) as unknown as RawPaymentRow[];
      for (const row of page) {
        payments.push(normalizeCustomerPayment(row));
      }

      if (page.length < pageSize) break;
      from += page.length;
    }

    return { success: true, payments };
  } catch (error) {
    logUnexpectedError("getMyPayments", error);
    return { success: false, error: "Could not load your payments." };
  }
}

export async function getMyPaymentById(
  paymentId: string
): Promise<MyPaymentResult> {
  const cleanPaymentId = typeof paymentId === "string" ? paymentId.trim() : "";

  if (!UUID_PATTERN.test(cleanPaymentId)) {
    return {
      success: false,
      payment: null,
      error: "Payment not found or unavailable.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        payment: null,
        error: "Authentication required",
      };
    }

    const { data, error } = await supabase
      .from("payments")
      .select(CUSTOMER_PAYMENT_SELECT)
      .eq("id", cleanPaymentId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (error) {
      logSupabaseError("getMyPaymentById", error);
      return {
        success: false,
        payment: null,
        error: "Could not load this payment.",
      };
    }

    if (!data) {
      return {
        success: false,
        payment: null,
        error: "Payment not found or unavailable.",
      };
    }

    return {
      success: true,
      payment: normalizeCustomerPayment(data as unknown as RawPaymentRow),
    };
  } catch (error) {
    logUnexpectedError("getMyPaymentById", error);
    return {
      success: false,
      payment: null,
      error: "Could not load this payment.",
    };
  }
}

export async function initiatePayment(
  input: InitiatePaymentInput
): Promise<InitiatePaymentResult> {
  if (!input || typeof input !== "object") {
    return { success: false, error: "Valid payment details are required." };
  }

  const applicationId =
    typeof input.applicationId === "string" ? input.applicationId.trim() : "";

  if (!UUID_PATTERN.test(applicationId)) {
    return {
      success: false,
      error: "Select a valid accepted application.",
    };
  }

  const paymentMethod =
    typeof input.paymentMethod === "string"
      ? input.paymentMethod.trim().toUpperCase()
      : "";

  if (!(PAYMENT_METHODS as readonly string[]).includes(paymentMethod)) {
    return { success: false, error: "Select a valid payment method." };
  }

  if (
    input.transactionReference !== undefined &&
    input.transactionReference !== null &&
    typeof input.transactionReference !== "string"
  ) {
    return { success: false, error: "Enter a valid transaction reference." };
  }

  const transactionReference =
    typeof input.transactionReference === "string"
      ? input.transactionReference.trim() || null
      : null;

  if (transactionReference && transactionReference.length > 120) {
    return {
      success: false,
      error: "Transaction reference must be 120 characters or fewer.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data: paymentId, error } = await supabase.rpc(
      "initiate_application_payment",
      {
        p_application_id: applicationId,
        p_payment_method: paymentMethod,
        p_transaction_reference: transactionReference,
      }
    );

    if (error) {
      logSupabaseError("initiatePayment", error);
      return { success: false, error: mapInitiationError(error) };
    }

    if (typeof paymentId !== "string" || !UUID_PATTERN.test(paymentId)) {
      return {
        success: false,
        error: "Could not confirm the new payment record. Please try again.",
      };
    }

    const refreshed = await getMyPaymentById(paymentId);
    if (!refreshed.success) {
      return {
        success: false,
        error:
          "The payment record was created, but could not be reloaded. Refresh the page to see it.",
      };
    }

    return {
      success: true,
      payment: refreshed.payment,
      message:
        "Pending payment record created. An admin must verify it before it is marked PAID.",
    };
  } catch (error) {
    logUnexpectedError("initiatePayment", error);
    return {
      success: false,
      error: "Could not record this payment. Please try again.",
    };
  }
}

export async function getAdminPayments(): Promise<AdminPaymentsResult> {
  try {
    const { supabase } = await requireAdmin();
    const payments: AdminPayment[] = [];
    const pageSize = 200;
    let from = 0;

    while (true) {
      const { data, error } = await supabase.rpc("admin_list_payments", {
        p_limit: pageSize,
        p_offset: from,
      });

      if (error) {
        logSupabaseError("getAdminPayments", error);
        if (
          error.code === "42501" ||
          /Admin access required/i.test(error.message ?? "")
        ) {
          return { success: false, error: "Admin access required." };
        }
        if (
          error.code === "28000" ||
          /Authentication required/i.test(error.message ?? "")
        ) {
          return { success: false, error: "Authentication required" };
        }
        return { success: false, error: "Could not load payments." };
      }

      const page = (data ?? []) as unknown as RawAdminPaymentRow[];
      for (const row of page) {
        payments.push(normalizeAdminPayment(row));
      }

      if (page.length < pageSize) break;
      from += page.length;
    }

    return { success: true, payments };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }

    logUnexpectedError("getAdminPayments", error);
    return { success: false, error: "Could not load payments." };
  }
}

export async function updatePaymentStatusAsAdmin(
  paymentId: string,
  newStatus: PaymentUpdatableStatus,
  providerReference?: string | null,
  eventNote?: string | null
): Promise<AdminPaymentUpdateResult> {
  const cleanPaymentId = typeof paymentId === "string" ? paymentId.trim() : "";

  if (!UUID_PATTERN.test(cleanPaymentId)) {
    return { success: false, error: "Payment not found or unavailable." };
  }

  if (
    !(PAYMENT_UPDATABLE_STATUSES as readonly string[]).includes(newStatus)
  ) {
    return { success: false, error: "Select a valid payment status." };
  }

  if (
    providerReference !== undefined &&
    providerReference !== null &&
    typeof providerReference !== "string"
  ) {
    return { success: false, error: "Enter a valid provider reference." };
  }

  const cleanProviderReference =
    typeof providerReference === "string"
      ? providerReference.trim() || null
      : null;

  if (cleanProviderReference && cleanProviderReference.length > 160) {
    return {
      success: false,
      error: "Provider reference must be 160 characters or fewer.",
    };
  }

  if (
    eventNote !== undefined &&
    eventNote !== null &&
    typeof eventNote !== "string"
  ) {
    return { success: false, error: "Enter a valid audit note." };
  }

  const cleanEventNote =
    typeof eventNote === "string" ? eventNote.trim() || null : null;

  if (cleanEventNote && cleanEventNote.length > 500) {
    return {
      success: false,
      error: "Audit note must be 500 characters or fewer.",
    };
  }

  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase.rpc(
      "admin_update_payment_status",
      {
        p_payment_id: cleanPaymentId,
        p_new_status: newStatus,
        p_provider_reference: cleanProviderReference,
        p_event_note: cleanEventNote,
      }
    );

    if (error) {
      logSupabaseError("updatePaymentStatusAsAdmin", error);
      return {
        success: false,
        error: mapAdminUpdateError(
          error,
          "Could not update this payment. Please try again."
        ),
      };
    }

    if (!data) {
      return {
        success: false,
        error: "The payment update could not be confirmed. Please try again.",
      };
    }

    const statusLabel = newStatus.charAt(0) + newStatus.slice(1).toLowerCase();
    return {
      success: true,
      message: `Payment marked ${statusLabel}.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }

    logUnexpectedError("updatePaymentStatusAsAdmin", error);
    return {
      success: false,
      error: "Could not update this payment. Please try again.",
    };
  }
}
