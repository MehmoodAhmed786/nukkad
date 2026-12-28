import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, BriefcaseBusiness, House, Sparkles } from "lucide-react";
import CustomerNav from "@/app/customer/customer-nav";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getCategoryBySlug, getCategorySkills } from "@/lib/actions/categories";
import { getMyRoles } from "@/lib/actions/roles";
import CategorySkills from "./category-skills";

export default function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  return <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Loading this service…</div></main>}><CategoryPageContent params={params} /></Suspense>;
}

async function CategoryPageContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? roleResult.roles as string[] : [];
  if (roles.includes("admin")) redirect("/admin");
  if (!roleResult.success || (!roles.includes("hirer") && !roles.includes("both"))) return <RolePlaceholder role="customer" />;

  const categoryResult = await getCategoryBySlug(slug);
  const category = categoryResult.success ? categoryResult.category : null;
  const [profileResult, skillsResult] = await Promise.all([
    getMyProfile(),
    category ? getCategorySkills(category.id) : Promise.resolve(null),
  ]);
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";

  return <div className="customer-dashboard">
    <CustomerNav fullName={fullName} avatarUrl={profile?.avatar_url ?? null} activePage="services" />
    <main className="customer-dashboard-main customer-services-main">
      <Link href="/customer/services" className="services-back-link"><ArrowLeft size={15} /> All services</Link>
      {category ? <>
        <section className="category-detail-hero">
          <span className="services-category-icon category-detail-icon"><Sparkles size={23} /></span>
          <span className="customer-eyebrow"><span /> SERVICE CATEGORY</span>
          <h1>{category.name}</h1>
          {category.description && <p>{category.description}</p>}
          <div className="category-detail-meta"><span><BadgeCheck size={15} /> Active KaamHub category</span><span><BriefcaseBusiness size={15} /> Browse available skills</span></div>
        </section>
        <section className="customer-section category-skills-section" aria-labelledby="skills-title">
          <div className="customer-section-heading"><div><span className="customer-eyebrow"><span /> FIND THE RIGHT FIT</span><h2 id="skills-title">Skills in {category.name}</h2></div><p>These are the active skills currently available in this category.</p></div>
          {skillsResult ? <CategorySkills skills={skillsResult.success ? skillsResult.skills : []} loadError={skillsResult.success ? null : skillsResult.error || "Skills could not be loaded."} /> : null}
        </section>
        <section className="services-post-cta"><span className="services-cta-icon"><House size={21} /></span><div><span className="customer-eyebrow"><span /> READY WHEN YOU ARE</span><h2>Have a project in mind?</h2><p>Keep this category handy while you prepare the details of your job.</p></div><Link href="/customer#post-job" className="customer-button customer-button-primary">Continue to Post a Job <ArrowRight size={15} /></Link><small>The job posting form is not connected yet.</small></section>
      </> : <section className="customer-empty services-detail-error"><span className="customer-empty-icon"><House size={20} /></span><div><h1>{categoryResult.success ? "This category is no longer available." : "This category couldn’t be loaded."}</h1><p>{categoryResult.success ? "It may have been deactivated or removed." : "Please return to Browse Services and try again."}</p><Link href="/customer/services" className="customer-button customer-button-secondary">Browse services</Link></div></section>}
      <footer className="customer-dashboard-footer"><span>KaamHub · Good help, closer to home.</span><Link href="/customer">Back to your dashboard</Link></footer>
    </main>
  </div>;
}
