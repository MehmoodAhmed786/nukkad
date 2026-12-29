
"use server";

import { requireAdmin } from "@/lib/admin/require-admin";

const PAGE_SIZE = 50;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AdminMutationResult = {
  success: boolean;
  error?: string;
  message?: string;
  inUse?: boolean;
};

type AdminCategoryInput = {
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
  isActive: boolean;
};

type SupabaseMutationError = {
  code?: string;
  message?: string;
};

function mapAdminMutationError(
  error: SupabaseMutationError,
  fallback: string,
): string {
  const message = error.message ?? "";
  const code = error.code ?? "";

  if (code === "28000" || /Authentication required/i.test(message)) {
    return "Authentication required.";
  }
  if (code === "42501" || /Admin access required/i.test(message)) {
    return "Admin access required.";
  }
  if (
    /already has that status|already exists|in use|is required|must be|must use|non-numeric|cannot delete|cannot|invalid|exceed|too long/i.test(
      message,
    )
  ) {
    return message;
  }
  if (code === "P0002" || /not found/i.test(message)) {
    return "Record not found or unavailable.";
  }

  return fallback;
}

function validateAdminCategoryInput(input: AdminCategoryInput) {
  if (!input || typeof input !== "object") {
    return { success: false as const, error: "Enter valid category details." };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    return { success: false as const, error: "Category name is required." };
  }
  if (name.length > 100) {
    return {
      success: false as const,
      error: "Category name must be 100 characters or fewer.",
    };
  }

  const slug =
    typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  if (!slug) {
    return { success: false as const, error: "Category slug is required." };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return {
      success: false as const,
      error: "Slug must use lowercase letters, numbers, and hyphens.",
    };
  }
  if (slug.length > 80) {
    return {
      success: false as const,
      error: "Category slug must be 80 characters or fewer.",
    };
  }

  const description =
    typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > 1000) {
    return {
      success: false as const,
      error: "Category description must be 1000 characters or fewer.",
    };
  }

  const icon = typeof input.icon === "string" ? input.icon.trim() : "";
  if (icon.length > 100) {
    return {
      success: false as const,
      error: "Category icon must be 100 characters or fewer.",
    };
  }

  if (typeof input.isActive !== "boolean") {
    return {
      success: false as const,
      error: "Choose whether the category is active or inactive.",
    };
  }

  return {
    success: true as const,
    values: {
      name,
      slug,
      description: description || null,
      icon: icon || null,
      isActive: input.isActive,
    },
  };
}

async function fetchTable(
  table: string,
  page = 0
) {
  try {
    const { supabase } = await requireAdmin();

    const { data, error, count } = await supabase
      .from(table)
      .select("*", { count: "exact" })
      .range(
        page * PAGE_SIZE,
        (page + 1) * PAGE_SIZE - 1
      );

    if (error) throw error;

    return {
      success: true,
      data: data ?? [],
      total: count ?? 0,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error
        ? error.message
        : "Request failed",
      data: [],
      total: 0,
    };
  }
}

const OVERVIEW_TABLES = [
  "profiles",
  "jobs",
  "applications",
  "professional_skills",
  "categories",
  "job_cancellation_requests",
] as const;

type OverviewTable = (typeof OVERVIEW_TABLES)[number];

type OverviewQueryError = {
  code: string | null;
  message: string;
  details: string | null;
  hint: string | null;
};

type AdminOverviewResult =
  | {
      success: true;
      stats: Record<OverviewTable, number | null>;
      failedTables: OverviewTable[];
    }
  | {
      success: false;
      error: string;
    };

function logAdminQueryError(scope: string, table: string, error: OverviewQueryError) {
  console.error(
    `[${scope}] Supabase query failed`,
    JSON.stringify({
      table,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    }),
  );
}

