export type ChatConversation = {
  conversation_id: string;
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

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export type GetConversationMessagesInput = {
  conversationId: string;
  beforeCreatedAt?: string | null;
  beforeId?: string | null;
  limit?: number;
};

export type SendChatMessageInput = {
  conversationId: string;
  body: string;
};

export type ChatConversationListResult =
  | { success: true; conversations: ChatConversation[] }
  | { success: false; error: string };

export type ChatConversationMessagesResult =
  | { success: true; messages: ChatMessage[]; hasMore: boolean }
  | { success: false; error: string };

export type ChatConversationIdResult =
  | { success: true; conversationId: string }
  | { success: false; error: string };

export type ChatMarkReadResult =
  | { success: true; readAt: string }
  | { success: false; error: string };

export type ChatSendMessageResult =
  | { success: true; messages: ChatMessage[] }
  | { success: false; error: string };