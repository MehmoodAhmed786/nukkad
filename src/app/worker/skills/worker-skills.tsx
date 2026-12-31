"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Clock3, Search, ShieldCheck, Wrench } from "lucide-react";
import { cancelPendingSkillRequest, getWorkerSkillPageData, requestSkill } from "@/lib/actions/skills";
import styles from "./skills.module.css";

type PageData = Awaited<ReturnType<typeof getWorkerSkillPageData>>;
type LoadedData = Extract<PageData, { success: true }>;
type SkillRecord = NonNullable<LoadedData["records"]>[number];
type CatalogueSkill = NonNullable<LoadedData["catalogue"]>[number];

const statusOrder = ["PENDING", "VERIFIED", "REJECTED", "REVOKED"] as const;
const statusLabels: Record<(typeof statusOrder)[number], string> = {
  PENDING: "Pending",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  REVOKED: "Revoked",
};

export default function WorkerSkills({ initialData }: { initialData: PageData }) {
  const router = useRouter();
  const [records, setRecords] = useState<SkillRecord[] | null>(
    initialData.success ? initialData.records : null,
  );
  const [catalogue] = useState<CatalogueSkill[] | null>(
    initialData.success ? initialData.catalogue : null,
  );
  const [recordsError] = useState(
    initialData.success ? initialData.recordsError : initialData.error,
  );
  const [catalogueError] = useState(
    initialData.success ? initialData.catalogueError : null,
  );
  const [search, setSearch] = useState("");
  const [selectedSkillId, setSelectedSkillId] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [notice, setNotice] = useState<{ success: boolean; message: string } | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<{ success: boolean; message: string } | null>(null);

  const requestedIds = useMemo(() => new Set(
    (records ?? [])
      .filter((record) => record.status === "PENDING" || record.status === "VERIFIED")
      .map((record) => record.skill_id),
  ), [records]);

  const availableSkills = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return (catalogue ?? []).filter((skill) =>
      !requestedIds.has(skill.id) &&
      (!term || [skill.name, skill.slug, skill.description ?? ""].some((value) => value.toLocaleLowerCase().includes(term))),
    );
  }, [catalogue, requestedIds, search]);

  async function handleRequest() {
    if (!selectedSkillId || requesting || records === null) return;
    setRequesting(true);
    setNotice(null);

    try {
      const result = await requestSkill(selectedSkillId);
      if (!result.success) {
        setNotice({ success: false, message: result.error });
        return;
      }

      const skill = catalogue?.find((item) => item.id === selectedSkillId);
      if (skill) {
        setRecords((current) => current === null ? current : [{
          id: result.request.id,
          skill_id: skill.id,
          status: result.request.status,
          created_at: result.request.created_at,
          verified_at: null,
          admin_notes: null,
          skills: [skill],
        }, ...current]);
      }
      setSelectedSkillId("");
      setNotice({ success: true, message: result.message });
      router.refresh();
    } catch {
      setNotice({ success: false, message: "The skill request could not be submitted. Please try again." });
    } finally {
      setRequesting(false);
    }
  }

  async function handleCancel(requestId: string) {
    if (cancellingId) return;
    setCancellingId(requestId);
    setCancelNotice(null);

    try {
      const result = await cancelPendingSkillRequest(requestId);
      if (!result.success) {
        setCancelNotice({ success: false, message: result.error });
        setConfirmingId(null);
        return;
      }

      setRecords((current) => current === null
        ? current
        : current.filter((record) => record.id !== requestId));
      setConfirmingId(null);
      setCancelNotice({ success: true, message: result.message });
      router.refresh();
    } catch {
      setCancelNotice({
        success: false,
        message: "The skill request could not be cancelled. Please try again.",
      });
      setConfirmingId(null);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Your professional profile</span>
          <h1>My Skills</h1>
          <p>Request skills from the KaamHub catalogue and follow each verification status.</p>
        </div>
        <span className={styles.headerMark}><ShieldCheck size={20} aria-hidden="true" /></span>
      </header>

      {initialData.success === false ? (
        <StatePanel title="Your skills couldn’t be loaded" message={initialData.error} />
      ) : (
        <>
          <section className={styles.cataloguePanel} aria-labelledby="catalogue-title">
            <div className={styles.sectionHeader}>
              <div><span className={styles.sectionEyebrow}>Build your profile</span><h2 id="catalogue-title">Request a skill</h2></div>
              <Wrench size={18} aria-hidden="true" />
            </div>
            <p className={styles.sectionCopy}>Choose an active skill. New requests are reviewed by a KaamHub admin.</p>
            {catalogueError ? (
              <StatePanel title="Skill catalogue unavailable" message={catalogueError} compact />
            ) : catalogue === null ? (
              <StatePanel title="Skill catalogue unavailable" message="The catalogue could not be loaded." compact />
            ) : catalogue.length === 0 ? (
              <StatePanel title="No active skills are listed" message="There are no skills available to request right now." compact />
            ) : recordsError || records === null ? (
              <StatePanel title="Your existing requests couldn’t be checked" message={recordsError ?? "Try again shortly before requesting a skill."} compact />
            ) : (
              <div className={styles.requestControls}>
                <label className={styles.searchBox}>
                  <Search size={15} aria-hidden="true" />
                  <span className={styles.srOnly}>Search the skill catalogue</span>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search skills" />
                </label>
                <label className={styles.srOnly} htmlFor="skill-select">Choose a skill</label>
                <select id="skill-select" className={styles.skillSelect} value={selectedSkillId} onChange={(event) => setSelectedSkillId(event.target.value)}>
                  <option value="">Choose an available skill</option>
                  {availableSkills.map((skill) => <option value={skill.id} key={skill.id}>{skill.name}</option>)}
                </select>
                <button className={styles.primaryButton} type="button" onClick={handleRequest} disabled={!selectedSkillId || requesting}>
                  {requesting ? "Submitting…" : "Request skill"}
                </button>
                {selectedSkillId && catalogue.find((skill) => skill.id === selectedSkillId)?.description && (
                  <p className={styles.selectedDescription}>{catalogue.find((skill) => skill.id === selectedSkillId)?.description}</p>
                )}
                {notice && <p className={notice.success ? styles.successMessage : styles.errorMessage} role="status">{notice.message}</p>}
                {search && availableSkills.length === 0 && <p className={styles.emptyHint}>No unrequested active skills match this search.</p>}
              </div>
            )}
          </section>

          <section className={styles.skillsPanel} aria-labelledby="skills-title">
            <div className={styles.sectionHeader}>
              <div><span className={styles.sectionEyebrow}>Verification progress</span><h2 id="skills-title">Your skills</h2></div>
              <BadgeCheck size={18} aria-hidden="true" />
            </div>
            {cancelNotice && (
              <p
                className={`${styles.cancelNotice} ${cancelNotice.success ? styles.successMessage : styles.errorMessage}`}
                role={cancelNotice.success ? "status" : "alert"}
              >
                {cancelNotice.message}
              </p>
            )}
            {recordsError ? (
              <StatePanel title="Your skills couldn’t be loaded" message={recordsError} compact />
            ) : records === null ? (
              <StatePanel title="Your skills couldn’t be loaded" message="Try again shortly." compact />
            ) : records.length === 0 ? (
              <StatePanel title="No skills requested yet" message="Your requests and verified skills will appear here." compact />
            ) : (
              <div className={styles.statusGroups}>
                {statusOrder.map((status) => {
                  const group = records.filter((record) => record.status === status);
                  if (group.length === 0) return null;
                  return (
                    <section className={styles.statusGroup} key={status} aria-labelledby={`status-${status}`}>
                      <h3 id={`status-${status}`}><span className={`${styles.statusDot} ${styles[`status${status}`]}`} />{statusLabels[status]}<span>{group.length}</span></h3>
                      <div className={styles.skillRows}>
                        {group.map((record) => {
                          const skill = Array.isArray(record.skills) ? record.skills[0] : record.skills;
                          return (
                            <article className={styles.skillRow} key={record.id}>
                              <span className={styles.skillIcon}><Wrench size={15} aria-hidden="true" /></span>
                              <div className={styles.skillCopy}>
                                <strong>{skill?.name ?? "Skill unavailable"}</strong>
                                {record.created_at && <span>Requested {formatDate(record.created_at)}</span>}
                                {status === "REJECTED" && record.admin_notes && <p>{record.admin_notes}</p>}
                              </div>
                              <span className={`${styles.statusBadge} ${styles[`badge${status}`]}`}>{statusLabels[status]}</span>
                              {status === "PENDING" && (
                                <div className={styles.skillActions}>
                                  {confirmingId === record.id ? (
                                    <div
                                      className={styles.cancelConfirm}
                                      role="group"
                                      aria-label={`Confirm cancellation for ${skill?.name ?? "skill"}`}
                                    >
                                      <span className={styles.cancelConfirmText}>Cancel request?</span>
                                      <button
                                        type="button"
                                        className={styles.cancelConfirmButton}
                                        onClick={() => handleCancel(record.id)}
                                        disabled={cancellingId !== null}
                                      >
                                        {cancellingId === record.id ? "Cancelling…" : "Confirm cancel"}
                                      </button>
                                      <button
                                        type="button"
                                        className={styles.cancelKeepButton}
                                        onClick={() => setConfirmingId(null)}
                                        disabled={cancellingId !== null}
                                      >
                                        Keep
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className={styles.cancelButton}
                                      onClick={() => {
                                        setConfirmingId(record.id);
                                        setCancelNotice(null);
                                      }}
                                      disabled={cancellingId !== null}
                                    >
                                      Cancel request
                                    </button>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </section>
          <p className={styles.verificationNote}><Clock3 size={14} aria-hidden="true" /> Skill requests remain pending until an administrator reviews them.</p>
        </>
      )}
    </div>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "date unavailable" : new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function StatePanel({ title, message, compact = false }: { title: string; message: string; compact?: boolean }) {
  return <div className={compact ? styles.compactState : styles.statePanel} role="status"><strong>{title}</strong><p>{message}</p></div>;
}
