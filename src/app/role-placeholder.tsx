import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, House } from "lucide-react";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyRoles } from "@/lib/actions/roles";

export default async function RolePlaceholder({ role }: { role: "customer" | "expert" }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const result = await getMyRoles();
  const roles: string[] = result.success ? result.roles as string[] : [];
  if (result.success && roles.includes("admin")) redirect("/admin");
  const hasBoth = result.success && (roles.includes("both") || (roles.includes("hirer") && roles.includes("worker")));
  const allowed = result.success && (role === "customer"
    ? roles.includes("hirer") || roles.includes("both")
    : roles.includes("worker") || roles.includes("both"));

  return <main className="destination-page"><div className="destination-card"><span className="auth-brand-mark"><House size={20} /></span><span className="auth-form-kicker">KAAMHUB · {role === "customer" ? "CUSTOMER" : "EXPERT"} SPACE</span><h1>{allowed ? `Welcome${user.user_metadata?.full_name ? `, ${user.user_metadata.full_name}` : ""}.` : "This section isn’t available for this account."}</h1><p>{allowed ? `Your ${role} account is connected. The ${role} dashboard is coming in a later phase.` : "Sign in with an account that has the matching role, or return to the KaamHub home page."}</p><Link className="button" href={allowed ? "/" : "/login"}>{allowed ? "Back to KaamHub" : "Go to login"}<ArrowRight size={16} /></Link>{allowed && hasBoth && <Link className="destination-switch" href={role === "customer" ? "/expert" : "/customer"}>Open the {role === "customer" ? "Expert" : "Customer"} section <ArrowRight size={15} /></Link>}</div></main>;
}



