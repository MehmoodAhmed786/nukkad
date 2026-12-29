"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, BriefcaseBusiness, ChevronDown, Menu, MessageCircle, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { logoutUser } from "@/lib/actions/auth";
import { getMyConversations } from "@/lib/actions/chat";
import { getUnreadNotificationCount } from "@/lib/actions/notifications";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import { useNavigationBlocker } from "./navigation-blocker";
import styles from "./worker-dashboard.module.css";

type WorkerNavbarProps = {
  sessionState: "authenticated" | "signed-out" | "error";
  userName: string | null;
  userEmail: string | null;
  avatarUrl: string | null;
};

const LOGOUT_ERROR_MESSAGE = "You could not be logged out right now. Please try again.";

const PROFILE_MENU_LINK_STYLE: CSSProperties = {
  display: "flex",
  width: "100%",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  padding: "11px 12px",
  border: 0,
  borderRadius: 9,
  background: "transparent",
  color: "var(--text)",
  cursor: "pointer",
  font: "inherit",
  fontSize: 13,
  textAlign: "left",
  transition: "background 160ms ease, color 160ms ease",
};

function handleProfileMenuLinkEnter(event: React.MouseEvent<HTMLAnchorElement>) {
  event.currentTarget.style.background = "var(--beige)";
  event.currentTarget.style.color = "var(--brown-dark)";
}

function handleProfileMenuLinkLeave(event: React.MouseEvent<HTMLAnchorElement>) {
  event.currentTarget.style.background = "transparent";
  event.currentTarget.style.color = "var(--text)";
}

type WorkerNavItem = {
  label: string;
  href: string;
  available: boolean;
  icon?: typeof MessageCircle;
};

const navigation: WorkerNavItem[] = [
  { label: "Home", href: "/worker/dashboard", available: true },
  { label: "Browse Jobs", href: "/worker/jobs", available: true },
  { label: "My Applications", href: "/worker/applications", available: true },
  { label: "Chat", href: "/worker/chat", available: true, icon: MessageCircle },
  { label: "Payments", href: "/worker/payments", available: true },
  { label: "Reviews", href: "/worker/reviews", available: true },
  { label: "My Skills", href: "/worker/skills", available: true },
];

function totalUnread(conversations: { unread_count: number }[]) {
  return conversations.reduce(
    (sum, conversation) =>
      sum + (Number.isFinite(conversation.unread_count) ? conversation.unread_count : 0),
    0,
  );
}