async function fetchPagedAdminRpc(
  listRpc: string,
  countRpc: string,
  page: number,
  tableLabel: string,
) {
  try {
    const { supabase } = await requireAdmin();
    const currentPage = Number.isInteger(page) && page > 0 ? page : 0;

    const [rowsResult, countResult] = await Promise.all([
      supabase.rpc(listRpc, {
        p_limit: PAGE_SIZE,
        p_offset: currentPage * PAGE_SIZE,
      }),
      supabase.rpc(countRpc),
    ]);

    if (rowsResult.error) {
      logAdminQueryError(`admin:${listRpc}`, tableLabel, {
        code: rowsResult.error.code ?? null,
        message: rowsResult.error.message ?? "Unknown Supabase error",
        details: rowsResult.error.details ?? null,
        hint: rowsResult.error.hint ?? null,
      });
      throw rowsResult.error;
    }

    if (countResult.error) {
      logAdminQueryError(`admin:${countRpc}`, tableLabel, {
        code: countResult.error.code ?? null,
        message: countResult.error.message ?? "Unknown Supabase error",
        details: countResult.error.details ?? null,
        hint: countResult.error.hint ?? null,
      });
      throw countResult.error;
    }

    const total =
      typeof countResult.data === "number"
        ? countResult.data
        : countResult.data === null || countResult.data === undefined
          ? 0
          : Number(countResult.data);

    return {
      success: true,
      data: rowsResult.data ?? [],
      total: Number.isFinite(total) ? total : 0,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Request failed",
      data: [],
      total: 0,
    };
  }
}

// Dashboard statistics
export async function getAdminOverview(): Promise<AdminOverviewResult> {
  try {
    const { supabase } = await requireAdmin();

    const results = await Promise.all(
      OVERVIEW_TABLES.map(async (table) => {
        try {
          if (table === "profiles") {
            const { data, error } = await supabase.rpc("admin_count_profiles");

            if (error) {
              const queryError: OverviewQueryError = {
                code: error.code ?? null,
                message: error.message ?? "Unknown Supabase error",
                details: error.details ?? null,
                hint: error.hint ?? null,
              };
              logAdminQueryError("getAdminOverview", table, queryError);
              return { table, count: null, failed: true as const };
            }

            const count =
              typeof data === "number"
                ? data
                : data === null || data === undefined
                  ? 0
                  : Number(data);

            if (!Number.isFinite(count)) {
              logAdminQueryError("getAdminOverview", table, {
                code: null,
                message: "admin_count_profiles returned a non-numeric count",
                details: null,
                hint: null,
              });
              return { table, count: null, failed: true as const };
            }

            return { table, count, failed: false as const };
          }

          const { count, error } = await supabase
            .from(table)
            .select("*", { count: "exact", head: true });

          if (error) {
            const queryError: OverviewQueryError = {
              code: error.code ?? null,
              message: error.message ?? "Unknown Supabase error",
              details: error.details ?? null,
              hint: error.hint ?? null,
            };
            logAdminQueryError("getAdminOverview", table, queryError);
            return { table, count: null, failed: true as const };
          }

          return { table, count: count ?? 0, failed: false as const };
        } catch (error) {
          const queryError: OverviewQueryError = {
            code: null,
            message: error instanceof Error ? error.message : "Unknown query exception",
            details: null,
            hint: null,
          };
          logAdminQueryError("getAdminOverview", table, queryError);
          return { table, count: null, failed: true as const };
        }
      })
    );

    const stats = {} as Record<OverviewTable, number | null>;
    const failedTables: OverviewTable[] = [];

    for (const result of results) {
      stats[result.table] = result.count;
      if (result.failed) failedTables.push(result.table);
    }

    return { success: true, stats, failedTables };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load dashboard statistics";

    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      console.error("[getAdminOverview] Admin authentication check failed", JSON.stringify({
        message,
      }));
      return { success: false, error: "Admin access required." };
    }

    console.error("[getAdminOverview] Unexpected failure", JSON.stringify({
      name: error instanceof Error ? error.name : typeof error,
      message,
    }));
    return { success: false, error: "Could not load dashboard statistics" };
  }
}

