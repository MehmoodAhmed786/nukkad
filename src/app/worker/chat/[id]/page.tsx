"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, MessageCircle, Send } from "lucide-react";
import {
  getConversationMessages,
  getMyConversations,
  markConversationRead,
  sendChatMessage,
} from "@/lib/actions/chat";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { ChatConversation, ChatMessage } from "@/lib/types/chat";
import styles from "../chat.module.css";

const MAX_MESSAGE_LENGTH = 2000;
const MESSAGE_PAGE_SIZE = 30;

function notifyChatUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("worker-chat-updated"));
  }
}

function messageTime(value: string) {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortMessages(messages: ChatMessage[]) {
  return [...messages].sort((a, b) => {
    const timeDiff = messageTime(a.created_at) - messageTime(b.created_at);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return sortMessages([...byId.values()]);
}

function formatMessageTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const time = new Intl.DateTimeFormat("en-PK", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);

  if (date.toDateString() === now.toDateString()) return time;

  const day = new Intl.DateTimeFormat("en-PK", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);

  return `${day}, ${time}`;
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

function statusLabel(status: string) {
  if (!status) return "Unknown";
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ConversationThread() {
  const params = useParams<{ id: string }>();
  const conversationId = params.id;

  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const sendingRef = useRef(false);
  const shouldScrollRef = useRef(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const markConversationAsRead = useCallback(async (id: string) => {
    try {
      const result = await markConversationRead(id);
      if (result.success) notifyChatUpdated();
    } catch {
      // Marking read is best-effort; the thread remains usable if it fails.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setConversation(null);
      setMessages([]);
      setHasMore(false);
      setOlderError(null);
      setSendError(null);
      setDraft("");
      setSending(false);
      setLoadingOlder(false);
      sendingRef.current = false;
      shouldScrollRef.current = true;

      if (!conversationId) {
        if (!cancelled) {
          setError("Conversation not found.");
          setLoading(false);
        }
        return;
      }

      try {
        const [conversationsResult, messagesResult] = await Promise.all([
          getMyConversations(),
          getConversationMessages({ conversationId, limit: MESSAGE_PAGE_SIZE }),
        ]);
        if (cancelled) return;

        if (!conversationsResult.success) {
          setError(conversationsResult.error);
          setLoading(false);
          return;
        }

        const found = conversationsResult.conversations.find(
          (item) => item.conversation_id === conversationId,
        );
        if (!found) {
          setError("This conversation was not found or is not available to your account.");
          setLoading(false);
          return;
        }

        setConversation(found);

        if (!messagesResult.success) {
          setError(messagesResult.error);
          setLoading(false);
          return;
        }

        setMessages(sortMessages(messagesResult.messages));
        setHasMore(messagesResult.hasMore);
        setLoading(false);
        void markConversationAsRead(conversationId);
      } catch {
        if (!cancelled) {
          setError("Conversation could not be loaded right now. Please try again.");
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [conversationId, reloadKey, markConversationAsRead]);

  useEffect(() => {
    if (loading || !conversation || !shouldScrollRef.current) return;
    shouldScrollRef.current = false;
    const frame = requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ block: "end" });
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, conversation, messages.length]);

  const refreshLatestMessages = useCallback(async () => {
    if (!conversationId) return;

    try {
      const result = await getConversationMessages({
        conversationId,
        limit: MESSAGE_PAGE_SIZE,
      });
      if (!mountedRef.current || !result.success) return;

      setMessages((current) => {
        const knownIds = new Set(current.map((message) => message.id));
        const hasNewMessage = result.messages.some((message) => !knownIds.has(message.id));
        if (hasNewMessage) shouldScrollRef.current = true;
        return mergeMessages(current, result.messages);
      });

      void markConversationAsRead(conversationId);
    } catch {
      // Realtime refresh is best-effort and retried on the next message event.
    }
  }, [conversationId, markConversationAsRead]);

  useEffect(() => {
    if (!conversation) return;

    const supabase = createBrowserSupabaseClient();
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const activeConversationId = conversation.conversation_id;

    const channel = supabase
      .channel(
        `worker-chat-thread-${activeConversationId}-${Math.random().toString(36).slice(2)}`,
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeConversationId}`,
        },
        () => {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            void refreshLatestMessages();
          }, 150);
        },
      )
      .subscribe();

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [conversation, refreshLatestMessages]);

  async function handleLoadOlder() {
    if (loadingOlder || messages.length === 0 || !conversationId) return;
    const oldestMessage = messages[0];

    setLoadingOlder(true);
    setOlderError(null);
    shouldScrollRef.current = false;

    try {
      const result = await getConversationMessages({
        conversationId,
        beforeCreatedAt: oldestMessage.created_at,
        beforeId: oldestMessage.id,
        limit: MESSAGE_PAGE_SIZE,
      });
      if (!mountedRef.current) return;

      if (!result.success) {
        setOlderError(result.error);
        return;
      }

      setMessages((current) => mergeMessages(current, result.messages));
      setHasMore(result.hasMore);
    } catch {
      if (mountedRef.current) {
        setOlderError("Older messages could not be loaded. Please try again.");
      }
    } finally {
      if (mountedRef.current) setLoadingOlder(false);
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingRef.current || !conversationId) return;

    const body = draft.trim();
    if (!body) {
      setSendError("Write a message before sending.");
      return;
    }
    if (body.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setSendError(null);

    try {
      const result = await sendChatMessage({ conversationId, body });
      if (!mountedRef.current) return;

      if (!result.success) {
        setSendError(result.error);
        return;
      }

      setDraft("");
      shouldScrollRef.current = true;
      setMessages((current) => mergeMessages(current, result.messages));
      notifyChatUpdated();
    } catch {
      if (mountedRef.current) {
        setSendError("The message could not be sent. Please try again.");
      }
    } finally {
      sendingRef.current = false;
      if (mountedRef.current) setSending(false);
    }
  }

  if (loading) {
    return (
      <div className={styles.page}>
        <Link className={styles.backLink} href="/worker/chat">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Messages
        </Link>
        <section className={styles.statePanel} role="status" aria-live="polite">
          <span className={styles.stateIcon} aria-hidden="true">
            <Loader2 className={styles.spinner} size={20} />
          </span>
          <h2>Loading conversation…</h2>
          <p>Fetching the thread and its messages.</p>
        </section>
      </div>
    );
  }

  if (error || !conversation) {
    return (
      <div className={styles.page}>
        <Link className={styles.backLink} href="/worker/chat">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Messages
        </Link>
        <section className={styles.statePanel} role="alert">
          <span className={styles.stateIcon} aria-hidden="true">
            <MessageCircle size={20} />
          </span>
          <h2>Conversation could not be opened</h2>
          <p>{error ?? "This conversation was not available."}</p>
          <div className={styles.stateActions}>
            <button
              className={styles.primaryButton}
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              Try again
            </button>
            <Link className={styles.secondaryButton} href="/worker/chat">
              Back to Messages
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const counterpartName = conversation.counterpart_name?.trim() || "Customer";
  const location = [conversation.counterpart_area, conversation.counterpart_city]
    .filter(Boolean)
    .join(", ");

  return (
    <div className={styles.page}>
      <Link className={styles.backLink} href="/worker/chat">
        <ArrowLeft size={15} aria-hidden="true" /> Back to Messages
      </Link>

      <section className={styles.threadHeader} aria-label="Conversation details">
        <div className={styles.threadIdentity}>
          <span className={`${styles.avatar} ${styles.avatarLarge}`} aria-hidden="true">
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

          <div className={styles.counterpartMeta}>
            <span className={styles.eyebrow}>Conversation with</span>
            <h1>{counterpartName}</h1>
            <p className={styles.counterpartLocation}>
              {location || "Customer location not shared"}
            </p>
            {conversation.counterpart_bio && (
              <p className={styles.counterpartBio}>{conversation.counterpart_bio}</p>
            )}
          </div>
        </div>

        <div className={styles.jobContext}>
          <span className={styles.jobLabel}>Job</span>
          <strong>{conversation.job_title}</strong>
          <div className={styles.statusRow}>
            <span className={styles.statusPill}>{statusLabel(conversation.job_status)}</span>
            <span className={styles.statusPill}>
              Application {statusLabel(conversation.application_status)}
            </span>
          </div>
        </div>
      </section>

      <section className={styles.threadShell} aria-label={`Messages with ${counterpartName}`}>
        <div className={styles.messagesArea}>
          {messages.length === 0 ? (
            <div className={styles.emptyThread} role="status">
              <strong>No messages yet</strong>
              <p>Send the first message to start the conversation about this job.</p>
            </div>
          ) : (
            <div className={styles.messageList}>
              {hasMore && (
                <div className={styles.olderRow}>
                  <button
                    className={styles.olderButton}
                    type="button"
                    onClick={() => void handleLoadOlder()}
                    disabled={loadingOlder}
                  >
                    {loadingOlder && <Loader2 className={styles.spinner} size={13} aria-hidden="true" />}
                    {loadingOlder ? "Loading older messages…" : "Load older messages"}
                  </button>
                </div>
              )}

              {olderError && (
                <p className={styles.errorBanner} role="status">
                  {olderError}
                </p>
              )}

              {messages.map((message) => {
                const isOwn = message.sender_id === conversation.professional_id;
                const timestamp = formatMessageTimestamp(message.created_at);

                return (
                  <div
                    key={message.id}
                    className={`${styles.messageRow} ${isOwn ? styles.messageRowOwn : styles.messageRowOther}`}
                  >
                    <div
                      className={`${styles.messageBubble} ${isOwn ? styles.messageBubbleOwn : styles.messageBubbleOther}`}
                    >
                      <p className={styles.messageBody}>{message.body}</p>
                      <span className={styles.messageMeta}>
                        {isOwn ? "You" : counterpartName}
                        {timestamp ? ` · ${timestamp}` : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <form className={styles.composer} onSubmit={handleSend}>
          {sendError && (
            <p className={styles.errorBanner} role="alert">
              {sendError}
            </p>
          )}
          <textarea
            className={styles.composerTextarea}
            aria-label="Message"
            placeholder={`Write a message to ${counterpartName}…`}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => {
              setDraft(event.target.value);
              if (sendError) setSendError(null);
            }}
            disabled={sending}
          />
          <div className={styles.composerFooter}>
            <span className={styles.composerHint}>
              Messages are private between you and the customer for this job.
            </span>
            <span
              className={
                draft.length > MAX_MESSAGE_LENGTH ? styles.composerCountOver : styles.composerCount
              }
            >
              {draft.length}/{MAX_MESSAGE_LENGTH}
            </span>
            <button
              className={styles.sendButton}
              type="submit"
              disabled={sending || !draft.trim()}
            >
              {sending ? (
                <Loader2 className={styles.spinner} size={15} aria-hidden="true" />
              ) : (
                <Send size={15} aria-hidden="true" />
              )}
              {sending ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ConversationThreadLoading() {
  return (
    <div className={styles.page}>
      <Link className={styles.backLink} href="/worker/chat">
        <ArrowLeft size={15} aria-hidden="true" /> Back to Messages
      </Link>
      <section className={styles.statePanel} role="status" aria-live="polite">
        <span className={styles.stateIcon} aria-hidden="true">
          <Loader2 className={styles.spinner} size={20} />
        </span>
        <h2>Loading conversation…</h2>
        <p>Fetching the thread and its messages.</p>
      </section>
    </div>
  );
}

export default function WorkerChatThreadPage() {
  return (
    <Suspense fallback={<ConversationThreadLoading />}>
      <ConversationThread />
    </Suspense>
  );
}