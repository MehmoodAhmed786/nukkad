import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight, Sparkles, UsersRound } from "lucide-react";
import Link from "next/link";
import CustomerNav from "@/app/customer/customer-nav";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getCategories } from "@/lib/actions/categories";
import { getMyRoles } from "@/lib/actions/roles";
import RolePlaceholder from "@/app/role-placeholder";
import ServicesExplorer from "./services-explorer";

export default function ServicesPage() {
  return <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Finding services for you…</div></main>}><ServicesPageContent /></Suspense>;
}

async function ServicesPageContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? roleResult.roles as string[] : [];
  if (roles.includes("admin")) redirect("/admin");
  if (!roleResult.success || (!roles.includes("hirer") && !roles.includes("both"))) return <RolePlaceholder role="customer" />;

  const [profileResult, categoryResult] = await Promise.all([getMyProfile(), getCategories()]);
  const profile = profileResult.success ? profileResult.profile : null;
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const fullName = profile?.full_name?.trim() || metadataName || "there";

  return <div className="customer-dashboard">
    <CustomerNav fullName={fullName} avatarUrl={profile?.avatar_url ?? null} activePage="services" />
    <main className="customer-dashboard-main customer-services-main">
      <section className="services-hero" aria-labelledby="services-title">
        <div className="services-hero-copy">
          <span className="customer-eyebrow"><span /> A LITTLE HELP GOES A LONG WAY</span>
          <h1 id="services-title">Find the Right Service for Your Needs</h1>
          <p>Explore the services available on KaamHub and find a good place to start.</p>
          <Link className="customer-button customer-button-primary services-hero-link" href="#category-list-title">Explore service categories <ArrowRight size={16} /></Link>
        </div>
        <div className="services-hero-art" aria-hidden="true"><span className="services-art-orbit" /><span className="services-art-icon"><Sparkles size={27} /></span><div><small>KAAMHUB SERVICES</small><b>Make room<br />for peace of mind.</b></div></div>
      </section>

      <section className="customer-section services-listing" aria-labelledby="category-list-title">
        <div className="customer-section-heading"><div><span className="customer-eyebrow"><span /> EXPLORE WHAT’S AVAILABLE</span><h2 id="category-list-title">Service categories</h2></div><p>Choose a category to see the skills currently listed for it.</p></div>
        <ServicesExplorer categories={categoryResult.success ? categoryResult.categories : []} loadError={categoryResult.success ? null : categoryResult.error || "Categories could not be loaded."} />
      </section>

      <section className="services-discovery-note" aria-label="Expert discovery availability">
        <span><UsersRound size={20} /></span><div><h2>Looking for an expert?</h2><p>Expert profiles are not searchable yet. We’ll show professionals here when KaamHub has a customer-facing expert discovery feature.</p></div>
      </section>
      <footer className="customer-dashboard-footer"><span>KaamHub · Good help, closer to home.</span><Link href="/customer">Back to your dashboard</Link></footer>
    </main>
  </div>;
}