// User management
export async function getAdminUsers(page = 0) {
  try {
    const { supabase } = await requireAdmin();
    const currentPage = Number.isInteger(page) && page > 0 ? page : 0;

    const [profilesResult, countResult] = await Promise.all([
      supabase.rpc("admin_list_profiles", {
        p_limit: PAGE_SIZE,
        p_offset: currentPage * PAGE_SIZE,
      }),
      supabase.rpc("admin_count_profiles"),
    ]);

    if (profilesResult.error) {
      logAdminQueryError("getAdminUsers", "profiles", {
        code: profilesResult.error.code ?? null,
        message: profilesResult.error.message ?? "Unknown Supabase error",
        details: profilesResult.error.details ?? null,
        hint: profilesResult.error.hint ?? null,
      });
      throw profilesResult.error;
    }

    if (countResult.error) {
      logAdminQueryError("getAdminUsers", "profiles", {
        code: countResult.error.code ?? null,
        message: countResult.error.message ?? "Unknown Supabase error",
        details: countResult.error.details ?? null,
        hint: countResult.error.hint ?? null,
      });
      throw countResult.error;
    }

    const total =
      typeof countResult.data === "number"
        ? countResult.data
        : countResult.data === null || countResult.data === undefined
          ? 0
          : Number(countResult.data);

    return {
      success: true,
      data: profilesResult.data ?? [],
      total: Number.isFinite(total) ? total : 0,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Request failed",
      data: [],
      total: 0,
    };
  }
}

// Job management
export async function getAdminJobs(page = 0) {
  return fetchTable("jobs", page);
}

// Application management
export async function getAdminApplications(page = 0) {
  try {
    const { supabase } = await requireAdmin();
    const currentPage = Number.isInteger(page) && page > 0 ? page : 0;

    const [applicationsResult, countResult] = await Promise.all([
      supabase.rpc("admin_list_applications", {
        p_limit: PAGE_SIZE,
        p_offset: currentPage * PAGE_SIZE,
      }),
      supabase.rpc("admin_count_applications"),
    ]);

    if (applicationsResult.error) {
      logAdminQueryError("getAdminApplications", "applications", {
        code: applicationsResult.error.code ?? null,
        message: applicationsResult.error.message ?? "Unknown Supabase error",
        details: applicationsResult.error.details ?? null,
        hint: applicationsResult.error.hint ?? null,
      });
      throw applicationsResult.error;
    }

    if (countResult.error) {
      logAdminQueryError("getAdminApplications", "applications", {
        code: countResult.error.code ?? null,
        message: countResult.error.message ?? "Unknown Supabase error",
        details: countResult.error.details ?? null,
        hint: countResult.error.hint ?? null,
      });
      throw countResult.error;
    }

    const total =
      typeof countResult.data === "number"
        ? countResult.data
        : countResult.data === null || countResult.data === undefined
          ? 0
          : Number(countResult.data);

    return {
      success: true,
      data: applicationsResult.data ?? [],
      total: Number.isFinite(total) ? total : 0,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Request failed",
      data: [],
      total: 0,
    };
  }
}

// Skill verification management
export async function getAdminSkills(page = 0) {
  return fetchPagedAdminRpc(
    "admin_list_skills",
    "admin_count_skills",
    page,
    "professional_skills",
  );
}

// Category management
export async function getAdminCategories(page = 0) {
  return fetchPagedAdminRpc(
    "admin_list_categories",
    "admin_count_categories",
    page,
    "categories",
  );
}

// Cancellation management
export async function getAdminCancellations(page = 0) {
  return fetchPagedAdminRpc(
    "admin_list_cancellations",
    "admin_count_cancellations",
    page,
    "job_cancellation_requests",
  );
}

