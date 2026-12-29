import type { ChatConversation } from "./types";

const CHAT_TIME_ZONE = "Asia/Kolkata";

function parseChatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatChatMessageTime(value: string) {
  const date = parseChatDate(value);
  if (!date) return "Time unavailable";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: CHAT_TIME_ZONE,
  });
}

export function formatChatListTime(value: string | null | undefined) {
  const date = parseChatDate(value);
  if (!date) return "";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: CHAT_TIME_ZONE,
  });
}

export function formatChatFullTime(value: string | null | undefined) {
  const date = parseChatDate(value);
  if (!date) return "";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: CHAT_TIME_ZONE,
  });
}

export function getChatDisplayName(
  name: string | null | undefined,
  fallback = "Participant"
) {
  const cleanName = name?.trim();
  return cleanName || fallback;
}

export function getChatInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "K"
  );
}

export function formatChatLocation(conversation: ChatConversation) {
  return (
    [conversation.counterpart_area, conversation.counterpart_city]
      .map((value) => value?.trim())
      .filter(Boolean)
      .join(", ") || "Location not provided"
  );
}

export function formatChatJobStatus(status: string) {
  return (
    status
      .trim()
      .toLowerCase()
      .split(/[\s_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ") || "Unknown"
  );
}

export function sortChatConversations(conversations: ChatConversation[]) {
  return [...conversations].sort((first, second) => {
    const firstTime = parseChatDate(
      first.last_message_at ?? first.created_at
    )?.getTime();
    const secondTime = parseChatDate(
      second.last_message_at ?? second.created_at
    )?.getTime();

    if (
      typeof firstTime === "number" &&
      typeof secondTime === "number" &&
      firstTime !== secondTime
    ) {
      return secondTime - firstTime;
    }

    return second.id.localeCompare(first.id);
  });
}

export function sortChatMessages<T extends { id: string; created_at: string }>(
  messages: T[]
) {
  return [...messages].sort((first, second) => {
    const firstTime = parseChatDate(first.created_at)?.getTime() ?? 0;
    const secondTime = parseChatDate(second.created_at)?.getTime() ?? 0;

    if (firstTime !== secondTime) return firstTime - secondTime;

    return first.id.localeCompare(second.id);
  });
}

export function mergeChatMessages<T extends { id: string; created_at: string }>(
  current: T[],
  incoming: T[]
) {
  const byId = new Map<string, T>();

  for (const message of current) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);

  return sortChatMessages(Array.from(byId.values()));
}

export function chatId(value: string | string[] | undefined) {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first.trim() ? first.trim() : null;
}
