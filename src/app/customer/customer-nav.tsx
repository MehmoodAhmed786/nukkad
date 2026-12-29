"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, House, LogOut, UserRound } from "lucide-react";
import { logoutUser } from "@/lib/actions/auth";
import DashboardMobileMenu, { type DashboardMobileLink } from "@/components/dashboard-mobile-menu";

type CustomerNavProps = {
  fullName: string;
  avatarUrl: string | null;
  activePage?: "home" | "services" | "jobs" | "applications" | "messages" | "payments" | "activity" | "profile" | "settings";
};

export default function CustomerNav({ fullName, avatarUrl, activePage = "home" }: CustomerNavProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const initials = fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "K";
  const mobileLinks: DashboardMobileLink[] = [
    { href: "/customer", label: "Home", active: activePage === "home" },
    { href: "/customer/services", label: "Browse Services", active: activePage === "services" },
    { href: "/customer/jobs", label: "My Jobs", active: activePage === "jobs" },
    { href: "/customer/applications", label: "Applications", active: activePage === "applications" },
    { href: "/customer/messages", label: "Messages", active: activePage === "messages" },
    { href: "/customer/payments", label: "Payments", active: activePage === "payments" },
    { href: "/customer#post-job", label: "Post a Job", emphasis: true },
    { href: "/customer/profile", label: "My Profile", active: activePage === "profile" },
    { href: "/customer/settings", label: "Settings", active: activePage === "settings" },
  ];

  async function handleLogout() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await logoutUser();
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Could not log out right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <header className="customer-topbar">
    <div className="customer-topbar-main">
      <Link href="/customer" className="customer-brand" aria-label="KaamHub customer home">
        <span className="customer-brand-mark"><House size={18} strokeWidth={2.3} /></span>
        <span>kaam<span>hub</span><i>.</i></span>
      </Link>
      <nav className="customer-nav-links" aria-label="Customer navigation">
        <Link href="/customer" className={activePage === "home" ? "customer-nav-active" : undefined}>Home</Link>
        <Link href="/customer/services" className={activePage === "services" ? "customer-nav-active" : undefined}>Browse Services</Link>
        <Link href="/customer/jobs" className={activePage === "jobs" ? "customer-nav-active" : undefined}>My Jobs</Link>
        <Link href="/customer/applications" className={activePage === "applications" ? "customer-nav-active" : undefined}>Applications</Link>
        <Link href="/customer/messages" className={activePage === "messages" ? "customer-nav-active" : undefined}>Messages</Link>
        <Link href="/customer/payments" className={activePage === "payments" ? "customer-nav-active" : undefined}>Payments</Link>
        <Link href="/customer#post-job" className="customer-nav-post">Post a Job</Link>
        <Link href="/customer/profile" className={activePage === "profile" ? "customer-nav-active" : undefined}>My Profile</Link>
        <Link href="/customer/settings" className={activePage === "settings" ? "customer-nav-active" : undefined}>Settings</Link>
      </nav>
      <div className="customer-nav-tools">
        <Link
          className={activePage === "activity" ? "customer-notification customer-notification-active" : "customer-notification"}
          href="/customer/notifications"
          aria-label="Recent activity"
          title="Recent activity"
          aria-current={activePage === "activity" ? "page" : undefined}
        >
          <Bell size={18} aria-hidden="true" />
        </Link>
        <details className="customer-user-menu">
          <summary aria-label="Open customer profile menu">
            <span className="customer-avatar">{avatarUrl ? <span style={{ backgroundImage: `url(${avatarUrl})` }} /> : initials}</span>
            <span className="customer-avatar-name">{fullName}</span>
            <ChevronDown size={15} />
          </summary>
          <div className="customer-user-popover">
            <div className="customer-user-summary"><UserRound size={16} /><span>{fullName}<small>Customer account</small></span></div>
            <Link href="/customer/payments">Payments</Link>
            <Link href="/customer/profile">My Profile</Link>
            {error && <p className="customer-menu-error" role="alert">{error}</p>}
            <button type="button" onClick={handleLogout} disabled={loading}><LogOut size={15} />{loading ? "Logging out…" : "Log out"}</button>
          </div>
        </details>
        <DashboardMobileMenu label="Customer navigation" links={mobileLinks} />
      </div>
    </div>
  </header>;
}
