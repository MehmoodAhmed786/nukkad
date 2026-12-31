"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2 } from "lucide-react";
import {
  getWorkerNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/lib/actions/notifications";
import styles from "./notifications.module.css";
import WorkerNotificationsLoading from "./loading";

type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  created_at: string;
  read_at: string | null;
  related_id: string | null;
};

type NotificationsState = {
  data: Notification[] | null;
  loading: boolean;
  error: string | null;
  unreadCount: number;
  markAllLoading: boolean;
};

function formatDateAgo(createdAt: string): string {
  const created = new Date(createdAt);
  const now = new Date();
  const diffMinutes = Math.floor((now.getTime() - created.getTime()) / 60000);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays >= 1) {
    return `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`;
  }
  if (diffHours >= 1) {
    return `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
  }
  if (diffMinutes >= 1) {
    return `${diffMinutes} ${diffMinutes === 1 ? "minute" : "minutes"} ago`;
  }
  return "just now";
}

function isValidInternalLink(href: string): boolean {
  if (!href) return false;
  try {
    const base = window.location.origin;
    const pathname = new URL(href, base).pathname;
    return pathname.startsWith("/worker/") && !new URL(href, base).hostname;
  } catch {
    return false;
  }
}

export default function WorkerNotifications() {
  const [state, setState] = useState<NotificationsState>({
    data: null,
    loading: true,
    error: null,
    unreadCount: 0,
    markAllLoading: false,
  });

  useEffect(
    /* eslint-disable react-hooks/exhaustive-deps */
    () => {
      async function load() {
        setState({ ...state, loading: true });

        const [notificationsResult, unreadCountResult] = await Promise.all([
          getWorkerNotifications(),
          getUnreadNotificationCount(),
        ]);

        if (!notificationsResult.success) {
          setState({
            ...state,
            loading: false,
            error: "Could not load notifications.",
          });
          return;
        }

        if (!unreadCountResult.success) {
          setState({
            ...state,
            loading: false,
            error: "Could not load unread count.",
          });
          return;
        }

        setState({
          data: notificationsResult.notifications,
          loading: false,
          error: null,
          unreadCount: unreadCountResult.count,
          markAllLoading: false,
        });
      }

      load();
    },
    []
  );

  // Handle mark as read
  const handleMarkAsRead = async (notificationId: string) => {
    const result = await markNotificationAsRead(notificationId);

    if (result.success) {
      const [notificationsResult, unreadCountResult] = await Promise.all([
        getWorkerNotifications(),
        getUnreadNotificationCount(),
      ]);

      if (notificationsResult.success) {
        setState({
          ...state,
          data: notificationsResult.notifications,
          unreadCount: unreadCountResult.count,
          markAllLoading: false,
        });
      }
    }
  };

  // Handle mark all as read
  const handleMarkAllAsRead = async () => {
    setState({
      ...state,
      markAllLoading: true,
    });

    const result = await markAllNotificationsAsRead();

    if (result.success) {
      const [notificationsResult, unreadCountResult] = await Promise.all([
        getWorkerNotifications(),
        getUnreadNotificationCount(),
      ]);

      if (notificationsResult.success) {
        setState({
          ...state,
          data: notificationsResult.notifications,
          unreadCount: unreadCountResult.count,
          markAllLoading: false,
        });
      }
    } else {
      setState({
        ...state,
        markAllLoading: false,
      });
    }
  };

  // Initial error state
  if (state.error) {
    return (
      <main className={styles.page} role="alert">
        <div className={styles.pageHeader}>
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Notifications</h1>
        </div>
        <div className={styles.stateCard} role="alert">
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Your notifications could not be loaded</h1>
          <p>{state.error}</p>
          <Link className={styles.backLink} href="/worker/dashboard">
            Back to dashboard
          </Link>
        </div>
      </main>
    );
  }

  // Loading state
  if (state.loading) {
    return <WorkerNotificationsLoading />;
  }

  // No notifications
  if (!state.data || state.data.length === 0) {
    return (
      <main className={styles.page}>
        <div className={styles.pageHeader}>
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Notifications</h1>
        </div>
        <div className={styles.emptyState}>
          <div className={styles.emptyStateIcon} aria-hidden="true" />
          <h2>No notifications</h2>
          <p>You havent received any notifications yet.</p>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.pageHeader}>
        <span className={styles.eyebrow}>Worker workspace</span>
        <h1>Notifications</h1>
        <span className={styles.eyebrow}>
          {state.unreadCount} {state.unreadCount === 1 ? "unread" : "unreads"}
        </span>
      </div>

      <div className={styles.notificationList}>
        {state.data.map((notification) => {
          const isUnread = notification.read_at === null;
          const dotClass =
            isUnread ? styles.notificationDot + " unread" : styles.notificationDot + " read";
          const itemClass = isUnread
            ? styles.notificationItem + " unread"
            : styles.notificationItem + " read";

          // Parse the link safely - only navigate to valid internal worker routes
          const safeLink = isValidInternalLink(notification.link)
            ? notification.link
            : "/worker/dashboard";

          return (
            <div
              key={notification.id}
              className={itemClass}
              role="alert"
              aria-live="polite"
            >
              <div className={dotClass} />
              <div className={styles.notificationContent}>
                <div className={styles.notificationTitle}>
                  {notification.title}
                </div>
                <p className={styles.notificationMessage}>
                  {notification.message}
                </p>
                <div className={styles.notificationMeta}>
                  <span>
                    {formatDateAgo(notification.created_at)}
                  </span>
                  {notification.related_id && (
                    <Link
                      className={styles.notificationLink}
                      href={safeLink}
                      target="_self"
                      rel="noopener noreferrer"
                    >
                      View details
                    </Link>
                  )}
                </div>
              </div>

              {isUnread && (
                <button
                  type="button"
                  onClick={() => handleMarkAsRead(notification.id)}
                  className={styles.markAllButton}
                  aria-label="Mark notification as read"
                >
                  Mark as read
                </button>
              )}
            </div>
          );
        })}
      </div>

      {state.unreadCount > 0 && (
        <button
          type="button"
          onClick={handleMarkAllAsRead}
          className={styles.markAllButton}
          disabled={state.markAllLoading}
          aria-label="Mark all notifications as read"
        >
          {state.markAllLoading ? (
            <span>
              <Loader2 size={16} aria-hidden="true" /> Marking all as read…
            </span>
          ) : (
            <>
              <Check size={12} aria-hidden="true" /> Mark all as read
            </>
          )}
        </button>
      )}
    </main>
  );
}