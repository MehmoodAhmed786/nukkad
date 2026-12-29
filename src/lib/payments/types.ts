export const PAYMENT_STATUSES = [
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = [
  "MANUAL",
  "CASH",
  "UPI",
  "BANK_TRANSFER",
  "OTHER",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_UPDATABLE_STATUSES = [
  "PAID",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
] as const;

export type PaymentUpdatableStatus =
  (typeof PAYMENT_UPDATABLE_STATUSES)[number];

export type PaymentStatusFilter = "ALL" | PaymentStatus;

export type PaymentJobSummary = {
  id: string;
  title: string;
  status: string;
  currency: string | null;
};

export type CustomerPayment = {
  id: string;
  job_id: string;
  application_id: string;
  amount: number;
  currency: string;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  transaction_reference: string | null;
  provider_reference: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  job: PaymentJobSummary | null;
};

export type AdminPayment = CustomerPayment & {
  customer_name: string;
  professional_name: string;
  verified_at: string | null;
};

export type PayableApplication = {
  applicationId: string;
  jobId: string;
  jobTitle: string;
  jobStatus: string;
  proposedPrice: number;
  currency: string;
};

export type MyPaymentsResult =
  | { success: true; payments: CustomerPayment[] }
  | { success: false; error: string };

export type MyPaymentResult =
  | { success: true; payment: CustomerPayment }
  | { success: false; payment: null; error: string };

export type InitiatePaymentResult =
  | { success: true; payment: CustomerPayment; message: string }
  | { success: false; error: string };

export type AdminPaymentsResult =
  | { success: true; payments: AdminPayment[] }
  | { success: false; error: string };

export type AdminPaymentUpdateResult =
  | { success: true; message: string }
  | { success: false; error: string };
