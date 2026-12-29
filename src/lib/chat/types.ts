export const CHAT_MESSAGE_MAX_LENGTH = 2000;
export const CHAT_MESSAGES_PAGE_SIZE = 30;

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export type ChatConversation = {
  id: string;
  job_id: string;
  job_title: string;
  job_status: string;
  application_id: string;
  application_status: string;
  customer_id: string;
  professional_id: string;
  counterpart_id: string;
  counterpart_name: string | null;
  counterpart_avatar_url: string | null;
  counterpart_city: string | null;
  counterpart_area: string | null;
  counterpart_bio: string | null;
  last_message_body: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  unread_count: number;
  created_at: string;
  updated_at: string;
};

export type ChatConversationsResult =
  | { success: true; conversations: ChatConversation[] }
  | { success: false; error: string };

export type ChatMessagesResult =
  | { success: true; messages: ChatMessage[]; hasMore: boolean }
  | { success: false; error: string };

export type OpenConversationResult =
  | { success: true; conversationId: string }
  | { success: false; error: string };

export type SendChatMessageResult =
  | { success: true; message: ChatMessage }
  | { success: false; error: string };

export type MarkConversationReadResult =
  | { success: true }
  | { success: false; error: string };

export type GetChatMessagesInput = {
  conversationId: string;
  beforeCreatedAt?: string | null;
  beforeId?: string | null;
  limit?: number;
};

export type ChatApplicationShortcut = {
  applicationId: string;
  jobId: string;
  jobTitle: string;
  professionalId: string;
  professionalName: string | null;
  professionalAvatarUrl: string | null;
  professionalCity: string | null;
  professionalArea: string | null;
  statusLabel: string;
  href: string;
};
