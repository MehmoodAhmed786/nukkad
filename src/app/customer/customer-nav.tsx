"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, House, LogOut, UserRound } from "lucide-react";
import { logoutUser } from "@/lib/actions/auth";

type CustomerNavProps = {
  fullName: string;
  avatarUrl: string | null;
  activePage?: "home" | "services";
};

export default function CustomerNav({ fullName, avatarUrl, activePage = "home" }: CustomerNavProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const initials = fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "K";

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
        <Link href="/customer#my-jobs">My Jobs</Link>
        <Link href="/customer#post-job" className="customer-nav-post">Post a Job</Link>
        <Link href="/customer#profile">My Profile</Link>
      </nav>
      <div className="customer-nav-tools">
        <button className="customer-notification" type="button" disabled aria-label="Notifications are not available yet" title="Notifications are not connected yet">
          <Bell size={18} /><span className="customer-notification-dot" />
        </button>
        <details className="customer-user-menu">
          <summary aria-label="Open customer profile menu">
            <span className="customer-avatar">{avatarUrl ? <span style={{ backgroundImage: `url(${avatarUrl})` }} /> : initials}</span>
            <span className="customer-avatar-name">{fullName}</span>
            <ChevronDown size={15} />
          </summary>
          <div className="customer-user-popover">
            <div className="customer-user-summary"><UserRound size={16} /><span>{fullName}<small>Customer account</small></span></div>
            <Link href="/customer#profile">My Profile</Link>
            {error && <p className="customer-menu-error" role="alert">{error}</p>}
            <button type="button" onClick={handleLogout} disabled={loading}><LogOut size={15} />{loading ? "Logging out…" : "Log out"}</button>
          </div>
        </details>
      </div>
    </div>
    <nav className="customer-mobile-links" aria-label="Customer mobile navigation">
      <Link href="/customer" className={activePage === "home" ? "customer-nav-active" : undefined}>Home</Link>
      <Link href="/customer/services" className={activePage === "services" ? "customer-nav-active" : undefined}>Browse</Link>
      <Link href="/customer#my-jobs">My Jobs</Link>
      <Link href="/customer#post-job">Post a Job</Link>
      <Link href="/customer#profile">Profile</Link>
    </nav>
  </header>;
}