export function WorkerNavbar({
  sessionState,
  userName,
  userEmail,
  avatarUrl,
}: WorkerNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { confirmNavigation } = useNavigationBlocker();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const loggingOutRef = useRef(false);
  const chatRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  useEffect(() => {
    if (sessionState !== "authenticated") return;
    let cancelled = false;
    getUnreadNotificationCount()
      .then((result) => {
        if (!cancelled && result.success) {
          setUnreadCount(result.count);
        }
      })
      .catch(() => {
        // Ignore unread-count fetch failures; the bell will simply not show a badge.
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, sessionState]);

  useEffect(() => {
    if (sessionState !== "authenticated") {
      return;
    }

    let cancelled = false;
    getMyConversations()
      .then((result) => {
        if (cancelled || !result.success) return;
        setChatUnreadCount(totalUnread(result.conversations));
      })
      .catch(() => {
        // Ignore badge refresh failures; the Chat link remains usable.
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, sessionState]);

  useEffect(() => {
    if (sessionState !== "authenticated") return;

    let cancelled = false;
    const supabase = createBrowserSupabaseClient();

    const refreshChatUnread = () => {
      getMyConversations()
        .then((result) => {
          if (cancelled || !result.success) return;
          setChatUnreadCount(totalUnread(result.conversations));
        })
        .catch(() => {
          // Ignore realtime badge refresh failures.
        });
    };

    const scheduleRefresh = () => {
      if (chatRefreshTimerRef.current) clearTimeout(chatRefreshTimerRef.current);
      chatRefreshTimerRef.current = setTimeout(refreshChatUnread, 250);
    };

    const channel = supabase
      .channel(`worker-chat-navbar-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        scheduleRefresh,
      )
      .subscribe();

    const handleChatUpdated = () => refreshChatUnread();
    window.addEventListener("worker-chat-updated", handleChatUpdated);

    return () => {
      cancelled = true;
      if (chatRefreshTimerRef.current) {
        clearTimeout(chatRefreshTimerRef.current);
        chatRefreshTimerRef.current = null;
      }
      window.removeEventListener("worker-chat-updated", handleChatUpdated);
      void supabase.removeChannel(channel);
    };
  }, [sessionState]);

  const displayName = userName?.trim() || userEmail || "Worker account";
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "W";

  function handleNavigation(
    event: { preventDefault: () => void },
    onConfirmed?: () => void,
  ) {
    if (!confirmNavigation()) {
      event.preventDefault();
      return;
    }

    onConfirmed?.();
  }

  async function handleLogout() {
    if (loggingOutRef.current) return;
    if (!confirmNavigation()) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    setLogoutError("");
    try {
      const result = await logoutUser();
      if (!result.success) {
        setLogoutError(LOGOUT_ERROR_MESSAGE);
        return;
      }
      setProfileOpen(false);
      router.push("/");
      router.refresh();
    } catch {
      setLogoutError(LOGOUT_ERROR_MESSAGE);
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);
    }
  }

  function renderNavigation(mobile = false) {
    return navigation.map((item) => {
      const active = item.href !== null && (
        pathname === item.href ||
        (item.href === "/worker/jobs" && pathname.startsWith("/worker/jobs/")) ||
        (item.href === "/worker/chat" && pathname.startsWith("/worker/chat/"))
      );
      const className = [
        styles.navItem,
        active ? styles.navItemActive : "",
        !item.available ? styles.navItemUnavailable : "",
      ]
        .filter(Boolean)
        .join(" ");
      const itemUnread =
        item.href === "/worker/chat" && sessionState === "authenticated" ? chatUnreadCount : 0;
      const Icon = item.icon;

      if (item.href && item.available) {
        return (
          <Link
            key={item.label}
            href={item.href}
            className={className}
            aria-current={active ? "page" : undefined}
            aria-label={itemUnread > 0 ? `${item.label}, ${itemUnread} unread` : undefined}
            onNavigate={(event) => handleNavigation(event, () => mobile && setMobileOpen(false))}
          >
            {Icon && <Icon size={15} aria-hidden="true" />}
            <span>{item.label}</span>
            {itemUnread > 0 && (
              <span className={styles.navBadge}>{itemUnread > 9 ? "9+" : itemUnread}</span>
            )}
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
          {Icon && <Icon size={15} aria-hidden="true" />}
          <span>{item.label}</span>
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
          onNavigate={handleNavigation}
        >
          <Image
            src="/kaamhub-logo.webp"
            alt="KaamHub"
            width={289}
            height={135}
            priority
            className={styles.brandLogoLight}
          />
          <Image
            src="/kaamhub-logo-dark.webp"
            alt="KaamHub"
            width={289}
            height={135}
            priority
            className={styles.brandLogoDark}
          />
          <span className={styles.brandDivider} aria-hidden="true" />
          <span className={styles.brandRole}>Worker</span>
        </Link>

        <nav className={styles.desktopNav} aria-label="Worker navigation">
          {renderNavigation()}
        </nav>

        <div className={styles.actions}>
          {sessionState === "authenticated" && (
            <Link
              href="/worker/notifications"
              className={styles.notificationBell}
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount > 9 ? "9+" : unreadCount} unread`
                  : "Notifications"
              }
              onNavigate={(event) => handleNavigation(event)}
            >
              <Bell className={styles.notificationBellIcon} size={18} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className={styles.notificationBadge}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          )}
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
                    <Link
                      href="/worker/profile"
                      style={PROFILE_MENU_LINK_STYLE}
                      onMouseEnter={handleProfileMenuLinkEnter}
                      onMouseLeave={handleProfileMenuLinkLeave}
                      onNavigate={(event) => handleNavigation(event, () => setProfileOpen(false))}
                    >
                      My Profile
                    </Link>
                    <Link
                      href="/worker/profile?edit=true"
                      style={PROFILE_MENU_LINK_STYLE}
                      onMouseEnter={handleProfileMenuLinkEnter}
                      onMouseLeave={handleProfileMenuLinkLeave}
                      onClick={() => setProfileOpen(false)}
                    >
                      Edit Profile
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmNavigation()) return;
                        setProfileOpen(false);
                        router.push("/worker/settings");
                      }}
                    >
                      Settings
                    </button>
                  </>
                )}
                {sessionState !== "signed-out" && (
                  <>
                    <div className={styles.menuDivider} />
                    {logoutError && (
                      <p className={styles.logoutError} role="alert">
                        {logoutError}
                      </p>
                    )}
                    <button type="button" onClick={handleLogout} disabled={loggingOut}>
                      {loggingOut ? "Logging out…" : "Logout"}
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
