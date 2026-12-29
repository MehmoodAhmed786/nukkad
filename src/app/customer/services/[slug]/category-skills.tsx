"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Search, Wrench } from "lucide-react";
import Link from "next/link";

type Skill = { id: string; name: string; slug: string; description: string | null; category_id: string };

export default function CategorySkills({ skills, loadError }: { skills: Skill[]; loadError: string | null }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return skills;
    return skills.filter((skill) => [skill.name, skill.slug, skill.description ?? ""].some((value) => value.toLocaleLowerCase().includes(term)));
  }, [skills, query]);

  return <>
    <label className="services-search services-search-inline skills-search"><Search size={18} aria-hidden="true" /><span className="sr-only">Search skills</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search skills in this category" /></label>
    {loadError ? <div className="customer-empty services-empty"><span className="customer-empty-icon"><Wrench size={20} /></span><div><h3>Skills are unavailable right now.</h3><p>We couldn’t load the active skills in this category. Please try again later.</p></div></div> : filtered.length ? <div className="category-skills-grid">{filtered.map((skill) => <article className="category-skill-card" key={skill.id}><span className="category-skill-icon"><Wrench size={18} /></span><span><b>{skill.name}</b>{skill.description && <small>{skill.description}</small>}</span></article>)}</div> : <div className="customer-empty services-empty"><span className="customer-empty-icon"><Search size={19} /></span><div><h3>{query ? "No skills match that search." : "No active skills are listed yet."}</h3><p>{query ? "Try a different name or description." : "This category is available, but it doesn’t have active skills to display yet."}</p></div></div>}
    <div className="skills-post-link"><span>Not sure which skill to choose? You can review the available options later.</span><Link href="/customer#post-job">Go to job posting information <ArrowRight size={14} /></Link></div>
  </>;
}
