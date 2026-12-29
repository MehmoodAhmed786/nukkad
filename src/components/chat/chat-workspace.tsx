"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCheck,
  Clock3,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  Search,
  SendHorizontal,
  Wifi,
  WifiOff,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  getConversationMessages,
  getMyConversations,
  markConversationRead,
  sendChatMessage,
} from "@/lib/actions/chat";
import {
  CHAT_MESSAGE_MAX_LENGTH,
  CHAT_MESSAGES_PAGE_SIZE,
  type ChatApplicationShortcut,
  type ChatConversation,
  type ChatMessage,
} from "@/lib/chat/types";
import { validateChatMessageBody } from "@/lib/chat/validation";
import {
  formatChatFullTime,
  formatChatListTime,
  formatChatLocation,
  formatChatMessageTime,
  getChatDisplayName,
  getChatInitials,
  mergeChatMessages,
  sortChatConversations,
} from "@/lib/chat/format";

type ConnectionState = "connecting" | "live" | "polling" | "offline";

const REALTIME_RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 16000] as const;
const EMPTY_APPLICATION_SHORTCUTS: ChatApplicationShortcut[] = [];

type ChatWorkspaceProps = {
  viewerId: string;
  initialConversations: ChatConversation[];
  initialConversationsError?: string | null;
  initialConversationId?: string | null;
  syncSelectionToUrl?: boolean;
  startableApplications?: ChatApplicationShortcut[];
  startableApplicationsError?: string | null;
};

function isChatMessageRow(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;

  return (
    typeof row.id === "string" &&
    typeof row.conversation_id === "string" &&
    typeof row.sender_id === "string" &&
    typeof row.body === "string" &&
    typeof row.created_at === "string"
  );
}

function describeConnection(state: ConnectionState) {
  switch (state) {
    case "live":
      return "Live updates on";
    case "connecting":
      return "Connecting…";
    case "polling":
      return "Auto-refresh on";
    default:
      return "Offline";
  }
}

