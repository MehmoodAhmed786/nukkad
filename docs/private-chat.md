# Private Customer–Expert Chat

This document describes the shared private chat system and its security,
Realtime, and fallback behavior. For step-by-step Expert Dashboard wiring, see
`docs/expert-chat-integration.md`.

## Data model and access control

Migration: `supabase/migrations/20261229000000_create_private_chat.sql`

- `public.conversations` has exactly one row per application
  (`application_id` unique), plus `job_id`, `customer_id`, and
  `professional_id`.
- Triggers verify that every conversation matches its application
  (`application.job_id` and `application.professional_id`) and the job owner
  (`job.customer_id`) on every conversation insert/update.
- `get_or_create_conversation` fails closed if an existing conversation's
  stored linkage no longer matches the current application/job relationships or
  no longer includes the caller as a participant. This prevents a stale
  conversation from being silently reused if upstream application/job
  ownership columns change later.
- **Operational prerequisite:** the base migrations for `public.applications`
  and `public.jobs` are not in this repository, so the database-level
  immutability of `applications.job_id`, `applications.professional_id`, and
  `jobs.customer_id` cannot be verified here. Ensure those columns cannot be
  changed after a conversation exists (for example through RLS/grants that
  restrict updates to those columns), or review and add triggers on those
  tables with knowledge of the live schema. Do not assume immutability without
  checking the actual Supabase database.
- `public.messages` stores immutable text messages with a trimmed body length of
  1–2000 characters. A trigger ensures the sender is one of the two
  conversation participants.
- Both tables have RLS enabled. The only `SELECT` policies allow the
  conversation's `customer_id` or `professional_id`, matched against
  `auth.uid()`.
- Table writes are revoked from `anon` and `authenticated`. All writes go
  through security-definer RPCs that derive the acting user from `auth.uid()`:
  - `get_or_create_conversation(p_application_id)` — only the job owner or the
    application's professional can open/create the conversation.
  - `send_chat_message(p_conversation_id, p_body)` — validates trimmed body,
    length, and participation, and always stores `sender_id = auth.uid()`.
  - `mark_conversation_read(p_conversation_id)` — updates only the caller's
    own `*_last_read_at` timestamp.
  - `get_my_conversations()` and `get_conversation_messages(...)` — read
    helpers returning participant-scoped data and one cursor page of messages.
- Client-supplied user IDs are never accepted by actions or RPCs. The browser
  only uses the public Supabase URL and publishable key; no service-role key is
  exposed.
- Other applicants to the same job have no access to the conversation or its
  messages. Admin access is not granted through these tables; any future admin
  workflow must add a separately reviewed RPC rather than weakening RLS.

## Server Actions

`src/lib/actions/chat.ts` wraps the RPCs with authenticated server-side
Supabase clients and normalized results:

- `getMyConversations()`
- `getOrCreateConversation(applicationId)`
- `getConversationMessages({ conversationId, beforeCreatedAt?, beforeId?, limit? })`
- `sendChatMessage(conversationId, body)`
- `markConversationRead(conversationId)`

Validation and normalization helpers live in `src/lib/chat/`.

## Shared UI and realtime behavior

`src/components/chat/chat-workspace.tsx` is used by the Customer Messages page
and is intended for Expert Dashboard reuse.

- Initial conversation list and selected conversation messages are loaded from
  Server Actions on the server (list) and client (selected messages).
- The list includes search across conversations and optional applicant
  shortcuts. Shortcuts are filtered out once their application already has a
  conversation and link to the existing `?application=<id>` creation/open flow.
- Supabase Realtime subscriptions listen for `messages` INSERT and
  `conversations` INSERT/UPDATE Postgres Changes. Before subscribing, the
  browser client reads the current session and calls
  `realtime.setAuth(access_token)` so RLS applies to the realtime stream.
- Incoming messages are merged by message ID, preventing duplicates between the
  Realtime event, the send RPC response, and polled results. In-flight
  requests, sends, and Realtime callbacks are tagged to the active
  conversation, so late results from a previously selected conversation are
  ignored for message/draft/error UI state.
- Unread counts are shown per conversation and cleared when a conversation is
  opened while visible, including when new messages arrive through polling
  instead of Realtime; the server stores per-participant read timestamps. A
  polling sync also clears a previous message-load error and keeps the open
  conversation preview current.
- Subscriptions are removed with `removeChannel` on unmount, when going
  offline, when `viewerId` changes, and before replacing a channel during a
  reconnect attempt. Changing the selected conversation does not recreate the
  subscription, and auth token refreshes are handled by the Supabase client.
  When the browser comes back online the channel is recreated and the current
  conversation/list are resynced.
- After `CHANNEL_ERROR`, `TIMED_OUT`, or `CLOSED`, the client attempts bounded
  reconnects using delays of 1s, 2s, 4s, 8s, and 16s (resetting on a successful
  `SUBSCRIBED`). Polling remains active for the entire time Realtime is not
  live, so the bounded reconnect never blocks message delivery.

### Reliable fallback

Realtime is preferred, but the UI does not depend on it being healthy:

- While the connection is connecting, errored, closed, or offline, the client
  polls the latest messages every 5 seconds and the conversation list every 15
  seconds.
- Even while Realtime reports connected, a slower reconciliation poll runs
  (messages every 20 seconds, conversation list every 30 seconds) so events
  missed or silently blocked by publication/RLS/network issues still converge.
- Reconnect and tab-visibility changes trigger an immediate resync.
- A manual refresh button is always available in the conversation list.
- The status pill shows `Live updates on`, `Auto-refresh on`, or `Offline` so
  users can tell which mode is active.

If the migration's Realtime publication block was skipped or Realtime is
disabled in the Supabase project, chat still works through polling and manual
refresh. For full realtime behavior, ensure `public.messages` and
`public.conversations` are in the `supabase_realtime` publication and that the
project has Realtime enabled.

## Customer integration

- Route: `src/app/customer/messages/page.tsx`
- Navigation: `src/app/customer/customer-nav.tsx` → `Messages`
- Application cards: `src/app/customer/applications/applications-board.tsx` →
  `Message` opens `/customer/messages?application=<applicationId>`, which
  idempotently creates/opens the conversation and redirects to
  `?conversation=<conversationId>`.
- The Messages page loads both `getMyConversations()` and `getMyApplications()`.
  Existing conversations appear in the inbox; applications without a
  conversation appear as applicant shortcuts that reuse
  `?application=<applicationId>`. If the customer has no applications and no
  conversations, the page shows an explicit empty state linking to Applications
  and My Jobs instead of an unusable chat pane.
- Job details: `src/app/customer/jobs/[id]/page.tsx` → `Messages` shortcut.
- Styles: `src/app/globals.css` shared `.chat-*` / `.messages-*` classes plus
  dark-theme overrides under `.customer-theme-scope[data-theme="dark"]`.

## Expert integration

Use the shared actions and `ChatWorkspace` component as described in
`docs/expert-chat-integration.md`. Do not create a separate expert chat store
or table.
