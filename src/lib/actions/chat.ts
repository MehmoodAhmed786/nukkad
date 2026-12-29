"use server";

import { createClient } from "@/lib/supabase/server";
import {
  CHAT_MESSAGES_PAGE_SIZE,
  type ChatConversation,
  type ChatConversationsResult,
  type ChatMessage,
  type ChatMessagesResult,
  type GetChatMessagesInput,
  type MarkConversationReadResult,
  type OpenConversationResult,
  type SendChatMessageResult,
} from "@/lib/chat/types";
import {
  isChatUuid,
  normalizeChatPageSize,
  validateChatMessageBody,
} from "@/lib/chat/validation";

type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

type RawChatConversation = {
  conversation_id?: string | null;
  job_id?: string | null;
  job_title?: string | null;
  job_status?: string | null;
  application_id?: string | null;
  application_status?: string | null;
  customer_id?: string | null;
  professional_id?: string | null;
  counterpart_id?: string | null;
  counterpart_name?: string | null;
  counterpart_avatar_url?: string | null;
  counterpart_city?: string | null;
  counterpart_area?: string | null;
  counterpart_bio?: string | null;
  last_message_body?: string | null;
  last_message_at?: string | null;
  last_message_sender_id?: string | null;
  unread_count?: number | string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

function logSupabaseError(scope: string, error: SupabaseErrorLike) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Supabase query failed`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function logUnexpectedError(scope: string, error: unknown) {
  if (process.env.NODE_ENV !== "development") return;

  console.error(`[${scope}] Unexpected failure`, {
    message: error instanceof Error ? error.message : "Unknown error",
  });
}

function normalizeConversation(
  raw: RawChatConversation
): ChatConversation | null {
  if (!raw.conversation_id) return null;

  const unreadNumber = Number(raw.unread_count ?? 0);

  return {
    id: raw.conversation_id,
    job_id: raw.job_id ?? "",
    job_title: raw.job_title ?? "Job",
    job_status: raw.job_status ?? "",
    application_id: raw.application_id ?? "",
    application_status: raw.application_status ?? "",
    customer_id: raw.customer_id ?? "",
    professional_id: raw.professional_id ?? "",
    counterpart_id: raw.counterpart_id ?? "",
    counterpart_name: raw.counterpart_name ?? null,
    counterpart_avatar_url: raw.counterpart_avatar_url ?? null,
    counterpart_city: raw.counterpart_city ?? null,
    counterpart_area: raw.counterpart_area ?? null,
    counterpart_bio: raw.counterpart_bio ?? null,
    last_message_body: raw.last_message_body ?? null,
    last_message_at: raw.last_message_at ?? null,
    last_message_sender_id: raw.last_message_sender_id ?? null,
    unread_count:
      Number.isFinite(unreadNumber) && unreadNumber > 0
        ? Math.floor(unreadNumber)
        : 0,
    created_at: raw.created_at ?? "",
    updated_at: raw.updated_at ?? "",
  };
}

function normalizeMessage(raw: unknown): ChatMessage | null {
  if (!raw || typeof raw !== "object") return null;

  const row = raw as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.conversation_id !== "string" ||
    typeof row.sender_id !== "string" ||
    typeof row.body !== "string" ||
    typeof row.created_at !== "string"
  ) {
    return null;
  }

  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_id: row.sender_id,
    body: row.body,
    created_at: row.created_at,
  };
}

export async function getMyConversations(): Promise<ChatConversationsResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data, error } = await supabase.rpc("get_my_conversations");

    if (error) {
      logSupabaseError("getMyConversations", error);
      return { success: false, error: "Could not load your conversations." };
    }

    const rows = (data ?? []) as unknown as RawChatConversation[];
    const conversations = rows
      .map(normalizeConversation)
      .filter((item): item is ChatConversation => item !== null);

    return { success: true, conversations };
  } catch (error) {
    logUnexpectedError("getMyConversations", error);
    return { success: false, error: "Could not load your conversations." };
  }
}

export async function getOrCreateConversation(
  applicationId: string
): Promise<OpenConversationResult> {
  const cleanApplicationId =
    typeof applicationId === "string" ? applicationId.trim() : "";

  if (!isChatUuid(cleanApplicationId)) {
    return { success: false, error: "Application not found or unavailable." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data, error } = await supabase.rpc("get_or_create_conversation", {
      p_application_id: cleanApplicationId,
    });

    if (error) {
      logSupabaseError("getOrCreateConversation", error);
      return { success: false, error: "Application not found or unavailable." };
    }

    if (typeof data !== "string" || !data) {
      return { success: false, error: "Could not open this conversation." };
    }

    return { success: true, conversationId: data };
  } catch (error) {
    logUnexpectedError("getOrCreateConversation", error);
    return { success: false, error: "Could not open this conversation." };
  }
}

export async function getConversationMessages(
  input: GetChatMessagesInput
): Promise<ChatMessagesResult> {
  const conversationId =
    typeof input?.conversationId === "string"
      ? input.conversationId.trim()
      : "";

  if (!isChatUuid(conversationId)) {
    return { success: false, error: "Conversation not found or unavailable." };
  }

  const limit = normalizeChatPageSize(
    input?.limit ?? CHAT_MESSAGES_PAGE_SIZE
  );

  const rawBeforeCreatedAt =
    typeof input?.beforeCreatedAt === "string"
      ? input.beforeCreatedAt.trim()
      : "";
  const rawBeforeId =
    typeof input?.beforeId === "string" ? input.beforeId.trim() : "";
  const hasCursor =
    Boolean(rawBeforeCreatedAt) &&
    isChatUuid(rawBeforeId) &&
    !Number.isNaN(new Date(rawBeforeCreatedAt).getTime());

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data, error } = await supabase.rpc("get_conversation_messages", {
      p_conversation_id: conversationId,
      p_before_created_at: hasCursor ? rawBeforeCreatedAt : null,
      p_before_id: hasCursor ? rawBeforeId : null,
      p_limit: limit,
    });

    if (error) {
      logSupabaseError("getConversationMessages", error);
      return {
        success: false,
        error: "Could not load messages for this conversation.",
      };
    }

    const rows = ((data ?? []) as unknown[])
      .map(normalizeMessage)
      .filter((item): item is ChatMessage => item !== null);

    const hasMore = rows.length > limit;
    const page = (hasMore ? rows.slice(0, limit) : rows).reverse();

    return { success: true, messages: page, hasMore };
  } catch (error) {
    logUnexpectedError("getConversationMessages", error);
    return {
      success: false,
      error: "Could not load messages for this conversation.",
    };
  }
}

export async function sendChatMessage(
  conversationId: string,
  body: string
): Promise<SendChatMessageResult> {
  const cleanConversationId =
    typeof conversationId === "string" ? conversationId.trim() : "";

  if (!isChatUuid(cleanConversationId)) {
    return { success: false, error: "Conversation not found or unavailable." };
  }

  const validation = validateChatMessageBody(body);

  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { data, error } = await supabase.rpc("send_chat_message", {
      p_conversation_id: cleanConversationId,
      p_body: validation.body,
    });

    if (error) {
      logSupabaseError("sendChatMessage", error);

      if (error.code === "42501" || error.code === "P0002") {
        return {
          success: false,
          error: "Conversation not found or unavailable.",
        };
      }

      return {
        success: false,
        error: "Message could not be sent. Check your connection and try again.",
      };
    }

    const rows = Array.isArray(data) ? (data as unknown[]) : [data];
    const message = rows
      .map(normalizeMessage)
      .find((item): item is ChatMessage => item !== null);

    if (!message) {
      return {
        success: false,
        error: "Message could not be sent. Please try again.",
      };
    }

    return { success: true, message };
  } catch (error) {
    logUnexpectedError("sendChatMessage", error);
    return {
      success: false,
      error: "Message could not be sent. Check your connection and try again.",
    };
  }
}

export async function markConversationRead(
  conversationId: string
): Promise<MarkConversationReadResult> {
  const cleanConversationId =
    typeof conversationId === "string" ? conversationId.trim() : "";

  if (!isChatUuid(cleanConversationId)) {
    return { success: false, error: "Conversation not found or unavailable." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { error } = await supabase.rpc("mark_conversation_read", {
      p_conversation_id: cleanConversationId,
    });

    if (error) {
      logSupabaseError("markConversationRead", error);
      return { success: false, error: "Could not update read status." };
    }

    return { success: true };
  } catch (error) {
    logUnexpectedError("markConversationRead", error);
    return { success: false, error: "Could not update read status." };
  }
}
