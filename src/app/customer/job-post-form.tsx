"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BriefcaseBusiness, CalendarDays, CheckCircle2, LoaderCircle, MapPin, Sparkles, Wrench } from "lucide-react";
import { createJob, type CreateJobInput } from "@/lib/actions/jobs";
import { getCategorySkills } from "@/lib/actions/categories";

type CategoryOption = { id: string; name: string };
type SkillOption = { id: string; name: string; slug: string; description: string | null; category_id: string };

export default function JobPostForm({ categories, categoryLoadError }: { categories: CategoryOption[]; categoryLoadError: string | null }) {
  const router = useRouter();
  const skillRequest = useRef(0);
  const submitLock = useRef(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [jobType, setJobType] = useState<CreateJobInput["type"]>("SKILL");
  const [skills, setSkills] = useState<SkillOption[]>([]);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function loadSkills(nextCategoryId: string) {
    const requestId = ++skillRequest.current;
    setSkills([]);
    setSelectedSkillIds([]);
    setSkillsError("");
    if (!nextCategoryId) {
      setSkillsLoading(false);
      return;
    }

    setSkillsLoading(true);
    try {
      const result = await getCategorySkills(nextCategoryId);
      if (requestId !== skillRequest.current) return;
      if (!result.success) {
        setSkillsError(
          result.error === "Your session could not be verified. Please sign in and try again."
            ? "Your session could not be verified. Refresh the page and try again."
            : "We could not load skills for this category. Please try again."
        );
        return;
      }
      setSkills((result.skills ?? []) as SkillOption[]);
    } catch {
      if (requestId === skillRequest.current) setSkillsError("We could not load skills for this category. Please try again.");
    } finally {
      if (requestId === skillRequest.current) setSkillsLoading(false);
    }
  }

  function handleCategoryChange(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    if (jobType === "SKILL") void loadSkills(nextCategoryId);
    else {
      skillRequest.current += 1;
      setSkills([]);
      setSelectedSkillIds([]);
      setSkillsError("");
      setSkillsLoading(false);
    }
  }

  function handleJobTypeChange(nextType: CreateJobInput["type"]) {
    setJobType(nextType);
    setSelectedSkillIds([]);
    setSkillsError("");
    if (nextType === "SKILL" && categoryId) void loadSkills(categoryId);
    if (nextType === "NO_SKILL") {
      skillRequest.current += 1;
      setSkills([]);
      setSkillsLoading(false);
    }
  }

  function toggleSkill(skillId: string) {
    setSelectedSkillIds((current) => current.includes(skillId)
      ? current.filter((id) => id !== skillId)
      : [...current, skillId]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;
    setFormError("");

    if (!title.trim() || !description.trim() || !categoryId || !city.trim()) {
      setFormError("Complete the title, description, category, and city fields.");
      return;
    }

    const minimum = budgetMin.trim() === "" ? null : Number(budgetMin);
    const maximum = budgetMax.trim() === "" ? null : Number(budgetMax);
    if (minimum !== null && (!Number.isFinite(minimum) || minimum < 0)) {
      setFormError("Enter a valid non-negative minimum budget.");
      return;
    }
    if (maximum !== null && (!Number.isFinite(maximum) || maximum < 0)) {
      setFormError("Enter a valid non-negative maximum budget.");
      return;
    }
    if (minimum !== null && maximum !== null && minimum > maximum) {
      setFormError("The minimum budget cannot be greater than the maximum budget.");
      return;
    }
    if (jobType === "SKILL" && skillsError) {
      setFormError("Skills could not be loaded. Try selecting the category again or choose No specific skill.");
      return;
    }
    if (jobType === "SKILL" && selectedSkillIds.length === 0) {
      setFormError("Choose at least one skill, or select No specific skill.");
      return;
    }

    const scheduleDate = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduleDate && Number.isNaN(scheduleDate.getTime())) {
      setFormError("Enter a valid preferred date and time.");
      return;
    }

    const input: CreateJobInput = {
      categoryId,
      title: title.trim(),
      description: description.trim(),
      type: jobType,
      city: city.trim(),
      skillIds: jobType === "SKILL" ? selectedSkillIds : [],
      area: area.trim() || null,
      address: address.trim() || null,
      budgetMin: minimum,
      budgetMax: maximum,
      scheduledAt: scheduleDate?.toISOString() ?? null,
    };

    submitLock.current = true;
    setSubmitting(true);
    try {
      const result = await createJob(input);
      if (!result.success) {
        setFormError(result.error || "We could not post your job. Please try again.");
        return;
      }
      setSubmitted(true);
      router.refresh();
    } catch {
      setFormError("We could not post your job right now. Please try again.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  function resetForm() {
    skillRequest.current += 1;
    setTitle("");
    setDescription("");
    setCategoryId("");
    setJobType("SKILL");
    setSkills([]);
    setSelectedSkillIds([]);
    setSkillsLoading(false);
    setSkillsError("");
    setCity("");
    setArea("");
    setAddress("");
    setBudgetMin("");
    setBudgetMax("");
    setScheduledAt("");
    setFormError("");
    setSubmitted(false);
  }

  return <section className="customer-job-form-card" aria-labelledby="job-form-title">
    <div className="customer-job-form-intro"><span className="customer-job-form-mark"><BriefcaseBusiness size={19} /></span><div><span className="customer-eyebrow"><span /> TELL US WHAT YOU NEED</span><h3 id="job-form-title">Post a job</h3><p>Share a few details so the right professionals can understand your project.</p></div></div>

    {submitted ? <div className="customer-job-form-success" role="status"><span className="customer-job-form-success-icon"><CheckCircle2 size={22} /></span><div><h4>Your job was posted.</h4><p>Your dashboard is refreshing. You can find the new job in My Recent Jobs.</p><div className="customer-job-form-actions"><Link className="customer-button customer-button-primary" href="/customer#my-jobs">View recent jobs <ArrowRight size={15} /></Link><Link className="customer-button customer-button-secondary" href="/customer">Back to dashboard</Link><button className="customer-button customer-button-secondary" onClick={resetForm} type="button">Post another job</button></div></div></div> : <form className="customer-job-form" onSubmit={handleSubmit} noValidate>
      {categoryLoadError && <p className="customer-job-form-alert" role="alert">Service categories could not be loaded. Please try again later.</p>}
      {!categoryLoadError && categories.length === 0 && <p className="customer-job-form-alert" role="alert">No active service categories are available right now.</p>}

      <div className="customer-job-form-grid">
        <label className="customer-job-field customer-job-field-wide"><span>Job title <b>*</b></span><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="For example, repair a leaking kitchen tap" /></label>
        <label className="customer-job-field customer-job-field-wide"><span>Describe the job <b>*</b></span><textarea required rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What needs to be done? Include any details that will help an expert understand the work." /></label>
        <label className="customer-job-field"><span>Service category <b>*</b></span><select required value={categoryId} disabled={categories.length === 0 || Boolean(categoryLoadError)} onChange={(event) => handleCategoryChange(event.target.value)}><option value="">Choose a category</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
        <label className="customer-job-field"><span>City <b>*</b></span><span className="customer-job-input-icon"><MapPin size={16} /><input required value={city} onChange={(event) => setCity(event.target.value)} placeholder="Your city" /></span></label>

        <fieldset className="customer-job-type-field customer-job-field-wide"><legend>Job type <b>*</b></legend><div className="customer-job-type-options"><label className={jobType === "SKILL" ? "customer-job-type-option selected" : "customer-job-type-option"}><input type="radio" name="jobType" value="SKILL" checked={jobType === "SKILL"} onChange={() => handleJobTypeChange("SKILL")} /><Wrench size={17} /><span><b>Specific skills</b><small>Choose the skills your job needs.</small></span></label><label className={jobType === "NO_SKILL" ? "customer-job-type-option selected" : "customer-job-type-option"}><input type="radio" name="jobType" value="NO_SKILL" checked={jobType === "NO_SKILL"} onChange={() => handleJobTypeChange("NO_SKILL")} /><Sparkles size={17} /><span><b>No specific skill</b><small>Post without selecting individual skills.</small></span></label></div></fieldset>

        {jobType === "SKILL" && <fieldset className="customer-job-skills-field customer-job-field-wide"><legend>Skills <b>*</b></legend>{!categoryId ? <p className="customer-job-field-help">Choose a category first to see its available skills.</p> : skillsLoading ? <p className="customer-job-field-help" role="status">Loading skills for this category...</p> : skillsError ? <p className="customer-job-field-error" role="alert">{skillsError}</p> : skills.length === 0 ? <p className="customer-job-field-help">No active skills are available for this category. You can choose “No specific skill”.</p> : <div className="customer-job-skill-options">{skills.map((skill) => <label className={selectedSkillIds.includes(skill.id) ? "customer-job-skill selected" : "customer-job-skill"} key={skill.id}><input type="checkbox" checked={selectedSkillIds.includes(skill.id)} onChange={() => toggleSkill(skill.id)} /><span><b>{skill.name}</b>{skill.description && <small>{skill.description}</small>}</span></label>)}</div>}</fieldset>}

        <label className="customer-job-field"><span>Area</span><input value={area} onChange={(event) => setArea(event.target.value)} placeholder="Neighborhood or area" /></label>
        <label className="customer-job-field"><span>Address <small>Optional</small></span><input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Street address or nearby landmark" /></label>
        <label className="customer-job-field"><span>Minimum budget <small>Optional</small></span><input inputMode="decimal" min="0" step="any" type="number" value={budgetMin} onChange={(event) => setBudgetMin(event.target.value)} placeholder="0" /></label>
        <label className="customer-job-field"><span>Maximum budget <small>Optional</small></span><input inputMode="decimal" min="0" step="any" type="number" value={budgetMax} onChange={(event) => setBudgetMax(event.target.value)} placeholder="0" /></label>
        <label className="customer-job-field"><span>Preferred date and time <small>Optional</small></span><span className="customer-job-input-icon"><CalendarDays size={16} /><input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></span></label>
      </div>

      {formError && <p className="customer-job-form-alert" role="alert" aria-live="assertive">{formError}</p>}
      <div className="customer-job-form-footer"><p><b>*</b> Required fields</p><button className="customer-button customer-button-primary" type="submit" aria-busy={submitting} disabled={submitting || Boolean(categoryLoadError) || categories.length === 0 || (jobType === "SKILL" && skillsLoading)}>{submitting ? <><LoaderCircle className="customer-job-spinner" size={16} /> Posting job...</> : jobType === "SKILL" && skillsLoading ? <><LoaderCircle className="customer-job-spinner" size={16} /> Loading skills...</> : <>Post this job <ArrowRight size={16} /></>}</button></div>
    </form>}
  </section>;
}
