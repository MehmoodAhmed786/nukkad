"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BriefcaseBusiness, ChevronDown, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { logoutUser } from "@/lib/actions/auth";
import styles from "./worker-dashboard.module.css";

type WorkerNavbarProps = {
  sessionState: "authenticated" | "signed-out" | "error";
  userName: string | null;
  userEmail: string | null;
  avatarUrl: string | null;
};

const navigation = [
  { label: "Overview", href: "/worker/dashboard", available: true },
  { label: "Browse Jobs", href: "/worker/jobs", available: true },
  { label: "My Applications", href: "/worker/applications", available: true },
  { label: "My Skills", href: "/worker/skills", available: true },
];

export function WorkerNavbar({
  sessionState,
  userName,
  userEmail,
  avatarUrl,
}: WorkerNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!profileRef.current?.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileOpen(false);
        setMobileOpen(false);
        profileButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const displayName = userName?.trim() || userEmail || "Worker account";
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "W";

  async function handleLogout() {
    const result = await logoutUser();
    if (result.success) {
      setProfileOpen(false);
      router.push("/");
      router.refresh();
    }
  }

  function renderNavigation(mobile = false) {
    return navigation.map((item) => {
      const active = item.href !== null && (
        pathname === item.href ||
        (item.href === "/worker/jobs" && pathname.startsWith("/worker/jobs/"))
      );
      const className = [
        styles.navItem,
        active ? styles.navItemActive : "",
        !item.available ? styles.navItemUnavailable : "",
      ]
        .filter(Boolean)
        .join(" ");

      if (item.href && item.available) {
        return (
          <Link
            key={item.label}
            href={item.href}
            className={className}
            aria-current={active ? "page" : undefined}
            onClick={() => mobile && setMobileOpen(false)}
          >
            {item.label}
          </Link>
        );
      }

      return (
        <span
          key={item.label}
          className={className}
          aria-disabled="true"
          title="This page is not available yet"
        >
          {item.label}
          <span className={styles.soonLabel}>Soon</span>
        </span>
      );
    });
  }

  return (
    <header className={styles.navbar}>
      <div className={styles.navInner}>
        <Link
          href="/worker/dashboard"
          className={styles.brand}
          aria-label="KaamHub worker dashboard"
        >
          <Image
            src="/kaamhub-logo.webp"
            alt="KaamHub"
            width={289}
            height={135}
            priority
          />
          <span className={styles.brandDivider} aria-hidden="true" />
          <span className={styles.brandRole}>Worker</span>
        </Link>

        <nav className={styles.desktopNav} aria-label="Worker navigation">
          {renderNavigation()}
        </nav>

        <div className={styles.actions}>
          <BriefcaseBusiness className={styles.accountMark} size={18} aria-hidden="true" />
          <div className={styles.profileWrap} ref={profileRef}>
            <button
              ref={profileButtonRef}
              type="button"
              className={styles.profileButton}
              aria-expanded={profileOpen}
              aria-label={`Account menu for ${displayName}`}
              onClick={() => setProfileOpen((open) => !open)}
            >
              {avatarUrl ? (
                // Auth metadata may contain a user-provided external avatar URL.
                // A plain image avoids requiring a configured remote image host.
                // eslint-disable-next-line @next/next/no-img-element
                <img className={styles.avatar} src={avatarUrl} alt="" />
              ) : (
                <span className={styles.avatarFallback} aria-hidden="true">
                  {initials}
                </span>
              )}
              <span className={styles.profileName}>{displayName}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>

            {profileOpen && (
              <div className={styles.profileMenu} role="group" aria-label="Profile menu">
                <div className={styles.menuIdentity}>
                  <strong>{userName?.trim() || "Worker account"}</strong>
                  {userEmail && <span>{userEmail}</span>}
                </div>
                {sessionState === "error" ? (
                  <p className={styles.sessionMessage} role="status">
                    Your sign-in could not be checked. Try again shortly.
                  </p>
                ) : sessionState === "signed-out" ? (
                  <p className={styles.sessionMessage}>
                    Sign in to access worker account details.
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/worker/profile");
                      }}
                    >
                      My Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/worker/profile?edit=true");
                      }}
                    >
                      Edit Profile
                    </button>
                  </>
                )}
                {sessionState !== "signed-out" && (
                  <>
                    <div className={styles.menuDivider} />
                    <button type="button" onClick={handleLogout}>
                      Logout
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          className={styles.mobileToggle}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          aria-controls="worker-mobile-navigation"
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {mobileOpen && (
        <nav
          id="worker-mobile-navigation"
          className={styles.mobileNav}
          aria-label="Worker navigation"
        >
          {renderNavigation(true)}
        </nav>
      )}
    </header>
  );
}
