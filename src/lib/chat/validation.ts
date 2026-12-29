import { CHAT_MESSAGE_MAX_LENGTH } from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ChatMessageValidation =
  | { valid: true; body: string }
  | { valid: false; error: string };

export function isChatUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value.trim());
}

export function validateChatMessageBody(value: unknown): ChatMessageValidation {
  if (typeof value !== "string") {
    return { valid: false, error: "Enter a message to send." };
  }

  const body = value.trim();

  if (!body) {
    return { valid: false, error: "Enter a message to send." };
  }

  if (body.includes("\u0000")) {
    return { valid: false, error: "Message contains unsupported characters." };
  }

  if (body.length > CHAT_MESSAGE_MAX_LENGTH) {
    return {
      valid: false,
      error: `Messages can be at most ${CHAT_MESSAGE_MAX_LENGTH} characters.`,
    };
  }

  return { valid: true, body };
}

export function normalizeChatPageSize(value: unknown) {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(numeric)) return 30;

  return Math.min(60, Math.max(1, Math.floor(numeric)));
}
