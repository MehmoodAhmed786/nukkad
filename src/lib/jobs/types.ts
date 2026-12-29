export type JobCategoryRef = {
  id: string;
  name: string;
  slug: string;
};

export type JobSkillRef = {
  id: string;
  name: string;
  slug: string;
};

export type JobRequiredSkill = {
  skills: JobSkillRef | JobSkillRef[] | null;
};

export type CustomerJob = {
  id: string;
  title: string;
  description: string;
  type: string;
  status: string;
  city: string | null;
  area: string | null;
  address: string | null;
  budget_min: number | null;
  budget_max: number | null;
  currency: string | null;
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
  categories: JobCategoryRef | JobCategoryRef[] | null;
  job_required_skills?: JobRequiredSkill[] | null;
};

export type CustomerJobsResult =
  | { success: true; jobs: CustomerJob[] }
  | { success: false; error: string };

export type CustomerJobResult =
  | { success: true; job: CustomerJob }
  | { success: false; error: string };