export async function decideCancellationAsAdmin(
  requestId: string,
  decision: "ACCEPTED" | "REJECTED",
): Promise<AdminMutationResult> {
  const cleanRequestId = typeof requestId === "string" ? requestId.trim() : "";
  if (!UUID_PATTERN.test(cleanRequestId)) {
    return {
      success: false,
      error: "Cancellation request not found or unavailable.",
    };
  }

  if (decision !== "ACCEPTED" && decision !== "REJECTED") {
    return { success: false, error: "Select a valid cancellation decision." };
  }

  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase.rpc(
      "admin_decide_cancellation_request",
      {
        p_request_id: cleanRequestId,
        p_decision: decision,
      },
    );

    if (error) {
      logAdminQueryError(
        "decideCancellationAsAdmin",
        "job_cancellation_requests",
        {
          code: error.code ?? null,
          message: error.message ?? "Unknown Supabase error",
          details: error.details ?? null,
          hint: error.hint ?? null,
        },
      );
      const errorMessage = error.message ?? "";
      if (/already been decided/i.test(errorMessage)) {
        return {
          success: false,
          error: "This cancellation request has already been decided.",
        };
      }
      return {
        success: false,
        error: mapAdminMutationError(
          error,
          "Could not update this cancellation request. Please try again.",
        ),
      };
    }

    if (!data) {
      return {
        success: false,
        error: "The cancellation update could not be confirmed. Please try again.",
      };
    }

    return {
      success: true,
      message:
        decision === "ACCEPTED"
          ? "Cancellation request approved and the job was cancelled."
          : "Cancellation request rejected.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }
    console.error("[decideCancellationAsAdmin] Unexpected failure", {
      message: message || "Unknown error",
    });
    return {
      success: false,
      error: "Could not update this cancellation request. Please try again.",
    };
  }
}

// Verify a professional's skill
export async function verifyProfessionalSkill(skillId: string) {
  return decideProfessionalSkill(skillId, "VERIFIED", null);
}

