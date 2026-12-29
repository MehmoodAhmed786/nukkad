"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  BriefcaseBusiness,
  FileText,
  House,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  Tags,
  Users,
  Wallet,
  X,
} from "lucide-react";
import styles from "../admin.module.css";

const navigation = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Users", href: "/admin/users", icon: Users },
  { label: "Jobs", href: "/admin/jobs", icon: BriefcaseBusiness },
  { label: "Applications", href: "/admin/applications", icon: FileText },
  { label: "Skill verification", href: "/admin/skills", icon: BadgeCheck },
  { label: "Categories", href: "/admin/categories", icon: Tags },
  { label: "Cancellations", href: "/admin/cancellations", icon: Ban },
  { label: "Payments", href: "/admin/payments", icon: Wallet },
];

type AdminShellProps = {
  userEmail: string;
  children: React.ReactNode;
};

export default function AdminShell({ userEmail, children }: AdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  function isActive(href: string) {
    if (href === "/admin") return pathname === "/admin";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const initials = userEmail.slice(0, 2).toUpperCase();

  return (
    <div className={styles.shell}>
      <header className={styles.mobileBar}>
        <Link href="/admin" className={styles.mobileBrand}>
          <span className={styles.brandMark}>
            <House size={17} strokeWidth={2.3} />
          </span>
          <span>
            kaam<span style={{ fontWeight: 450 }}>hub</span>
            <i style={{ color: "#b37a52", fontStyle: "normal" }}>.</i>
          </span>
        </Link>
        <button
          className={styles.menuButton}
          type="button"
          aria-label={mobileOpen ? "Close admin navigation" : "Open admin navigation"}
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar"
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </header>

      {mobileOpen && (
        <button
          className={styles.sidebarBackdrop}
          type="button"
          aria-label="Close admin navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar"
        className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ""}`}
      >
        <Link href="/admin" className={styles.brand}>
          <span className={styles.brandMark}>
            <House size={18} strokeWidth={2.3} />
          </span>
          <span className={styles.brandText}>
            kaam<span>hub</span>
            <i>.</i>
          </span>
        </Link>

        <span className={styles.adminBadge}>
          <ShieldCheck size={12} aria-hidden="true" /> Admin console
        </span>

        <nav className={styles.nav} aria-label="Admin navigation">
          <p className={styles.navLabel}>Workspace</p>
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navItem} ${active ? styles.navActive : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={17} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userCard}>
            <span className={styles.avatar} aria-hidden="true">
              {initials}
            </span>
            <span className={styles.userMeta}>
              <strong>Administrator</strong>
              <span title={userEmail}>{userEmail}</span>
            </span>
          </div>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft size={15} aria-hidden="true" /> Back to KaamHub
          </Link>
        </div>
      </aside>

      <div className={styles.content}>{children}</div>
    </div>
  );
}