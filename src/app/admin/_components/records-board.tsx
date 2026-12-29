"use client";

import {
  useMemo,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  createAdminCategory,
  decideCancellationAsAdmin,
  decideProfessionalSkill,
  deleteAdminCategory,
  getAdminApplications,
  getAdminCancellations,
  getAdminCategories,
  getAdminJobs,
  getAdminSkills,
  getAdminUsers,
  setAdminCategoryActive,
  updateAdminCategory,
} from "@/lib/actions/admin";
import styles from "../admin.module.css";

export type AdminRecord = Record<string, unknown>;
export type AdminRecordKind =
  | "users"
  | "jobs"
  | "applications"
  | "skills"
  | "categories"
  | "cancellations";

type AdminFetchResult =
  | { success: true; data: AdminRecord[]; total: number }
  | { success: false; error: string; data?: AdminRecord[]; total?: number };

const PAGE_SIZE = 50;

async function fetchAdminPage(
  kind: AdminRecordKind,
  page: number,
): Promise<AdminFetchResult> {
  const result =
    kind === "users"
      ? await getAdminUsers(page)
      : kind === "jobs"
        ? await getAdminJobs(page)
        : kind === "applications"
          ? await getAdminApplications(page)
          : kind === "skills"
            ? await getAdminSkills(page)
            : kind === "categories"
              ? await getAdminCategories(page)
              : await getAdminCancellations(page);

  return result as AdminFetchResult;
}

