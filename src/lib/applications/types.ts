export type ApplicationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "WITHDRAWN";

export type ApplicantProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  area: string | null;
  bio: string | null;
};

export type ApplicationJobSummary = {
  id: string;
  title: string;
  status: string;
  currency: string | null;
};

export type JobApplication = {
  id: string;
  job_id: string;
  professional_id: string;
  proposed_price: number;
  message: string | null;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
  professional: ApplicantProfile | ApplicantProfile[] | null;
};

export type CustomerApplication = JobApplication & {
  job: ApplicationJobSummary;
};

export type JobApplicationsResult =
  | { success: true; applications: JobApplication[] }
  | { success: false; error: string };

export type CustomerApplicationsResult =
  | { success: true; applications: CustomerApplication[] }
  | { success: false; error: string };

export type ApplicationDecisionResult =
  | { success: true; message: string }
  | { success: false; error: string };
