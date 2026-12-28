export type WorkerProfileRecord = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  area: string | null;
  bio: string | null;
  phone?: string | null;
  created_at?: string;
  updated_at?: string;
};