function text(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function rawText(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function shortId(value: unknown) {
  const raw = rawText(value);
  if (!raw) return "—";
  return raw.length > 14 ? `${raw.slice(0, 8)}…${raw.slice(-4)}` : raw;
}

function formatDate(value: unknown) {
  const raw = rawText(value);
  if (!raw) return "—";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatAmount(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return text(value);
  return new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(number);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

function statusTone(value: unknown): "neutral" | "positive" | "warning" | "danger" | "info" {
  const status = rawText(value).toUpperCase();
  if (["ACTIVE", "VERIFIED", "COMPLETED", "PAID", "ACCEPTED", "APPROVED", "RESOLVED"].includes(status)) return "positive";
  if (["PENDING", "OPEN", "IN_PROGRESS", "ASSIGNED", "REQUESTED"].includes(status)) return "warning";
  if (["REJECTED", "CANCELLED", "FAILED", "REVOKED", "SUSPENDED", "DISPUTED"].includes(status)) return "danger";
  if (["REFUNDED", "WITHDRAWN"].includes(status)) return "info";
  return "neutral";
}

function StatusBadge({ value }: { value: unknown }) {
  const label = rawText(value)
    ? rawText(value).replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
    : "Unknown";
  const tone = statusTone(value);
  return (
    <span className={`${styles.badge} ${styles[tone]}`}>{label}</span>
  );
}

type ColumnDef = {
  label: string;
  render: (record: AdminRecord) => ReactNode;
};

type RecordTableActions = {
  busySkillId: string | null;
  onSkillDecision: (
    record: AdminRecord,
    decision: "VERIFIED" | "REJECTED",
  ) => void;
  busyCategoryId: string | null;
  onEditCategory: (record: AdminRecord) => void;
  onDeleteCategory: (record: AdminRecord) => void;
  onToggleCategory: (record: AdminRecord) => void;
  busyCancellationId: string | null;
  onCancellationDecision: (
    record: AdminRecord,
    decision: "ACCEPTED" | "REJECTED",
  ) => void;
};

function getColumns(
  kind: AdminRecordKind,
  actions: RecordTableActions,
): ColumnDef[] {
  if (kind === "users") {
    return [
      {
        label: "User",
        render: (r) => (
          <>
            <span className={styles.cellStrong}>{text(r.full_name)}</span>
            <span className={styles.cellMuted}>{text(r.email ?? r.phone)}</span>
          </>
        ),
      },
      {
        label: "Location",
        render: (r) => {
          const location = [rawText(r.area), rawText(r.city)].filter(Boolean).join(", ");
          return location || "—";
        },
      },
      { label: "Phone", render: (r) => text(r.phone) },
      { label: "Joined", render: (r) => formatDate(r.created_at) },
      {
        label: "ID",
        render: (r) => <span className={styles.idCell} title={rawText(r.id)}>{shortId(r.id)}</span>,
      },
    ];
  }

  if (kind === "jobs") {
    return [
      {
        label: "Job",
        render: (r) => (
          <>
            <span className={styles.cellStrong}>{text(r.title)}</span>
            <span className={styles.cellMuted}>{text(r.type)}</span>
          </>
        ),
      },
      { label: "Status", render: (r) => <StatusBadge value={r.status} /> },
      {
        label: "Location",
        render: (r) => {
          const location = [rawText(r.area), rawText(r.city)].filter(Boolean).join(", ");
          return location || "—";
        },
      },
      {
        label: "Budget",
        render: (r) => {
          const min = r.budget_min;
          const max = r.budget_max;
          if (min == null && max == null) return "—";
          const currency = rawText(r.currency) ? `${rawText(r.currency)} ` : "";
          if (min != null && max != null) {
            return `${currency}${formatAmount(min)} – ${formatAmount(max)}`;
          }
          return `${currency}${formatAmount(min ?? max)}`;
        },
      },
      { label: "Created", render: (r) => formatDate(r.created_at) },
      {
        label: "ID",
        render: (r) => <span className={styles.idCell} title={rawText(r.id)}>{shortId(r.id)}</span>,
      },
    ];
  }

  if (kind === "applications") {
    return [
      {
        label: "Job",
        render: (r) => (
          <span className={styles.cellStrong}>
            {rawText(r.job_title).trim() || "Unknown Job"}
          </span>
        ),
      },
      {
        label: "Professional",
        render: (r) => (
          <span className={styles.cellStrong}>
            {rawText(r.professional_name).trim() || "Unknown User"}
          </span>
        ),
      },
      {
        label: "Customer",
        render: (r) => (
          <span className={styles.cellStrong}>
            {rawText(r.customer_name).trim() || "Unknown User"}
          </span>
        ),
      },
      {
        label: "Proposed price",
        render: (r) => (
          <span className={styles.cellStrong}>{formatAmount(r.proposed_price)}</span>
        ),
      },
      { label: "Status", render: (r) => <StatusBadge value={r.status} /> },
      {
        label: "Message",
        render: (r) => {
          const message = rawText(r.message);
          return message ? (
            <span className={styles.messageCell}>{message}</span>
          ) : (
            "—"
          );
        },
      },
      { label: "Created", render: (r) => formatDate(r.created_at) },
    ];
  }

  if (kind === "skills") {
    return [
      {
        label: "Professional",
        render: (r) => (
          <span className={styles.cellStrong}>
            {rawText(r.professional_name).trim() || "Unknown User"}
          </span>
        ),
      },
      {
        label: "Skill",
        render: (r) => {
          const name = rawText(r.skill_name).trim() || "Unknown Skill";
          const slug = rawText(r.skill_slug).trim();
          const description = rawText(r.skill_description).trim();
          return (
            <>
              <span className={styles.cellStrong}>{name}</span>
              {slug && <span className={styles.cellMuted}>{slug}</span>}
              {description && (
                <span className={styles.cellMuted} title={description}>
                  {description.length > 100
                    ? `${description.slice(0, 100)}…`
                    : description}
                </span>
              )}
            </>
          );
        },
      },
      {
        label: "Category",
        render: (r) => (
          <span>{rawText(r.category_name).trim() || "Unknown Category"}</span>
        ),
      },
      { label: "Status", render: (r) => <StatusBadge value={r.status} /> },
      { label: "Admin notes", render: (r) => text(r.admin_notes) },
      { label: "Submitted", render: (r) => formatDate(r.created_at) },
      { label: "Verified", render: (r) => formatDate(r.verified_at) },
      {
        label: "Action",
        render: (r) => {
          const id = rawText(r.id);
          const status = rawText(r.status).toUpperCase();
          if (!id) {
            return <span className={styles.cellMuted}>Unavailable</span>;
          }
          const busy = actions.busySkillId === id;
          return (
            <div className={styles.rowActions}>
              {status !== "VERIFIED" && (
                <button
                  className={`${styles.actionButton} ${styles.actionApprove}`}
                  type="button"
                  disabled={actions.busySkillId !== null}
                  onClick={() => actions.onSkillDecision(r, "VERIFIED")}
                >
                  {busy ? (
                    <LoaderCircle
                      className={styles.spinner}
                      size={13}
                      aria-hidden="true"
                    />
                  ) : (
                    <BadgeCheck size={13} aria-hidden="true" />
                  )}
                  {busy ? "Saving…" : "Approve"}
                </button>
              )}
              {status !== "REJECTED" && (
                <button
                  className={`${styles.actionButton} ${styles.actionReject}`}
                  type="button"
                  disabled={actions.busySkillId !== null}
                  onClick={() => actions.onSkillDecision(r, "REJECTED")}
                >
                  <Ban size={13} aria-hidden="true" />
                  Reject
                </button>
              )}
            </div>
          );
        },
      },
    ];
  }

  if (kind === "categories") {
    return [
      {
        label: "Category",
        render: (r) => (
          <>
            <span className={styles.cellStrong}>
              {rawText(r.name).trim() || "Unknown Category"}
            </span>
            <span className={styles.cellMuted}>{text(r.slug)}</span>
          </>
        ),
      },
      {
        label: "Description",
        render: (r) => {
          const description = rawText(r.description).trim();
          return description ? (
            <span className={styles.messageCell}>{description}</span>
          ) : (
            "—"
          );
        },
      },
      {
        label: "Image / icon",
        render: (r) => {
          const icon = rawText(r.icon).trim();
          return icon ? (
            <span className={styles.categoryIcon}>{icon}</span>
          ) : (
            <span className={styles.cellMuted}>No icon available</span>
          );
        },
      },
      { label: "Status", render: (r) => (r.is_active === false ? <StatusBadge value="INACTIVE" /> : <StatusBadge value="ACTIVE" />) },
      { label: "Created", render: (r) => formatDate(r.created_at) },
      {
        label: "Actions",
        render: (r) => {
          const id = rawText(r.id);
          const active = r.is_active !== false;
          const busy = actions.busyCategoryId === id;
          if (!id) {
            return <span className={styles.cellMuted}>Unavailable</span>;
          }
          return (
            <div className={styles.rowActions}>
              <button
                className={styles.actionButton}
                type="button"
                disabled={actions.busyCategoryId !== null}
                onClick={() => actions.onEditCategory(r)}
              >
                <Pencil size={13} aria-hidden="true" />
                Edit
              </button>
              <button
                className={styles.actionButton}
                type="button"
                disabled={actions.busyCategoryId !== null}
                onClick={() => actions.onToggleCategory(r)}
              >
                {busy ? (
                  <LoaderCircle
                    className={styles.spinner}
                    size={13}
                    aria-hidden="true"
                  />
                ) : (
                  <Power size={13} aria-hidden="true" />
                )}
                {busy ? "Saving…" : active ? "Deactivate" : "Activate"}
              </button>
              <button
                className={`${styles.actionButton} ${styles.actionReject}`}
                type="button"
                disabled={actions.busyCategoryId !== null}
                onClick={() => actions.onDeleteCategory(r)}
              >
                <Trash2 size={13} aria-hidden="true" />
                Delete
              </button>
            </div>
          );
        },
      },
    ];
  }

  return [
    {
      label: "Job",
      render: (r) => (
        <span className={styles.cellStrong}>
          {rawText(r.job_title).trim() || "Unknown Job"}
        </span>
      ),
    },
    {
      label: "Customer",
      render: (r) => (
        <span className={styles.cellStrong}>
          {rawText(r.customer_name).trim() || "Unknown User"}
        </span>
      ),
    },
    {
      label: "Professional",
      render: (r) => (
        <span className={styles.cellStrong}>
          {rawText(r.professional_name).trim() || "Unknown User"}
        </span>
      ),
    },
    {
      label: "Requested by",
      render: (r) => {
        const name = rawText(r.requested_by_name).trim() || "Unknown User";
        const role = rawText(r.requested_by_role).trim();
        return (
          <>
            <span className={styles.cellStrong}>{name}</span>
            {role && <span className={styles.cellMuted}>{role}</span>}
          </>
        );
      },
    },
    {
      label: "Reason",
      render: (r) => {
        const reason = rawText(r.reason).trim();
        return reason ? (
          <span className={styles.messageCell}>{reason}</span>
        ) : (
          "—"
        );
      },
    },
    { label: "Status", render: (r) => <StatusBadge value={r.status} /> },
    { label: "Requested", render: (r) => formatDate(r.created_at) },
    { label: "Responded", render: (r) => formatDate(r.responded_at) },
    {
      label: "Actions",
      render: (r) => {
        const id = rawText(r.id);
        const status = rawText(r.status).toUpperCase();
        if (!id) {
          return <span className={styles.cellMuted}>Unavailable</span>;
        }
        if (status !== "PENDING") {
          return <span className={styles.cellMuted}>Decision recorded</span>;
        }
        const busy = actions.busyCancellationId === id;
        return (
          <div className={styles.rowActions}>
            <button
              className={`${styles.actionButton} ${styles.actionApprove}`}
              type="button"
              disabled={actions.busyCancellationId !== null}
              onClick={() => actions.onCancellationDecision(r, "ACCEPTED")}
            >
              {busy ? (
                <LoaderCircle
                  className={styles.spinner}
                  size={13}
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2 size={13} aria-hidden="true" />
              )}
              {busy ? "Saving…" : "Approve"}
            </button>
            <button
              className={`${styles.actionButton} ${styles.actionReject}`}
              type="button"
              disabled={actions.busyCancellationId !== null}
              onClick={() => actions.onCancellationDecision(r, "REJECTED")}
            >
              <Ban size={13} aria-hidden="true" />
              Reject
            </button>
          </div>
        );
      },
    },
  ];
}

type RecordsBoardProps = {
  kind: AdminRecordKind;
  initialRows: AdminRecord[];
  initialTotal: number;
  initialError?: string | null;
};

export default function RecordsBoard({
  kind,
  initialRows,
  initialTotal,
  initialError = null,
}: RecordsBoardProps) {
  const router = useRouter();
  const [rows, setRows] = useState<AdminRecord[]>(initialRows);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(initialError);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [notice, setNotice] = useState<{ success: boolean; message: string } | null>(null);
  const [skillBusyId, setSkillBusyId] = useState<string | null>(null);
  const [categoryBusyId, setCategoryBusyId] = useState<string | null>(null);
  const [cancellationBusyId, setCancellationBusyId] = useState<string | null>(null);
  const [skillModal, setSkillModal] = useState<{
    record: AdminRecord;
    decision: "VERIFIED" | "REJECTED";
  } | null>(null);
  const [cancellationModal, setCancellationModal] = useState<{
    record: AdminRecord;
    decision: "ACCEPTED" | "REJECTED";
  } | null>(null);
  const [skillNote, setSkillNote] = useState("");
  const [categoryModal, setCategoryModal] = useState<
    | { mode: "create" }
    | { mode: "edit"; record: AdminRecord }
    | { mode: "delete"; record: AdminRecord }
    | null
  >(null);
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    slug: "",
    description: "",
    icon: "",
    isActive: true,
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [deleteInUse, setDeleteInUse] = useState(false);
  const [isPending, startTransition] = useTransition();

  const statuses = useMemo(() => {
    if (kind === "categories") return ["ALL", "ACTIVE", "INACTIVE"];
    const values = new Set<string>();
    for (const row of rows) {
      const status = rawText(row.status).toUpperCase();
      if (status) values.add(status);
    }
    return ["ALL", ...Array.from(values).sort()];
  }, [rows, kind]);

  const visibleRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "ALL") {
        const rowStatus = kind === "categories"
          ? (row.is_active === false ? "INACTIVE" : "ACTIVE")
          : rawText(row.status).toUpperCase();
        if (rowStatus !== statusFilter) return false;
      }
      if (!term) return true;
      return Object.values(row)
        .map(rawText)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [rows, query, statusFilter, kind]);

  async function reloadCurrentRows(targetKind: AdminRecordKind, targetPage: number) {
    const refreshed = await fetchAdminPage(targetKind, targetPage);
    if (refreshed.success) {
      setRows(refreshed.data ?? []);
      setTotal(refreshed.total ?? 0);
      return true;
    }
    return false;
  }

  function goToPage(nextPage: number) {
    setNotice(null);
    startTransition(async () => {
      try {
        const result = await fetchAdminPage(kind, nextPage);
        if (!result.success) {
          setError(result.error || "Could not load records.");
          return;
        }
        setRows(result.data ?? []);
        setTotal(result.total ?? 0);
        setPage(nextPage);
        setError(null);
        setQuery("");
        setStatusFilter("ALL");
      } catch {
        setError("Could not load records. Please try again.");
      }
    });
  }

  function retry() {
    goToPage(page);
  }

  function openSkillDecision(
    record: AdminRecord,
    decision: "VERIFIED" | "REJECTED",
  ) {
    setModalError(null);
    setSkillNote("");
    setSkillModal({ record, decision });
  }

  function handleSkillDecisionConfirm() {
    if (!skillModal || skillBusyId !== null) return;
    const skillId = rawText(skillModal.record.id);
    if (!skillId) {
      setModalError("Skill request not found or unavailable.");
      return;
    }

    const decision = skillModal.decision;
    const cleanNote = skillNote.trim() || null;
    setModalError(null);
    setSkillBusyId(skillId);

    startTransition(async () => {
      try {
        const result = await decideProfessionalSkill(
          skillId,
          decision,
          cleanNote,
        );
        if (!result.success) {
          setModalError(result.error || "Could not update this skill.");
          return;
        }

        const refreshed = await reloadCurrentRows("skills", page);
        if (!refreshed) {
          setRows((current) =>
            current.map((row) =>
              rawText(row.id) === skillId
                ? {
                    ...row,
                    status: decision,
                    admin_notes: cleanNote,
                    verified_at: new Date().toISOString(),
                  }
                : row,
            ),
          );
        }

        setSkillModal(null);
        setSkillNote("");
        setNotice({
          success: true,
          message: result.message || "Skill updated successfully.",
        });
        router.refresh();
      } catch {
        setModalError("Could not update this skill. Please try again.");
      } finally {
        setSkillBusyId(null);
      }
    });
  }

  function openCancellationDecision(
    record: AdminRecord,
    decision: "ACCEPTED" | "REJECTED",
  ) {
    setModalError(null);
    setCancellationModal({ record, decision });
  }

  function handleCancellationConfirm() {
    if (!cancellationModal || cancellationBusyId !== null) return;
    const requestId = rawText(cancellationModal.record.id);
    if (!requestId) {
      setModalError("Cancellation request not found or unavailable.");
      return;
    }

    const decision = cancellationModal.decision;
    setModalError(null);
    setCancellationBusyId(requestId);

    startTransition(async () => {
      try {
        const result = await decideCancellationAsAdmin(requestId, decision);
        if (!result.success) {
          setModalError(
            result.error || "Could not update this cancellation request.",
          );
          return;
        }

        await reloadCurrentRows("cancellations", page);
        setCancellationModal(null);
        setNotice({
          success: true,
          message: result.message || "Cancellation request updated.",
        });
        router.refresh();
      } catch {
        setModalError(
          "Could not update this cancellation request. Please try again.",
        );
      } finally {
        setCancellationBusyId(null);
      }
    });
  }

  function openCreateCategory() {
    setModalError(null);
    setDeleteInUse(false);
    setSlugTouched(false);
    setCategoryForm({
      name: "",
      slug: "",
      description: "",
      icon: "",
      isActive: true,
    });
    setCategoryModal({ mode: "create" });
  }

  function openEditCategory(record: AdminRecord) {
    setModalError(null);
    setDeleteInUse(false);
    setSlugTouched(true);
    setCategoryForm({
      name: rawText(record.name),
      slug: rawText(record.slug),
      description: rawText(record.description),
      icon: rawText(record.icon),
      isActive: record.is_active !== false,
    });
    setCategoryModal({ mode: "edit", record });
  }

  function openDeleteCategory(record: AdminRecord) {
    setModalError(null);
    setDeleteInUse(false);
    setCategoryModal({ mode: "delete", record });
  }

  function closeCategoryModal() {
    if (categoryBusyId !== null) return;
    setCategoryModal(null);
    setModalError(null);
    setDeleteInUse(false);
  }

  function handleCategoryNameChange(value: string) {
    setCategoryForm((current) => ({
      ...current,
      name: value,
      slug: slugTouched ? current.slug : slugify(value),
    }));
  }

  function handleCategorySlugChange(value: string) {
    setSlugTouched(true);
    setCategoryForm((current) => ({ ...current, slug: value }));
  }

  function handleCategoryFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !categoryModal ||
      categoryModal.mode === "delete" ||
      categoryBusyId !== null ||
      isPending
    ) {
      return;
    }

    const name = categoryForm.name.trim();
    const slug = categoryForm.slug.trim().toLowerCase();

    if (!name) {
      setModalError("Category name is required.");
      return;
    }
    if (!slug) {
      setModalError("Category slug is required.");
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setModalError(
        "Slug must use lowercase letters, numbers, and hyphens.",
      );
      return;
    }

    const editingId =
      categoryModal.mode === "edit"
        ? rawText(categoryModal.record.id)
        : "";
    if (categoryModal.mode === "edit" && !editingId) {
      setModalError("Category not found or unavailable.");
      return;
    }

    const payload = {
      name,
      slug,
      description: categoryForm.description.trim() || null,
      icon: categoryForm.icon.trim() || null,
      isActive: categoryForm.isActive,
    };
    const mode = categoryModal.mode;

    setModalError(null);
    setCategoryBusyId(mode === "edit" ? editingId : "new");

    startTransition(async () => {
      try {
        const result =
          mode === "edit"
            ? await updateAdminCategory(editingId, payload)
            : await createAdminCategory(payload);

        if (!result.success) {
          setModalError(result.error || "Could not save this category.");
          return;
        }

        await reloadCurrentRows("categories", page);
        setCategoryModal(null);
        setNotice({
          success: true,
          message:
            result.message ||
            (mode === "edit"
              ? "Category updated successfully."
              : "Category created successfully."),
        });
        router.refresh();
      } catch {
        setModalError("Could not save this category. Please try again.");
      } finally {
        setCategoryBusyId(null);
      }
    });
  }

  function handleToggleCategory(record: AdminRecord) {
    const categoryId = rawText(record.id);
    if (!categoryId || categoryBusyId !== null) return;
    const nextActive = record.is_active === false;

    setNotice(null);
    setCategoryBusyId(categoryId);

    startTransition(async () => {
      try {
        const result = await setAdminCategoryActive(categoryId, nextActive);
        if (!result.success) {
          setNotice({
            success: false,
            message: result.error || "Could not update this category.",
          });
          return;
        }

        const refreshed = await reloadCurrentRows("categories", page);
        if (!refreshed) {
          setRows((current) =>
            current.map((row) =>
              rawText(row.id) === categoryId
                ? { ...row, is_active: nextActive }
                : row,
            ),
          );
        }
        setNotice({
          success: true,
          message:
            result.message ||
            (nextActive
              ? "Category activated successfully."
              : "Category deactivated successfully."),
        });
        router.refresh();
      } catch {
        setNotice({
          success: false,
          message: "Could not update this category. Please try again.",
        });
      } finally {
        setCategoryBusyId(null);
      }
    });
  }

  function handleDeleteCategoryConfirm() {
    if (
      !categoryModal ||
      categoryModal.mode !== "delete" ||
      categoryBusyId !== null ||
      isPending
    ) {
      return;
    }

    const categoryId = rawText(categoryModal.record.id);
    if (!categoryId) {
      setModalError("Category not found or unavailable.");
      return;
    }

    setModalError(null);
    setDeleteInUse(false);
    setCategoryBusyId(categoryId);

    startTransition(async () => {
      try {
        const result = await deleteAdminCategory(categoryId);
        if (!result.success) {
          setModalError(result.error || "Could not delete this category.");
          if (result.inUse) setDeleteInUse(true);
          return;
        }

        await reloadCurrentRows("categories", page);
        setCategoryModal(null);
        setNotice({
          success: true,
          message: result.message || "Category deleted successfully.",
        });
        router.refresh();
      } catch {
        setModalError("Could not delete this category. Please try again.");
      } finally {
        setCategoryBusyId(null);
      }
    });
  }

  function handleDeactivateInstead() {
    if (
      !categoryModal ||
      categoryModal.mode !== "delete" ||
      categoryBusyId !== null ||
      isPending
    ) {
      return;
    }

    const categoryId = rawText(categoryModal.record.id);
    if (!categoryId) {
      setModalError("Category not found or unavailable.");
      return;
    }

    setModalError(null);
    setCategoryBusyId(categoryId);

    startTransition(async () => {
      try {
        const result = await setAdminCategoryActive(categoryId, false);
        if (!result.success) {
          setModalError(result.error || "Could not deactivate this category.");
          return;
        }

        await reloadCurrentRows("categories", page);
        setCategoryModal(null);
        setNotice({
          success: true,
          message: "Category deactivated instead of deleted.",
        });
        router.refresh();
      } catch {
        setModalError("Could not deactivate this category. Please try again.");
      } finally {
        setCategoryBusyId(null);
      }
    });
  }

  const columns = getColumns(kind, {
    busySkillId: skillBusyId,
    onSkillDecision: openSkillDecision,
    busyCategoryId: categoryBusyId,
    onEditCategory: openEditCategory,
    onDeleteCategory: openDeleteCategory,
    onToggleCategory: handleToggleCategory,
    busyCancellationId: cancellationBusyId,
    onCancellationDecision: openCancellationDecision,
  });

  const start = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const end = Math.min((page + 1) * PAGE_SIZE, total);
  const hasNext = (page + 1) * PAGE_SIZE < total;

  return (
    <>
    <section className={styles.panel} aria-label="Records">
      {notice && (
        <p
          className={`${styles.message} ${notice.success ? styles.messageSuccess : styles.messageError}`}
          role={notice.success ? "status" : "alert"}
        >
          {notice.success ? (
            <CheckCircle2 size={15} aria-hidden="true" />
          ) : (
            <AlertCircle size={15} aria-hidden="true" />
          )}
          <span>{notice.message}</span>
        </p>
      )}

      {error ? (
        <div className={styles.errorState} role="alert">
          <AlertCircle size={24} />
          <h3>We couldn&apos;t load these records.</h3>
          <p>{error}</p>
          <button
            className={`${styles.button} ${styles.buttonSecondary}`}
            type="button"
            onClick={retry}
            disabled={isPending}
          >
            {isPending ? (
              <LoaderCircle className={styles.spinner} size={14} />
            ) : (
              <RefreshCw size={14} />
            )}
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search className={styles.searchIcon} size={15} aria-hidden="true" />
              <input
                className={styles.search}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search records on this page"
                aria-label="Search records on this page"
              />
              {query && (
                <button
                  className={styles.clearButton}
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {statuses.length > 1 && (
              <div className={styles.filterGroup} aria-label="Filter by status">
                {statuses.map((status) => (
                  <button
                    key={status}
                    className={`${styles.filterButton} ${statusFilter === status ? styles.filterActive : ""}`}
                    type="button"
                    aria-pressed={statusFilter === status}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status === "ALL"
                      ? "All"
                      : status.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}
                  </button>
                ))}
              </div>
            )}

            {kind === "categories" && (
              <button
                className={styles.button}
                type="button"
                onClick={() => openCreateCategory()}
                aria-haspopup="dialog"
                disabled={isPending}
              >
                <Plus size={14} aria-hidden="true" />
                Add Category
              </button>
            )}

            <span className={styles.countText}>
              Showing {visibleRows.length} loaded record{visibleRows.length === 1 ? "" : "s"}
            </span>
          </div>

          {rows.length === 0 ? (
            <div className={styles.emptyState}>
              <BadgeCheck size={24} />
              <h3>No records found.</h3>
              <p>
                There are no records in this table yet, or the current Admin
                account has no rows available to read.
              </p>
            </div>
          ) : visibleRows.length === 0 ? (
            <div className={styles.emptyState}>
              <Search size={24} />
              <h3>No records match your filters.</h3>
              <p>Try a different search term, status, or clear the filters.</p>
              <button
                className={`${styles.button} ${styles.buttonSecondary}`}
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("ALL");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <th key={column.label} scope="col">
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row, index) => (
                    <tr key={rawText(row.id) || `${page}-${index}`}>
                      {columns.map((column) => (
                        <td key={column.label}>{column.render(row)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className={styles.pagination}>
            <span className={styles.pageInfo}>
              {total > 0
                ? `Page ${page + 1} · Showing ${start}–${end} of ${total} total records`
                : "No records available"}
              {` · Search and status filters apply to the ${rows.length} record${rows.length === 1 ? "" : "s"} loaded on this page.`}
            </span>
            <div className={styles.paginationButtons}>
              <button
                className={`${styles.button} ${styles.buttonSecondary}`}
                type="button"
                onClick={() => goToPage(page - 1)}
                disabled={page === 0 || isPending}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                className={`${styles.button} ${styles.buttonSecondary}`}
                type="button"
                onClick={() => goToPage(page + 1)}
                disabled={!hasNext || isPending}
              >
                {isPending && skillBusyId === null && categoryBusyId === null ? (
                  <LoaderCircle className={styles.spinner} size={14} />
                ) : (
                  <ChevronRight size={14} />
                )}
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>

    {typeof document !== "undefined" &&
      (skillModal || categoryModal || cancellationModal) &&
      createPortal(
        <>
    {skillModal && (
      <div className={styles.modalBackdrop}>
        <div
          className={styles.modal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="skill-decision-modal-title"
        >
          <div className={styles.modalHeader}>
            <div>
              <p className={styles.eyebrow}>Skill verification</p>
              <h2 className={styles.modalTitle} id="skill-decision-modal-title">
                {skillModal.decision === "VERIFIED"
                  ? "Approve skill"
                  : "Reject skill"}
              </h2>
            </div>
            <button
              className={styles.modalClose}
              type="button"
              aria-label="Close skill decision dialog"
              disabled={skillBusyId !== null}
              onClick={() => {
                if (skillBusyId === null) setSkillModal(null);
              }}
            >
              <X size={18} />
            </button>
          </div>

          <p className={styles.modalText}>
            {skillModal.decision === "VERIFIED"
              ? "Approve"
              : "Reject"}{" "}
            <strong>
              {rawText(skillModal.record.skill_name).trim() || "Unknown Skill"}
            </strong>{" "}
            for{" "}
            <strong>
              {rawText(skillModal.record.professional_name).trim() ||
                "Unknown User"}
            </strong>
            ? This decision is recorded with the signing-in Admin and timestamp.
          </p>

          {rawText(skillModal.record.admin_notes).trim() && (
            <div className={styles.modalNote}>
              <strong>Existing Admin notes</strong>
              <p>{rawText(skillModal.record.admin_notes).trim()}</p>
            </div>
          )}

          <label className={styles.field} htmlFor="skill-decision-notes">
            <span className={styles.fieldLabel}>
              {skillModal.decision === "VERIFIED"
                ? "Verification note"
                : "Rejection note"}{" "}
              <small>Optional</small>
            </span>
            <textarea
              id="skill-decision-notes"
              className={styles.fieldTextarea}
              value={skillNote}
              onChange={(event) => setSkillNote(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder={
                skillModal.decision === "VERIFIED"
                  ? "Add a note about the verification review."
                  : "Explain why this skill request is being rejected."
              }
              disabled={skillBusyId !== null}
            />
          </label>
          <span className={styles.fieldMeta}>{skillNote.length} / 500 characters</span>

          {modalError && (
            <p className={styles.modalError} role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{modalError}</span>
            </p>
          )}

          <div className={styles.modalActions}>
            <button
              className={`${styles.button} ${styles.buttonSecondary}`}
              type="button"
              onClick={() => setSkillModal(null)}
              disabled={skillBusyId !== null}
            >
              Cancel
            </button>
            <button
              className={
                skillModal.decision === "REJECTED"
                  ? `${styles.button} ${styles.buttonDanger}`
                  : styles.button
              }
              type="button"
              onClick={handleSkillDecisionConfirm}
              disabled={skillBusyId !== null}
            >
              {skillBusyId !== null ? (
                <LoaderCircle
                  className={styles.spinner}
                  size={14}
                  aria-hidden="true"
                />
              ) : skillModal.decision === "VERIFIED" ? (
                <BadgeCheck size={14} aria-hidden="true" />
              ) : (
                <Ban size={14} aria-hidden="true" />
              )}
              {skillBusyId !== null
                ? "Saving…"
                : skillModal.decision === "VERIFIED"
                  ? "Confirm approval"
                  : "Confirm rejection"}
            </button>
          </div>
        </div>
      </div>
    )}

    {cancellationModal && (
      <div className={styles.modalBackdrop}>
        <div
          className={styles.modal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancellation-decision-modal-title"
        >
          <div className={styles.modalHeader}>
            <div>
              <p className={styles.eyebrow}>Cancellation management</p>
              <h2
                className={styles.modalTitle}
                id="cancellation-decision-modal-title"
              >
                {cancellationModal.decision === "ACCEPTED"
                  ? "Approve cancellation"
                  : "Reject cancellation"}
              </h2>
            </div>
            <button
              className={styles.modalClose}
              type="button"
              aria-label="Close cancellation decision dialog"
              disabled={cancellationBusyId !== null}
              onClick={() => {
                if (cancellationBusyId === null) setCancellationModal(null);
              }}
            >
              <X size={18} />
            </button>
          </div>

          <p className={styles.modalText}>
            {cancellationModal.decision === "ACCEPTED"
              ? "Approve this cancellation request and mark the related job as CANCELLED"
              : "Reject this cancellation request and leave the related job unchanged"}
            {" "}for{" "}
            <strong>
              {rawText(cancellationModal.record.job_title).trim() ||
                "Unknown Job"}
            </strong>
            ? The decision records the signing-in Admin and timestamp.
          </p>

          <div className={styles.modalNote}>
            <strong>Requested by</strong>
            <p>
              {rawText(cancellationModal.record.requested_by_name).trim() ||
                "Unknown User"}
              {rawText(cancellationModal.record.requested_by_role).trim()
                ? ` (${rawText(cancellationModal.record.requested_by_role).trim()})`
                : ""}
            </p>
          </div>

          {rawText(cancellationModal.record.reason).trim() && (
            <div className={styles.modalNote}>
              <strong>Cancellation reason</strong>
              <p>{rawText(cancellationModal.record.reason).trim()}</p>
            </div>
          )}

          {modalError && (
            <p className={styles.modalError} role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{modalError}</span>
            </p>
          )}

          <div className={styles.modalActions}>
            <button
              className={`${styles.button} ${styles.buttonSecondary}`}
              type="button"
              onClick={() => setCancellationModal(null)}
              disabled={cancellationBusyId !== null}
            >
              Cancel
            </button>
            <button
              className={
                cancellationModal.decision === "REJECTED"
                  ? `${styles.button} ${styles.buttonDanger}`
                  : styles.button
              }
              type="button"
              onClick={handleCancellationConfirm}
              disabled={cancellationBusyId !== null}
            >
              {cancellationBusyId !== null ? (
                <LoaderCircle
                  className={styles.spinner}
                  size={14}
                  aria-hidden="true"
                />
              ) : cancellationModal.decision === "ACCEPTED" ? (
                <CheckCircle2 size={14} aria-hidden="true" />
              ) : (
                <Ban size={14} aria-hidden="true" />
              )}
              {cancellationBusyId !== null
                ? "Saving…"
                : cancellationModal.decision === "ACCEPTED"
                  ? "Confirm approval"
                  : "Confirm rejection"}
            </button>
          </div>
        </div>
      </div>
    )}

    {categoryModal && (
      <div className={styles.modalBackdrop}>
        {categoryModal.mode === "delete" ? (
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-delete-modal-title"
          >
            <div className={styles.modalHeader}>
              <div>
                <p className={styles.eyebrow}>Category management</p>
                <h2
                  className={styles.modalTitle}
                  id="category-delete-modal-title"
                >
                  Delete category
                </h2>
              </div>
              <button
                className={styles.modalClose}
                type="button"
                aria-label="Close delete category dialog"
                disabled={categoryBusyId !== null}
                onClick={closeCategoryModal}
              >
                <X size={18} />
              </button>
            </div>

            <p className={styles.modalText}>
              Delete{" "}
              <strong>
                {rawText(categoryModal.record.name).trim() ||
                  "Unknown Category"}
              </strong>
              ? This action cannot be undone. Categories still referenced by
              existing skills or jobs cannot be deleted.
            </p>

            {modalError && (
              <p className={styles.modalError} role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{modalError}</span>
              </p>
            )}

            {deleteInUse && (
              <div className={styles.modalNote}>
                <strong>Deactivate this category instead</strong>
                <p>
                  Existing skills or jobs still use this category. Deactivating
                  keeps those records working while hiding the category from new
                  selections.
                </p>
              </div>
            )}

            <div className={styles.modalActions}>
              <button
                className={`${styles.button} ${styles.buttonSecondary}`}
                type="button"
                onClick={closeCategoryModal}
                disabled={categoryBusyId !== null}
              >
                Cancel
              </button>
              {deleteInUse && (
                <button
                  className={styles.button}
                  type="button"
                  onClick={handleDeactivateInstead}
                  disabled={categoryBusyId !== null}
                >
                  {categoryBusyId !== null ? (
                    <LoaderCircle
                      className={styles.spinner}
                      size={14}
                      aria-hidden="true"
                    />
                  ) : (
                    <Power size={14} aria-hidden="true" />
                  )}
                  Deactivate instead
                </button>
              )}
              <button
                className={`${styles.button} ${styles.buttonDanger}`}
                type="button"
                onClick={handleDeleteCategoryConfirm}
                disabled={categoryBusyId !== null || deleteInUse}
              >
                {categoryBusyId !== null && !deleteInUse ? (
                  <LoaderCircle
                    className={styles.spinner}
                    size={14}
                    aria-hidden="true"
                  />
                ) : (
                  <Trash2 size={14} aria-hidden="true" />
                )}
                {categoryBusyId !== null && !deleteInUse
                  ? "Deleting…"
                  : "Delete category"}
              </button>
            </div>
          </div>
        ) : (
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-form-modal-title"
          >
            <div className={styles.modalHeader}>
              <div>
                <p className={styles.eyebrow}>Category management</p>
                <h2
                  className={styles.modalTitle}
                  id="category-form-modal-title"
                >
                  {categoryModal.mode === "edit"
                    ? "Edit category"
                    : "Add category"}
                </h2>
              </div>
              <button
                className={styles.modalClose}
                type="button"
                aria-label="Close category form dialog"
                disabled={categoryBusyId !== null}
                onClick={closeCategoryModal}
              >
                <X size={18} />
              </button>
            </div>

            <form
              className={styles.modalForm}
              onSubmit={handleCategoryFormSubmit}
              noValidate
            >
              <label className={styles.field} htmlFor="category-name">
                <span className={styles.fieldLabel}>
                  Category name <small>Required</small>
                </span>
                <input
                  id="category-name"
                  className={styles.fieldInput}
                  value={categoryForm.name}
                  onChange={(event) =>
                    handleCategoryNameChange(event.target.value)
                  }
                  maxLength={100}
                  required
                  disabled={categoryBusyId !== null}
                />
              </label>

              <label className={styles.field} htmlFor="category-slug">
                <span className={styles.fieldLabel}>
                  Slug <small>Required</small>
                </span>
                <input
                  id="category-slug"
                  className={styles.fieldInput}
                  value={categoryForm.slug}
                  onChange={(event) =>
                    handleCategorySlugChange(event.target.value)
                  }
                  maxLength={80}
                  required
                  disabled={categoryBusyId !== null}
                />
                <span className={styles.fieldHint}>
                  Generated from the category name. Edit to customize; use
                  lowercase letters, numbers, and hyphens.
                </span>
              </label>

              <label className={styles.field} htmlFor="category-description">
                <span className={styles.fieldLabel}>Description</span>
                <textarea
                  id="category-description"
                  className={styles.fieldTextarea}
                  value={categoryForm.description}
                  onChange={(event) =>
                    setCategoryForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  maxLength={1000}
                  rows={3}
                  disabled={categoryBusyId !== null}
                />
              </label>

              <label className={styles.field} htmlFor="category-icon">
                <span className={styles.fieldLabel}>Icon identifier</span>
                <input
                  id="category-icon"
                  className={styles.fieldInput}
                  value={categoryForm.icon}
                  onChange={(event) =>
                    setCategoryForm((current) => ({
                      ...current,
                      icon: event.target.value,
                    }))
                  }
                  maxLength={100}
                  placeholder="e.g. wrench, house, sparkles"
                  disabled={categoryBusyId !== null}
                />
              </label>

              <label className={styles.field} htmlFor="category-status">
                <span className={styles.fieldLabel}>Status</span>
                <select
                  id="category-status"
                  className={styles.fieldInput}
                  value={categoryForm.isActive ? "active" : "inactive"}
                  onChange={(event) =>
                    setCategoryForm((current) => ({
                      ...current,
                      isActive: event.target.value === "active",
                    }))
                  }
                  disabled={categoryBusyId !== null}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              {modalError && (
                <p className={styles.modalError} role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{modalError}</span>
                </p>
              )}

              <div className={styles.modalActions}>
                <button
                  className={`${styles.button} ${styles.buttonSecondary}`}
                  type="button"
                  onClick={closeCategoryModal}
                  disabled={categoryBusyId !== null}
                >
                  Cancel
                </button>
                <button
                  className={styles.button}
                  type="submit"
                  disabled={categoryBusyId !== null}
                >
                  {categoryBusyId !== null ? (
                    <LoaderCircle
                      className={styles.spinner}
                      size={14}
                      aria-hidden="true"
                    />
                  ) : categoryModal.mode === "edit" ? (
                    <Pencil size={14} aria-hidden="true" />
                  ) : (
                    <Plus size={14} aria-hidden="true" />
                  )}
                  {categoryBusyId !== null
                    ? "Saving…"
                    : categoryModal.mode === "edit"
                      ? "Save changes"
                      : "Add category"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    )}
        </>,
        document.body,
      )}
    </>
  );
}