"use server";

import { createClient } from "@/lib/supabase/server";
import type {
  ChatConversation,
  ChatConversationIdResult,
  ChatConversationListResult,
  ChatConversationMessagesResult,
  ChatMarkReadResult,
  ChatMessage,
  ChatSendMessageResult,
  GetConversationMessagesInput,
  SendChatMessageInput,
} from "@/lib/types/chat";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_MESSAGE_LIMIT = 30;
const MAX_MESSAGE_LIMIT = 100;
const MAX_MESSAGE_LENGTH = 2000;

type WorkerAuthContext =
  | { ok: true; supabase: Awaited<ReturnType<typeof createClient>> }
  | { ok: false; error: string };

function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function isValidTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

async function requireAuthenticatedWorker(): Promise<WorkerAuthContext> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { ok: false, error: "Authentication required" };
    }

    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError) {
      return { ok: false, error: "Your worker account could not be verified. Please try again." };
    }

    if (!roles?.some(({ role }) => role === "worker" || role === "both")) {
      return { ok: false, error: "A worker account is required." };
    }

    return { ok: true, supabase };
  } catch {
    return { ok: false, error: "Authentication could not be verified. Please try again." };
  }
}

export async function getMyConversations(): Promise<ChatConversationListResult> {
  const auth = await requireAuthenticatedWorker();
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    const { data, error } = await auth.supabase.rpc("get_my_conversations");

    if (error) {
      return { success: false, error: "Your conversations could not be loaded right now. Please try again." };
    }

    return {
      success: true,
      conversations: (data ?? []) as ChatConversation[],
    };
  } catch {
    return { success: false, error: "Your conversations could not be loaded right now. Please try again." };
  }
}

export async function getConversationMessages(
  input: GetConversationMessagesInput
): Promise<ChatConversationMessagesResult> {
  if (!isValidUuid(input?.conversationId)) {
    return { success: false, error: "Invalid conversation ID." };
  }

  const limit = input.limit ?? DEFAULT_MESSAGE_LIMIT;
  if (!Number.isFinite(limit) || !Number.isInteger(limit) || limit < 1) {
    return { success: false, error: "Invalid message limit." };
  }
  if (limit > MAX_MESSAGE_LIMIT) {
    return { success: false, error: `Message limit cannot exceed ${MAX_MESSAGE_LIMIT}.` };
  }

  const beforeCreatedAt = input.beforeCreatedAt ?? null;
  const beforeId = input.beforeId ?? null;

  if ((beforeCreatedAt === null) !== (beforeId === null)) {
    return { success: false, error: "Both pagination cursor values are required together." };
  }
  if (beforeCreatedAt !== null && !isValidTimestamp(beforeCreatedAt)) {
    return { success: false, error: "Invalid pagination timestamp." };
  }
  if (beforeId !== null && !isValidUuid(beforeId)) {
    return { success: false, error: "Invalid pagination message ID." };
  }

  const auth = await requireAuthenticatedWorker();
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    const { data, error } = await auth.supabase.rpc("get_conversation_messages", {
      p_conversation_id: input.conversationId,
      p_before_created_at: beforeCreatedAt,
      p_before_id: beforeId,
      p_limit: limit,
    });

    if (error) {
      return { success: false, error: "Messages could not be loaded right now. Please try again." };
    }

    const rows = (data ?? []) as ChatMessage[];
    const hasMore = rows.length > limit;
    return {
      success: true,
      messages: hasMore ? rows.slice(0, limit) : rows,
      hasMore,
    };
  } catch {
    return { success: false, error: "Messages could not be loaded right now. Please try again." };
  }
}

export async function getOrCreateConversation(applicationId: string): Promise<ChatConversationIdResult> {
  if (!isValidUuid(applicationId)) {
    return { success: false, error: "Invalid application ID." };
  }

  const auth = await requireAuthenticatedWorker();
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    const { data, error } = await auth.supabase.rpc("get_or_create_conversation", {
      p_application_id: applicationId,
    });

    if (error) {
      return { success: false, error: "The conversation could not be opened right now. Please try again." };
    }
    if (!isValidUuid(data)) {
      return { success: false, error: "The conversation could not be opened right now. Please try again." };
    }

    return { success: true, conversationId: data };
  } catch {
    return { success: false, error: "The conversation could not be opened right now. Please try again." };
  }
}

export async function markConversationRead(conversationId: string): Promise<ChatMarkReadResult> {
  if (!isValidUuid(conversationId)) {
    return { success: false, error: "Invalid conversation ID." };
  }

  const auth = await requireAuthenticatedWorker();
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    const { data, error } = await auth.supabase.rpc("mark_conversation_read", {
      p_conversation_id: conversationId,
    });

    if (error) {
      return { success: false, error: "The conversation could not be marked as read. Please try again." };
    }
    if (!isValidTimestamp(data)) {
      return { success: false, error: "The conversation could not be marked as read. Please try again." };
    }

    return { success: true, readAt: data };
  } catch {
    return { success: false, error: "The conversation could not be marked as read. Please try again." };
  }
}

export async function sendChatMessage(input: SendChatMessageInput): Promise<ChatSendMessageResult> {
  if (!isValidUuid(input?.conversationId)) {
    return { success: false, error: "Invalid conversation ID." };
  }
  if (typeof input.body !== "string") {
    return { success: false, error: "Message body is required." };
  }

  const body = input.body.trim();
  if (!body) {
    return { success: false, error: "Message cannot be empty." };
  }
  if (body.length > MAX_MESSAGE_LENGTH) {
    return { success: false, error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` };
  }

  const auth = await requireAuthenticatedWorker();
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    const { data, error } = await auth.supabase.rpc("send_chat_message", {
      p_conversation_id: input.conversationId,
      p_body: body,
    });

    if (error) {
      return { success: false, error: "The message could not be sent. Please try again." };
    }

    const rows = (data ?? []) as ChatMessage[];
    if (rows.length === 0) {
      return { success: false, error: "The message could not be sent. Please try again." };
    }

    return { success: true, messages: rows };
  } catch {
    return { success: false, error: "The message could not be sent. Please try again." };
  }
}