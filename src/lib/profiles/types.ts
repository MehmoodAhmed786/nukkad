export type CustomerProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  area: string | null;
  bio: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  area: string | null;
  bio: string | null;
  created_at: string;
};

export type ProfileFieldName = "full_name" | "city" | "area" | "bio";

export type ProfileFieldErrors = Partial<Record<ProfileFieldName, string>>;

export type ProfileFormValues = {
  full_name: string;
  city: string;
  area: string;
  bio: string;
};

export type ProfileUpdateValues = {
  full_name: string;
  city?: string | null;
  area?: string | null;
  bio?: string | null;
};

export type UpdateMyProfileInput = {
  full_name?: string;
  city?: string | null;
  area?: string | null;
  bio?: string | null;
};

export type MyProfileResult =
  | { success: true; profile: CustomerProfile }
  | { success: false; profile: null; error: string };

export type PublicProfileResult =
  | { success: true; profile: PublicProfile }
  | { success: false; profile: null; error: string };

export type UpdateMyProfileResult =
  | { success: true; profile: CustomerProfile; message: string }
  | {
      success: false;
      error: string;
      fieldErrors?: ProfileFieldErrors;
    };