export async function decideProfessionalSkill(
  skillId: string,
  decision: "VERIFIED" | "REJECTED",
  notes?: string | null,
): Promise<AdminMutationResult> {
  try {
    const { supabase } = await requireAdmin();
    const cleanSkillId = typeof skillId === "string" ? skillId.trim() : "";

    if (!UUID_PATTERN.test(cleanSkillId)) {
      return {
        success: false,
        error: "Skill request not found or unavailable.",
      };
    }

    if (decision !== "VERIFIED" && decision !== "REJECTED") {
      return { success: false, error: "Select a valid verification decision." };
    }

    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return { success: false, error: "Enter a valid verification note." };
    }

    const cleanNotes =
      typeof notes === "string" ? notes.trim() || null : null;

    if (cleanNotes && cleanNotes.length > 500) {
      return {
        success: false,
        error: "Admin notes must be 500 characters or fewer.",
      };
    }

    const { data, error } = await supabase.rpc(
      "admin_decide_professional_skill",
      {
        p_skill_id: cleanSkillId,
        p_new_status: decision,
        p_admin_notes: cleanNotes,
      },
    );

    if (error) {
      logAdminQueryError("decideProfessionalSkill", "professional_skills", {
        code: error.code ?? null,
        message: error.message ?? "Unknown Supabase error",
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      return {
        success: false,
        error: mapAdminMutationError(
          error,
          "Could not update this skill. Please try again.",
        ),
      };
    }

    if (!data) {
      return {
        success: false,
        error: "The skill update could not be confirmed. Please try again.",
      };
    }

    return {
      success: true,
      message:
        decision === "VERIFIED"
          ? "Skill approved successfully."
          : "Skill rejected successfully.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }
    console.error("[decideProfessionalSkill] Unexpected failure", {
      message: message || "Unknown error",
    });
    return {
      success: false,
      error: "Could not update this skill. Please try again.",
    };
  }
}

export async function createAdminCategory(
  input: AdminCategoryInput,
): Promise<AdminMutationResult> {
  const validation = validateAdminCategoryInput(input);
  if (!validation.success) {
    return { success: false, error: validation.error };
  }

  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("admin_create_category", {
      p_name: validation.values.name,
      p_slug: validation.values.slug,
      p_description: validation.values.description,
      p_icon: validation.values.icon,
      p_is_active: validation.values.isActive,
    });

    if (error) {
      logAdminQueryError("createAdminCategory", "categories", {
        code: error.code ?? null,
        message: error.message ?? "Unknown Supabase error",
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      return {
        success: false,
        error: mapAdminMutationError(
          error,
          "Could not create this category. Please try again.",
        ),
      };
    }

    return { success: true, message: "Category created successfully." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }
    console.error("[createAdminCategory] Unexpected failure", {
      message: message || "Unknown error",
    });
    return {
      success: false,
      error: "Could not create this category. Please try again.",
    };
  }
}

export async function updateAdminCategory(
  categoryId: string,
  input: AdminCategoryInput,
): Promise<AdminMutationResult> {
  const cleanCategoryId =
    typeof categoryId === "string" ? categoryId.trim() : "";
  if (!UUID_PATTERN.test(cleanCategoryId)) {
    return { success: false, error: "Category not found or unavailable." };
  }

  const validation = validateAdminCategoryInput(input);
  if (!validation.success) {
    return { success: false, error: validation.error };
  }

  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("admin_update_category", {
      p_category_id: cleanCategoryId,
      p_name: validation.values.name,
      p_slug: validation.values.slug,
      p_description: validation.values.description,
      p_icon: validation.values.icon,
      p_is_active: validation.values.isActive,
    });

    if (error) {
      logAdminQueryError("updateAdminCategory", "categories", {
        code: error.code ?? null,
        message: error.message ?? "Unknown Supabase error",
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      return {
        success: false,
        error: mapAdminMutationError(
          error,
          "Could not update this category. Please try again.",
        ),
      };
    }

    return { success: true, message: "Category updated successfully." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }
    console.error("[updateAdminCategory] Unexpected failure", {
      message: message || "Unknown error",
    });
    return {
      success: false,
      error: "Could not update this category. Please try again.",
    };
  }
}

export async function setAdminCategoryActive(
  categoryId: string,
  isActive: boolean,
): Promise<AdminMutationResult> {
  const cleanCategoryId =
    typeof categoryId === "string" ? categoryId.trim() : "";
  if (!UUID_PATTERN.test(cleanCategoryId)) {
    return { success: false, error: "Category not found or unavailable." };
  }
  if (typeof isActive !== "boolean") {
    return {
      success: false,
      error: "Choose whether the category is active or inactive.",
    };
  }

  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("admin_set_category_active", {
      p_category_id: cleanCategoryId,
      p_is_active: isActive,
    });

    if (error) {
      logAdminQueryError("setAdminCategoryActive", "categories", {
        code: error.code ?? null,
        message: error.message ?? "Unknown Supabase error",
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      return {
        success: false,
        error: mapAdminMutationError(
          error,
          "Could not update this category. Please try again.",
        ),
      };
    }

    return {
      success: true,
      message: isActive
        ? "Category activated successfully."
        : "Category deactivated successfully.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }
    console.error("[setAdminCategoryActive] Unexpected failure", {
      message: message || "Unknown error",
    });
    return {
      success: false,
      error: "Could not update this category. Please try again.",
    };
  }
}

export async function deleteAdminCategory(
  categoryId: string,
): Promise<AdminMutationResult> {
  const cleanCategoryId =
    typeof categoryId === "string" ? categoryId.trim() : "";
  if (!UUID_PATTERN.test(cleanCategoryId)) {
    return { success: false, error: "Category not found or unavailable." };
  }

  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("admin_delete_category", {
      p_category_id: cleanCategoryId,
    });

    if (error) {
      logAdminQueryError("deleteAdminCategory", "categories", {
        code: error.code ?? null,
        message: error.message ?? "Unknown Supabase error",
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      const mapped = mapAdminMutationError(
        error,
        "Could not delete this category. Please try again.",
      );
      return {
        success: false,
        error: mapped,
        inUse: /in use/i.test(error.message ?? "") || error.code === "23503",
      };
    }

    return { success: true, message: "Category deleted successfully." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Unauthorized|Forbidden|Admin access required/i.test(message)) {
      return { success: false, error: "Admin access required." };
    }
    console.error("[deleteAdminCategory] Unexpected failure", {
      message: message || "Unknown error",
    });
    return {
      success: false,
      error: "Could not delete this category. Please try again.",
    };
  }
}