export default function ChatWorkspace({
  viewerId,
  initialConversations,
  initialConversationsError = null,
  initialConversationId = null,
  syncSelectionToUrl = true,
  startableApplications = EMPTY_APPLICATION_SHORTCUTS,
  startableApplicationsError = null,
}: ChatWorkspaceProps) {
  const [conversations, setConversations] = useState<ChatConversation[]>(() =>
    sortChatConversations(initialConversations)
  );
  const [conversationsError, setConversationsError] = useState<string | null>(
    initialConversationsError
  );
  const [refreshingConversations, setRefreshingConversations] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (!initialConversationId) return null;
    return initialConversations.some(
      (conversation) => conversation.id === initialConversationId
    )
      ? initialConversationId
      : null;
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [connection, setConnection] = useState<ConnectionState>(() =>
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "connecting"
  );
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollToBottomRef = useRef(false);
  const preserveScrollRef = useRef<{ height: number; top: number } | null>(
    null
  );
  const activeConversationIdRef = useRef<string | null>(selectedId);
  const messageRequestRef = useRef(0);
  const olderRequestRef = useRef(0);
  const sendAttemptRef = useRef(0);
  const sendLockRef = useRef(false);
  const refreshLockRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousConnectionRef = useRef<ConnectionState>(connection);
  const conversationsRef = useRef(conversations);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const selectedConversation = useMemo(
    () => conversations.find((item) => item.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const unstartedApplications = useMemo(() => {
    const conversationApplicationIds = new Set(
      conversations.map((conversation) => conversation.application_id)
    );

    return startableApplications.filter(
      (application) => !conversationApplicationIds.has(application.applicationId)
    );
  }, [conversations, startableApplications]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredConversations = useMemo(() => {
    if (!normalizedQuery) return conversations;

    return conversations.filter((conversation) =>
      [
        conversation.counterpart_name ?? "",
        conversation.job_title,
        conversation.job_status,
        conversation.application_status,
        conversation.last_message_body ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [conversations, normalizedQuery]);

  const filteredStartableApplications = useMemo(() => {
    if (!normalizedQuery) return unstartedApplications;

    return unstartedApplications.filter((application) =>
      [
        application.professionalName ?? "",
        application.jobTitle,
        application.statusLabel,
        application.professionalCity ?? "",
        application.professionalArea ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [normalizedQuery, unstartedApplications]);

  const hasSearch = normalizedQuery.length > 0;
  const hasSearchResults =
    filteredConversations.length > 0 ||
    filteredStartableApplications.length > 0;
  const showSearch =
    conversations.length > 0 || unstartedApplications.length > 0;

  const refreshConversations = useCallback(async () => {
    if (refreshLockRef.current) return;
    refreshLockRef.current = true;
    setRefreshingConversations(true);

    try {
      const result = await getMyConversations();

      if (result.success) {
        setConversations(sortChatConversations(result.conversations));
        setConversationsError(null);
      } else {
        setConversationsError(result.error);
      }
    } catch {
      setConversationsError("Could not refresh your conversations.");
    } finally {
      refreshLockRef.current = false;
      setRefreshingConversations(false);
    }
  }, []);

  const scheduleConversationRefresh = useCallback(() => {
    if (refreshTimerRef.current) return;
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      void refreshConversations();
    }, 1500);
  }, [refreshConversations]);

  const markRead = useCallback(async (conversationId: string) => {
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId && conversation.unread_count !== 0
          ? { ...conversation, unread_count: 0 }
          : conversation
      )
    );

    const result = await markConversationRead(conversationId);
    if (!result.success) {
      // The next conversation refresh will restore the accurate unread count.
      scheduleConversationRefresh();
    }
  }, [scheduleConversationRefresh]);

  const syncLatestMessages = useCallback(async (conversationId: string) => {
    const result = await getConversationMessages({
      conversationId,
      limit: CHAT_MESSAGES_PAGE_SIZE,
    });

    if (!result.success) return;
    if (activeConversationIdRef.current !== conversationId) return;

    setMessagesError(null);

    if (result.messages.length > 0) {
      setMessages((current) => mergeChatMessages(current, result.messages));
    }

    const visible =
      typeof document !== "undefined" &&
      document.visibilityState === "visible";
    const targetConversation = conversationsRef.current.find(
      (conversation) => conversation.id === conversationId
    );
    const previousLatestTime = targetConversation?.last_message_at
      ? new Date(targetConversation.last_message_at).getTime()
      : Number.NEGATIVE_INFINITY;
    const hasNewerCounterpartMessage = result.messages.some((message) => {
      if (message.sender_id === viewerId) return false;
      const messageTime = new Date(message.created_at).getTime();
      return Number.isNaN(messageTime) || messageTime > previousLatestTime;
    });
    const shouldMarkRead =
      visible &&
      ((targetConversation?.unread_count ?? 0) > 0 ||
        hasNewerCounterpartMessage);

    const latestMessage = result.messages[result.messages.length - 1];
    if (latestMessage) {
      setConversations((current) =>
        sortChatConversations(
          current.map((conversation) => {
            if (conversation.id !== conversationId) return conversation;

            const currentLatestTime = conversation.last_message_at
              ? new Date(conversation.last_message_at).getTime()
              : Number.NEGATIVE_INFINITY;
            const latestTime = new Date(latestMessage.created_at).getTime();

            if (
              !Number.isNaN(latestTime) &&
              latestTime < currentLatestTime
            ) {
              return conversation;
            }

            return {
              ...conversation,
              last_message_body: latestMessage.body,
              last_message_at: latestMessage.created_at,
              last_message_sender_id: latestMessage.sender_id,
              updated_at: latestMessage.created_at,
            };
          })
        )
      );
    }

    if (shouldMarkRead) {
      void markRead(conversationId);
    }
  }, [markRead, viewerId]);

  const loadConversationMessages = useCallback(
    async (conversationId: string) => {
      if (activeConversationIdRef.current !== conversationId) return;

      const requestId = ++messageRequestRef.current;
      olderRequestRef.current += 1;

      setMessages([]);
      setMessagesError(null);
      setHasMore(false);
      setLoadingOlder(false);
      setOlderError(null);
      setSendError(null);
      setMessagesLoading(true);
      preserveScrollRef.current = null;
      shouldScrollToBottomRef.current = false;

      try {
        const result = await getConversationMessages({
          conversationId,
          limit: CHAT_MESSAGES_PAGE_SIZE,
        });

        if (
          requestId !== messageRequestRef.current ||
          activeConversationIdRef.current !== conversationId
        ) {
          return;
        }

        if (!result.success) {
          setMessagesError(result.error);
          return;
        }

        shouldScrollToBottomRef.current = true;
        setMessages((current) => mergeChatMessages(current, result.messages));
        setHasMore(result.hasMore);
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "visible"
        ) {
          void markRead(conversationId);
        }
      } catch {
        if (
          requestId !== messageRequestRef.current ||
          activeConversationIdRef.current !== conversationId
        ) {
          return;
        }
        setMessagesError("Could not load messages for this conversation.");
      } finally {
        if (
          requestId === messageRequestRef.current &&
          activeConversationIdRef.current === conversationId
        ) {
          setMessagesLoading(false);
        }
      }
    },
    [markRead]
  );

  // Keep the local clock/online state in sync with the browser.
  useEffect(() => {
    function handleOnline() {
      setOnline(true);
      setConnection("connecting");
    }

    function handleOffline() {
      setOnline(false);
      setConnection("offline");
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Load the selected conversation and reset message state when switching.
  useEffect(() => {
    activeConversationIdRef.current = selectedId;
    if (!selectedId) return;

    const timer = setTimeout(() => {
      if (activeConversationIdRef.current === selectedId) {
        void loadConversationMessages(selectedId);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [selectedId, loadConversationMessages]);

  // Clean up any pending debounce timer.
  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, []);

  // Realtime subscription for all accessible messages and conversation updates.
  useEffect(() => {
    if (!online) return;

    let cancelled = false;
    let client: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    let activeSubscription = 0;

    function clearReconnectTimer() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function scheduleReconnect(subscriptionId: number) {
      if (cancelled || subscriptionId !== activeSubscription) return;
      if (reconnectTimer) return;
      if (reconnectAttempts >= REALTIME_RECONNECT_DELAYS_MS.length) return;

      const delay =
        REALTIME_RECONNECT_DELAYS_MS[
          Math.min(reconnectAttempts, REALTIME_RECONNECT_DELAYS_MS.length - 1)
        ];
      reconnectAttempts += 1;

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connect(false);
      }, delay);
    }

    async function connect(isInitial: boolean) {
      if (cancelled) return;

      clearReconnectTimer();
      const subscriptionId = ++activeSubscription;

      const previousChannel = channel;
      channel = null;
      if (client && previousChannel) {
        try {
          await client.removeChannel(previousChannel);
        } catch {
          // Ignore cleanup failures; a fresh channel is still attempted below.
        }
        if (cancelled || subscriptionId !== activeSubscription) return;
      }

      if (isInitial) setConnection("connecting");

      if (!client) {
        try {
          client = createClient();
        } catch {
          if (!cancelled && subscriptionId === activeSubscription) {
            setConnection("polling");
            scheduleReconnect(subscriptionId);
          }
          return;
        }
      }

      try {
        const {
          data: { session },
        } = await client.auth.getSession();

        if (cancelled || subscriptionId !== activeSubscription) return;

        if (session?.access_token) {
          await client.realtime.setAuth(session.access_token);
        }

        if (cancelled || subscriptionId !== activeSubscription) return;
      } catch {
        if (!cancelled && subscriptionId === activeSubscription) {
          setConnection("polling");
          scheduleReconnect(subscriptionId);
        }
        return;
      }

      const nextChannel = client
        .channel(
          `chat-workspace-${viewerId}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages" },
          (payload) => {
            if (cancelled || subscriptionId !== activeSubscription) return;

            const incoming = payload.new;
            if (!isChatMessageRow(incoming)) return;

            setConversations((current) => {
              if (
                !current.some(
                  (conversation) => conversation.id === incoming.conversation_id
                )
              ) {
                scheduleConversationRefresh();
                return current;
              }

              const activeConversationId = activeConversationIdRef.current;

              return sortChatConversations(
                current.map((conversation) => {
                  if (conversation.id !== incoming.conversation_id) {
                    return conversation;
                  }

                  const isFromViewer = incoming.sender_id === viewerId;
                  const isOpen =
                    conversation.id === activeConversationId &&
                    typeof document !== "undefined" &&
                    document.visibilityState === "visible";

                  return {
                    ...conversation,
                    last_message_body: incoming.body,
                    last_message_at: incoming.created_at,
                    last_message_sender_id: incoming.sender_id,
                    updated_at: incoming.created_at,
                    unread_count:
                      isFromViewer || isOpen
                        ? 0
                        : conversation.unread_count + 1,
                  };
                })
              );
            });

            if (incoming.conversation_id !== activeConversationIdRef.current) {
              return;
            }

            const container = scrollRef.current;
            const nearBottom =
              !container ||
              container.scrollHeight - container.scrollTop - container.clientHeight <
                120;

            if (incoming.sender_id === viewerId || nearBottom) {
              shouldScrollToBottomRef.current = true;
            }

            setMessages((current) => mergeChatMessages(current, [incoming]));

            if (
              typeof document !== "undefined" &&
              document.visibilityState === "visible"
            ) {
              void markRead(incoming.conversation_id);
            }
          }
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "conversations" },
          () => {
            if (cancelled || subscriptionId !== activeSubscription) return;
            scheduleConversationRefresh();
          }
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "conversations" },
          () => {
            if (cancelled || subscriptionId !== activeSubscription) return;
            scheduleConversationRefresh();
          }
        )
        .subscribe((status, error) => {
          if (cancelled || subscriptionId !== activeSubscription) return;

          if (status === "SUBSCRIBED") {
            reconnectAttempts = 0;
            clearReconnectTimer();
            setConnection("live");
            return;
          }

          if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            if (process.env.NODE_ENV === "development" && error) {
              console.error("[chat] Realtime channel error", {
                status,
                message: error.message,
              });
            }
            setConnection("polling");
            scheduleReconnect(subscriptionId);
          }
        });

      if (cancelled || subscriptionId !== activeSubscription) {
        void client.removeChannel(nextChannel);
        return;
      }

      channel = nextChannel;
    }

    void connect(true);

    return () => {
      cancelled = true;
      activeSubscription += 1;
      clearReconnectTimer();
      const currentChannel = channel;
      channel = null;
      if (client && currentChannel) {
        void client.removeChannel(currentChannel);
      }
    };
  }, [markRead, online, scheduleConversationRefresh, viewerId]);

  // Polling fallback: fast polling while Realtime is unavailable, plus a
  // slower reconciliation poll while live so missed/silent Realtime events
  // still converge reliably.
  useEffect(() => {
    if (!selectedId || !online) return;

    const timer = setInterval(
      () => {
        void syncLatestMessages(selectedId);
      },
      connection === "live" ? 20000 : 5000
    );

    return () => clearInterval(timer);
  }, [connection, online, selectedId, syncLatestMessages]);

  // Keep the inbox fresh while realtime is unavailable or reconciling.
  useEffect(() => {
    if (!online) return;

    const timer = setInterval(
      () => {
        void refreshConversations();
      },
      connection === "live" ? 30000 : 15000
    );

    return () => clearInterval(timer);
  }, [connection, online, refreshConversations]);

  // On reconnect (or first live connection), sync anything missed.
  useEffect(() => {
    const previous = previousConnectionRef.current;
    previousConnectionRef.current = connection;

    if (connection !== "live") return;
    if (previous === "live") return;

    const timer = setTimeout(() => {
      void refreshConversations();
      if (selectedId) void syncLatestMessages(selectedId);
    }, 0);

    return () => clearTimeout(timer);
  }, [connection, refreshConversations, selectedId, syncLatestMessages]);

  // Mark the selected conversation read when the tab becomes visible again.
  useEffect(() => {
    function handleVisibilityChange() {
      if (
        document.visibilityState === "visible" &&
        selectedId &&
        online
      ) {
        void markRead(selectedId);
        void syncLatestMessages(selectedId);
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [markRead, online, selectedId, syncLatestMessages]);

  // Handle scrolling after messages change: preserve position for older pages
  // and jump to the newest message for new incoming/outgoing messages.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    if (preserveScrollRef.current) {
      const { height, top } = preserveScrollRef.current;
      preserveScrollRef.current = null;
      container.scrollTop = container.scrollHeight - height + top;
      return;
    }

    if (shouldScrollToBottomRef.current) {
      shouldScrollToBottomRef.current = false;
      container.scrollTop = container.scrollHeight;
    }
  }, [messages]);

  function selectConversation(conversationId: string) {
    if (conversationId === selectedId) return;

    // Invalidate every in-flight request from the previous conversation and
    // clear its messages synchronously so they can never render under the new
    // conversation header.
    activeConversationIdRef.current = conversationId;
    messageRequestRef.current += 1;
    olderRequestRef.current += 1;
    sendAttemptRef.current += 1;
    sendLockRef.current = false;
    setMessages([]);
    setMessagesError(null);
    setHasMore(false);
    setOlderError(null);
    setLoadingOlder(false);
    setMessagesLoading(true);
    setSending(false);
    setSelectedId(conversationId);
    setDraft("");
    setSendError(null);

    if (syncSelectionToUrl && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("application");
      url.searchParams.set("conversation", conversationId);
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
  }

  function closeConversation() {
    activeConversationIdRef.current = null;
    messageRequestRef.current += 1;
    olderRequestRef.current += 1;
    sendAttemptRef.current += 1;
    sendLockRef.current = false;
    setSelectedId(null);
    setMessages([]);
    setMessagesError(null);
    setHasMore(false);
    setOlderError(null);
    setLoadingOlder(false);
    setSendError(null);
    setSending(false);
    setDraft("");
    setMessagesLoading(false);
  }

  async function handleLoadOlder() {
    if (!selectedId || loadingOlder || !hasMore || messages.length === 0) {
      return;
    }

    const conversationId = selectedId;
    const requestId = ++olderRequestRef.current;
    const oldest = messages[0];
    const container = scrollRef.current;

    setLoadingOlder(true);
    setOlderError(null);

    try {
      const result = await getConversationMessages({
        conversationId,
        beforeCreatedAt: oldest.created_at,
        beforeId: oldest.id,
        limit: CHAT_MESSAGES_PAGE_SIZE,
      });

      if (
        requestId !== olderRequestRef.current ||
        activeConversationIdRef.current !== conversationId
      ) {
        return;
      }

      if (!result.success) {
        setOlderError(result.error);
        return;
      }

      if (container) {
        shouldScrollToBottomRef.current = false;
        preserveScrollRef.current = {
          height: container.scrollHeight,
          top: container.scrollTop,
        };
      }

      setMessages((current) => mergeChatMessages(current, result.messages));
      setHasMore(result.hasMore);
    } catch {
      if (
        requestId === olderRequestRef.current &&
        activeConversationIdRef.current === conversationId
      ) {
        setOlderError("Could not load older messages. Please try again.");
      }
    } finally {
      if (
        requestId === olderRequestRef.current &&
        activeConversationIdRef.current === conversationId
      ) {
        setLoadingOlder(false);
      }
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedId || sendLockRef.current) return;

    const conversationId = selectedId;
    const attemptId = ++sendAttemptRef.current;
    const validation = validateChatMessageBody(draft);

    if (!validation.valid) {
      setSendError(validation.error);
      return;
    }

    sendLockRef.current = true;
    setSending(true);
    setSendError(null);

    try {
      const result = await sendChatMessage(conversationId, validation.body);
      const isStillActive =
        attemptId === sendAttemptRef.current &&
        activeConversationIdRef.current === conversationId;

      if (!result.success) {
        if (isStillActive) setSendError(result.error);
        return;
      }

      // The conversation list is global, so keep its preview accurate even if
      // the viewer has switched to another conversation.
      setConversations((current) =>
        sortChatConversations(
          current.map((conversation) =>
            conversation.id === conversationId
              ? {
                  ...conversation,
                  last_message_body: result.message.body,
                  last_message_at: result.message.created_at,
                  last_message_sender_id: result.message.sender_id,
                  unread_count:
                    activeConversationIdRef.current === conversationId
                      ? 0
                      : conversation.unread_count,
                  updated_at: result.message.created_at,
                }
              : conversation
          )
        )
      );

      if (!isStillActive) return;

      shouldScrollToBottomRef.current = true;
      setMessages((current) => mergeChatMessages(current, [result.message]));
      setDraft("");
    } catch {
      const isStillActive =
        attemptId === sendAttemptRef.current &&
        activeConversationIdRef.current === conversationId;

      if (isStillActive) {
        setSendError(
          "Message could not be sent. Check your connection and try again."
        );
      }
    } finally {
      if (attemptId === sendAttemptRef.current) {
        sendLockRef.current = false;
        if (activeConversationIdRef.current === conversationId) {
          setSending(false);
        }
      }
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const dirtyDraft = draft.trim().length > 0;
  const remainingCharacters = CHAT_MESSAGE_MAX_LENGTH - draft.length;

  return (
    <div
      className={
        selectedId
          ? "chat-workspace chat-workspace-has-selection"
          : "chat-workspace"
      }
    >
      <aside className="chat-list-panel" aria-label="Conversations">
        <div className="chat-list-header">
          <div>
            <span className="customer-eyebrow">
              <span /> YOUR INBOX
            </span>
            <h2>Messages</h2>
          </div>
          <button
            className="chat-icon-button"
            type="button"
            onClick={() => void refreshConversations()}
            disabled={refreshingConversations}
            aria-label="Refresh conversations"
            title="Refresh conversations"
          >
            <RefreshCw
              size={15}
              className={refreshingConversations ? "chat-spin" : undefined}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="chat-list-status">
          <span
            className={`chat-connection chat-connection-${connection}`}
            role="status"
            aria-live="polite"
          >
            {connection === "live" ? (
              <Wifi size={12} aria-hidden="true" />
            ) : (
              <WifiOff size={12} aria-hidden="true" />
            )}
            {describeConnection(connection)}
          </span>
          {conversationsError && (
            <span className="chat-inline-error" role="alert">
              {conversationsError}
            </span>
          )}
          {startableApplicationsError && (
            <span className="chat-inline-error" role="alert">
              {startableApplicationsError}
            </span>
          )}
        </div>

        {showSearch && (
          <div className="chat-list-search">
            <label className="services-search chat-search-field">
              <Search size={14} aria-hidden="true" />
              <span className="sr-only">
                Search conversations and applicants
              </span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search conversations or applicants"
              />
            </label>
          </div>
        )}

        <div className="chat-conversation-list">
          {hasSearch && !hasSearchResults ? (
            <div className="chat-list-empty">
              <span className="chat-empty-icon">
                <Search size={19} aria-hidden="true" />
              </span>
              <h3>No matches found</h3>
              <p>
                No conversations or applicants match “{query.trim()}”.
              </p>
              <button
                className="customer-button customer-button-secondary chat-clear-search"
                type="button"
                onClick={() => setQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : (
            <>
              {filteredConversations.length > 0 && (
                <div className="chat-conversation-group">
                  {hasSearch && (
                    <p className="chat-list-section-label">Conversations</p>
                  )}
                  {filteredConversations.map((conversation) => {
                    const isActive = conversation.id === selectedId;
                    const counterpartName = getChatDisplayName(
                      conversation.counterpart_name
                    );
                    const preview =
                      conversation.last_message_body?.trim() ||
                      "No messages yet. Say hello to get started.";
                    const isOwnLastMessage =
                      conversation.last_message_sender_id === viewerId;

                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        className={
                          isActive
                            ? "chat-conversation chat-conversation-active"
                            : "chat-conversation"
                        }
                        onClick={() => selectConversation(conversation.id)}
                        aria-current={isActive ? "true" : undefined}
                      >
                        <span className="chat-avatar" aria-hidden="true">
                          {conversation.counterpart_avatar_url ? (
                            <span
                              style={{
                                backgroundImage: `url(${conversation.counterpart_avatar_url})`,
                              }}
                            />
                          ) : (
                            getChatInitials(counterpartName)
                          )}
                        </span>
                        <span className="chat-conversation-copy">
                          <span className="chat-conversation-top">
                            <strong>{counterpartName}</strong>
                            <time
                              dateTime={
                                conversation.last_message_at ?? undefined
                              }
                            >
                              {formatChatListTime(
                                conversation.last_message_at ??
                                  conversation.created_at
                              )}
                            </time>
                          </span>
                          <span className="chat-conversation-job">
                            {conversation.job_title}
                          </span>
                          <span className="chat-conversation-preview">
                            {conversation.last_message_body &&
                            isOwnLastMessage
                              ? "You: "
                              : ""}
                            {preview}
                          </span>
                        </span>
                        {conversation.unread_count > 0 ? (
                          <span
                            className="chat-unread-badge"
                            aria-label={`${conversation.unread_count} unread ${
                              conversation.unread_count === 1
                                ? "message"
                                : "messages"
                            }`}
                          >
                            {conversation.unread_count > 99
                              ? "99+"
                              : conversation.unread_count}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredStartableApplications.length > 0 && (
                <div className="chat-conversation-group">
                  <p className="chat-list-section-label">
                    {conversations.length === 0
                      ? "Choose an applicant"
                      : "Start a conversation"}
                  </p>
                  {filteredStartableApplications.map((application) => {
                    const applicantName = getChatDisplayName(
                      application.professionalName,
                      "Applicant"
                    );
                    const location = [
                      application.professionalArea,
                      application.professionalCity,
                    ]
                      .map((value) => value?.trim())
                      .filter(Boolean)
                      .join(", ");

                    return (
                      <Link
                        key={application.applicationId}
                        href={application.href}
                        prefetch={false}
                        className="chat-conversation chat-start-item"
                      >
                        <span className="chat-avatar" aria-hidden="true">
                          {application.professionalAvatarUrl ? (
                            <span
                              style={{
                                backgroundImage: `url(${application.professionalAvatarUrl})`,
                              }}
                            />
                          ) : (
                            getChatInitials(applicantName)
                          )}
                        </span>
                        <span className="chat-conversation-copy">
                          <span className="chat-conversation-top">
                            <strong>{applicantName}</strong>
                            <span className="chat-start-cta">Message</span>
                          </span>
                          <span className="chat-conversation-job">
                            {application.jobTitle || "Job"}
                          </span>
                          <span className="chat-conversation-preview">
                            {application.statusLabel}
                            {location ? ` · ${location}` : ""}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}

              {conversations.length === 0 &&
                unstartedApplications.length === 0 &&
                !hasSearch && (
                  <div className="chat-list-empty">
                    <span className="chat-empty-icon">
                      <MessageCircle size={19} aria-hidden="true" />
                    </span>
                    <h3>No conversations yet</h3>
                    <p>
                      Open a job application and choose Message to start a
                      private conversation.
                    </p>
                  </div>
                )}
            </>
          )}
        </div>
      </aside>

      <section className="chat-room-panel" aria-label="Conversation">
        {!selectedConversation ? (
          <div className="chat-room-placeholder">
            <span className="chat-empty-icon">
              <MessageCircle size={22} aria-hidden="true" />
            </span>
            <h2>Select a conversation</h2>
            <p>
              {unstartedApplications.length > 0
                ? "Choose an existing conversation or an applicant from the list to read and send private messages."
                : "Choose a conversation from the list to read and send private messages."}
            </p>
          </div>
        ) : (
          <>
            <header className="chat-room-header">
              <button
                className="chat-back-button"
                type="button"
                onClick={closeConversation}
                aria-label="Back to conversations"
              >
                <ArrowLeft size={17} aria-hidden="true" />
              </button>
              <span className="chat-avatar chat-avatar-lg" aria-hidden="true">
                {selectedConversation.counterpart_avatar_url ? (
                  <span
                    style={{
                      backgroundImage: `url(${selectedConversation.counterpart_avatar_url})`,
                    }}
                  />
                ) : (
                  getChatInitials(
                    getChatDisplayName(selectedConversation.counterpart_name)
                  )
                )}
              </span>
              <div className="chat-room-heading">
                <h2>
                  {getChatDisplayName(selectedConversation.counterpart_name)}
                </h2>
                <p>
                  {selectedConversation.customer_id === viewerId
                    ? "Expert"
                    : "Customer"}
                  {" · "}
                  {formatChatLocation(selectedConversation)}
                </p>
              </div>
              <div className="chat-room-job">
                <span>{selectedConversation.job_title}</span>
                <small>{selectedConversation.job_status}</small>
              </div>
            </header>

            <div
              className="chat-messages"
              ref={scrollRef}
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              aria-label="Message history"
            >
              {messagesLoading ? (
                <div className="chat-state" role="status">
                  <LoaderCircle
                    className="chat-spin"
                    size={20}
                    aria-hidden="true"
                  />
                  <p>Loading messages…</p>
                </div>
              ) : messagesError ? (
                <div className="chat-state chat-state-error" role="alert">
                  <AlertCircle size={20} aria-hidden="true" />
                  <p>{messagesError}</p>
                  <button
                    className="customer-button customer-button-secondary"
                    type="button"
                    onClick={() => {
                      if (selectedId) void loadConversationMessages(selectedId);
                    }}
                  >
                    Try again
                  </button>
                </div>
              ) : messages.length === 0 ? (
                <div className="chat-state">
                  <MessageCircle size={21} aria-hidden="true" />
                  <p>No messages yet.</p>
                  <small>
                    Send the first message to start this private conversation.
                  </small>
                </div>
              ) : (
                <>
                  {hasMore && (
                    <div className="chat-load-older">
                      <button
                        className="customer-button customer-button-secondary"
                        type="button"
                        onClick={() => void handleLoadOlder()}
                        disabled={loadingOlder}
                      >
                        {loadingOlder ? (
                          <>
                            <LoaderCircle
                              className="chat-spin"
                              size={14}
                              aria-hidden="true"
                            />
                            Loading older messages…
                          </>
                        ) : (
                          <>
                            <Clock3 size={14} aria-hidden="true" />
                            Load older messages
                          </>
                        )}
                      </button>
                      {olderError && (
                        <p className="chat-inline-error" role="alert">
                          {olderError}
                        </p>
                      )}
                    </div>
                  )}

                  <ol className="chat-message-list">
                    {messages.map((message) => {
                      const isOwn = message.sender_id === viewerId;
                      return (
                        <li
                          key={message.id}
                          className={
                            isOwn
                              ? "chat-message chat-message-own"
                              : "chat-message"
                          }
                        >
                          <div className="chat-message-bubble">
                            <p>{message.body}</p>
                            <time
                              dateTime={message.created_at}
                              title={formatChatFullTime(message.created_at)}
                            >
                              {formatChatMessageTime(message.created_at)}
                              {isOwn && (
                                <CheckCheck
                                  size={12}
                                  aria-label="Sent by you"
                                />
                              )}
                            </time>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </div>

            <form className="chat-composer" onSubmit={handleSend}>
              {sendError && (
                <p className="chat-composer-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  {sendError}
                </p>
              )}
              <div className="chat-composer-row">
                <label className="chat-composer-input">
                  <span className="sr-only">Write a message</span>
                  <textarea
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      if (sendError) setSendError(null);
                    }}
                    onKeyDown={handleComposerKeyDown}
                    placeholder="Write a private message…"
                    rows={1}
                    maxLength={CHAT_MESSAGE_MAX_LENGTH}
                    disabled={sending}
                  />
                </label>
                <button
                  className="customer-button customer-button-primary chat-send-button"
                  type="submit"
                  disabled={sending || !dirtyDraft}
                >
                  {sending ? (
                    <LoaderCircle
                      className="chat-spin"
                      size={15}
                      aria-hidden="true"
                    />
                  ) : (
                    <SendHorizontal size={15} aria-hidden="true" />
                  )}
                  <span>{sending ? "Sending…" : "Send"}</span>
                </button>
              </div>
              <div className="chat-composer-meta">
                <span>Enter to send · Shift+Enter for a new line</span>
                <span
                  className={
                    remainingCharacters < 100
                      ? "chat-character-count chat-character-count-low"
                      : "chat-character-count"
                  }
                >
                  {draft.length}/{CHAT_MESSAGE_MAX_LENGTH}
                </span>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
