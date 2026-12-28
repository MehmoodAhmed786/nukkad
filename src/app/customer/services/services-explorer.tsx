"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Brush, Droplets, Hammer, House, Search, Sparkles, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Category = { id: string; name: string; slug: string; description: string | null; icon: string | null };

function categoryIcon(category: Category): LucideIcon {
  const value = `${category.name} ${category.slug} ${category.icon ?? ""}`.toLowerCase();
  if (/clean|housekeep/.test(value)) return Sparkles;
  if (/plumb|water|pipe/.test(value)) return Droplets;
  if (/electric|wiring|power/.test(value)) return Zap;
  if (/paint|decor/.test(value)) return Brush;
  if (/repair|handyman|carpenter/.test(value)) return Hammer;
  return House;
}

export default function ServicesExplorer({ categories, loadError }: { categories: Category[]; loadError: string | null }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return categories;
    return categories.filter((category) => [category.name, category.slug, category.description ?? ""].some((value) => value.toLocaleLowerCase().includes(term)));
  }, [categories, query]);

  return <>
    <div className="services-search-row"><label className="services-search services-search-inline"><Search size={18} aria-hidden="true" /><span className="sr-only">Search categories</span><input id="category-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search categories by name or description" /></label>{query && <button type="button" className="services-clear-search" onClick={() => setQuery("")}>Clear</button>}</div>
    {loadError ? <div className="customer-empty services-empty"><span className="customer-empty-icon"><House size={20} /></span><div><h3>Categories are unavailable right now.</h3><p>We couldn’t load the current service categories. Please try again later.</p></div></div> : filtered.length ? <div className="services-category-grid">{filtered.map((category) => {
      const Icon = categoryIcon(category);
      return <Link className="services-category-card" href={`/customer/services/${encodeURIComponent(category.slug)}`} aria-label={`Browse ${category.name} services`} key={category.id}><span className="services-category-icon"><Icon size={21} strokeWidth={1.8} /></span><span className="services-category-copy"><b>{category.name}</b><small>{category.description || "Explore the skills available in this category."}</small></span><span className="services-category-arrow" aria-hidden="true"><ArrowUpRight size={18} /></span></Link>;
    })}</div> : <div className="customer-empty services-empty"><span className="customer-empty-icon"><Search size={19} /></span><div><h3>{query ? "No categories match that search." : "No service categories are available yet."}</h3><p>{query ? "Try a different name or description." : "There are no active categories to show right now."}</p></div></div>}
  </>;
}
