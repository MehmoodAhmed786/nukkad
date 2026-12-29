"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, UserRound } from "lucide-react";
import { getMyConversations } from "@/lib/actions/chat";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { ChatConversation } from "@/lib/types/chat";
import styles from "./chat.module.css";

function formatConversationTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs >= 0 && diffMs < 60_000) return "Just now";
  if (diffMs >= 0 && diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}m ago`;
  if (diffMs >= 0 && diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)}h ago`;

  return new Intl.DateTimeFormat("en-PK", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
}

function getInitials(name: string | null) {
  const clean = name?.trim() || "Customer";
  return clean
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "C";
}

export default function WorkerChatPage() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      return await getMyConversations();
    } catch {
      return {
        success: false as const,
        error: "Your conversations could not be loaded right now. Please try again.",
      };
    }
  }, []);

  const refreshConversations = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }

    const result = await fetchConversations();
    if (!mountedRef.current) return;

    if (!result.success) {
      if (!silent) {
        setConversations([]);
        setError(result.error);
      }
    } else {
      setConversations(result.conversations);
      setError(null);
    }

    if (!silent) setLoading(false);
  }, [fetchConversations]);

  useEffect(() => {
    let cancelled = false;
    fetchConversations().then((result) => {
      if (cancelled) return;
      if (!result.success) {
        setConversations([]);
        setError(result.error);
        setLoading(false);
        return;
      }
      setConversations(result.conversations);
      setError(null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchConversations]);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        void refreshConversations(true);
      }, 220);
    };

    const channel = supabase
      .channel(`worker-chat-list-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        scheduleRefresh,
      )
      .subscribe();

    const handleChatUpdated = () => {
      void refreshConversations(true);
    };

    window.addEventListener("worker-chat-updated", handleChatUpdated);

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      window.removeEventListener("worker-chat-updated", handleChatUpdated);
      void supabase.removeChannel(channel);
    };
  }, [refreshConversations]);

  const unreadTotal = conversations.reduce(
    (total, conversation) => total + (Number.isFinite(conversation.unread_count) ? conversation.unread_count : 0),
    0,
  );

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Worker workspace</span>
          <h1>Messages</h1>
          <p>Private conversations with customers about your jobs.</p>
        </div>
        {!loading && !error && conversations.length > 0 && (
          <span className={styles.resultCount}>
            {conversations.length} {conversations.length === 1 ? "conversation" : "conversations"}
            {unreadTotal > 0 ? ` · ${unreadTotal} unread` : ""}
          </span>
        )}
      </header>

      {loading ? (
        <section className={styles.statePanel} role="status" aria-live="polite">
          <span className={styles.stateIcon} aria-hidden="true">
            <Loader2 className={styles.spinner} size={20} />
          </span>
          <h2>Loading conversations…</h2>
          <p>Fetching your private customer conversations.</p>
        </section>
      ) : error ? (
        <section className={styles.statePanel} role="alert">
          <span className={styles.stateIcon} aria-hidden="true">
            <MessageCircle size={20} />
          </span>
          <h2>Conversations couldn’t be loaded</h2>
          <p>{error}</p>
          <div className={styles.stateActions}>
            <button className={styles.primaryButton} type="button" onClick={() => void refreshConversations(false)}>
              Try again
            </button>
          </div>
        </section>
      ) : conversations.length === 0 ? (
        <section className={styles.statePanel} role="status">
          <span className={styles.stateIcon} aria-hidden="true">
            <MessageCircle size={20} />
          </span>
          <h2>No conversations yet</h2>
          <p>Open a conversation from one of your applications to message the customer about the job.</p>
          <div className={styles.stateActions}>
            <Link className={styles.primaryButton} href="/worker/applications">
              View Applications
            </Link>
          </div>
        </section>
      ) : (
        <div className={styles.conversationList}>
          {conversations.map((conversation) => {
            const counterpartName = conversation.counterpart_name?.trim() || "Customer";
            const unread = Number.isFinite(conversation.unread_count) ? conversation.unread_count : 0;
            const lastMessage = conversation.last_message_body?.trim();
            const ownLastMessage = conversation.last_message_sender_id === conversation.professional_id;
            const lastMessageTime = formatConversationTime(conversation.last_message_at);

            return (
              <Link
                key={conversation.conversation_id}
                className={`${styles.conversationCard} ${unread > 0 ? styles.conversationCardUnread : ""}`}
                href={`/worker/chat/${encodeURIComponent(conversation.conversation_id)}`}
                aria-label={`Open conversation with ${counterpartName}${unread > 0 ? `, ${unread} unread` : ""}`}
              >
                <span className={styles.avatar} aria-hidden="true">
                  {conversation.counterpart_avatar_url ? (
                    // Profile avatar URLs may come from any host; a plain image avoids remote host config.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={styles.avatarImage} src={conversation.counterpart_avatar_url} alt="" />
                  ) : (
                    <span className={styles.avatarFallback}>
                      {getInitials(conversation.counterpart_name)}
                    </span>
                  )}
                </span>

                <div className={styles.conversationMain}>
                  <div className={styles.conversationTop}>
                    <h2 className={styles.conversationName}>{counterpartName}</h2>
                    <span className={styles.conversationJob}>{conversation.job_title}</span>
                  </div>
                  <p className={styles.conversationPreview}>
                    {lastMessage
                      ? `${ownLastMessage ? "You: " : ""}${lastMessage}`
                      : "No messages yet. Start the conversation."}
                  </p>
                </div>

                <div className={styles.conversationSide}>
                  {lastMessageTime && <span className={styles.conversationTime}>{lastMessageTime}</span>}
                  {unread > 0 && (
                    <span className={styles.unreadBadge}>{unread > 9 ? "9+" : unread}</span>
                  )}
                  {unread === 0 && <UserRound size={14} aria-hidden="true" />}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}