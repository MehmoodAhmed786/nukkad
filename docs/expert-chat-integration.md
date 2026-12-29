# Expert Dashboard Chat Integration

The private Customer–Expert chat system is shared infrastructure. Do **not**
create a second Expert chat implementation. Mount the shared actions, types,
and `ChatWorkspace` component in the Expert Dashboard so both sides read and
write the same conversation.

## 1. Database setup

Apply the migration before using chat:

```bash
supabase db push
```

Or run the migration file in the Supabase SQL Editor using a privileged
migration owner role (normally `postgres`). The `security definer` functions are
owned by that role, so do not grant ownership to untrusted roles. See
`docs/private-chat.md` for the full architecture, security model, and fallback
behavior.

Migration file:

- `supabase/migrations/20261229000000_create_private_chat.sql`

It creates:

- `public.conversations` — one row per application (`application_id` unique),
  linked to `application_id`, `job_id`, `customer_id`, and `professional_id`.
  A trigger validates the linkage on conversation writes, and
  `get_or_create_conversation` fails closed if an existing row no longer matches
  the current application/job relationships. Upstream immutability of
  `applications.job_id`, `applications.professional_id`, and
  `jobs.customer_id` must be verified in the live database because the base
  migrations are not in this repository (see `docs/private-chat.md`).
- `public.messages` — immutable messages with a 1–2000 character trimmed body.
  A trigger validates that the sender is one of the two conversation
  participants.
- Participant-only RLS `SELECT` policies on both tables.
- Security-definer RPCs:
  - `get_or_create_conversation(p_application_id)`
  - `get_my_conversations()`
  - `get_conversation_messages(p_conversation_id, p_before_created_at, p_before_id, p_limit)`
  - `send_chat_message(p_conversation_id, p_body)`
  - `mark_conversation_read(p_conversation_id)`
- Realtime publication entries for `public.messages` and
  `public.conversations`.

Access is limited to the job owner (`customer_id`) and the application's
professional (`professional_id`). Other applicants to the same job cannot see
the conversation or its messages. Admin access is intentionally not granted
by these tables; if admin access is ever required, add a separate, explicitly
reviewed admin RPC rather than weakening participant RLS.

Never expose a service-role key to browser code. All queries use the normal
authenticated Supabase clients in `src/lib/supabase/server.ts` and
`src/lib/supabase/client.ts`.

## 2. Shared files to use

Reuse these existing pieces directly; do not create a parallel Expert chat
store, table set, or message transport:

- `src/lib/actions/chat.ts` — Server Actions.
- `src/lib/chat/types.ts`, `validation.ts`, `format.ts` — shared types,
  validation, and formatting.
- `src/components/chat/chat-workspace.tsx` — shared client UI.
- `docs/private-chat.md` — architecture, security, and fallback reference.

### Server Actions — `src/lib/actions/chat.ts`

All actions authenticate with `supabase.auth.getUser()` and derive the acting
user from the Supabase session. They never accept a client-supplied user ID.

```ts
getMyConversations(): Promise<ChatConversationsResult>
getOrCreateConversation(applicationId: string): Promise<OpenConversationResult>
getConversationMessages(input: GetChatMessagesInput): Promise<ChatMessagesResult>
sendChatMessage(conversationId: string, body: string): Promise<SendChatMessageResult>
markConversationRead(conversationId: string): Promise<MarkConversationReadResult>
```

### Types — `src/lib/chat/types.ts`

Exports `ChatConversation`, `ChatMessage`, result types,
`GetChatMessagesInput`, `CHAT_MESSAGE_MAX_LENGTH` (`2000`), and
`CHAT_MESSAGES_PAGE_SIZE` (`30`).

### Validation and formatting — `src/lib/chat/validation.ts`, `src/lib/chat/format.ts`

Validation enforces trimmed non-empty messages and the length limit. Formatting
helpers cover timestamps, initials, locations, status labels, sorting, and
deduplicating/merging messages by ID.

### Shared client UI — `src/components/chat/chat-workspace.tsx`

```tsx
import ChatWorkspace from "@/components/chat/chat-workspace";
```

Props:

```ts
type ChatWorkspaceProps = {
  viewerId: string; // authenticated user's id
  initialConversations: ChatConversation[];
  initialConversationsError?: string | null;
  initialConversationId?: string | null;
  syncSelectionToUrl?: boolean; // defaults to true; updates ?conversation=<id>
  startableApplications?: ChatApplicationShortcut[]; // optional applicant shortcuts
  startableApplicationsError?: string | null;
};
```

The component provides:

- Conversation list with counterpart avatar/name, job title, last message,
  timestamp, and unread badge, plus search across conversations and optional
  applicant shortcuts.
- Message history with timestamps, loading/error/empty states, “load older
  messages” cursor pagination, and automatic read marking when opened while
  visible (including messages discovered by polling).
- Composer with client + server validation, duplicate-send lock, Enter to send,
  Shift+Enter for a newline, and character count.
- Realtime subscriptions to Supabase `messages` INSERT and `conversations`
  INSERT/UPDATE events, with bounded reconnect attempts (1s, 2s, 4s, 8s, 16s)
  after channel errors or timeouts while polling continues as the fallback.
  `removeChannel` runs on unmount, going offline, or when `viewerId` changes;
  it also runs before replacing a channel during a reconnect attempt. Changing
  the selected conversation does **not** recreate the subscription. Auth token
  refreshes are handled by the Supabase client's Realtime auth mechanism
  without requiring the component to tear down the channel on every session
  change.
- Duplicate prevention by message ID (`mergeChatMessages`).
- Automatic polling fallback (latest messages every 5s, conversation list every
  15s) whenever Realtime is connecting/errored/offline, plus slower
  reconciliation polling while live (20s/30s) so missed or silently blocked
  Realtime events still converge. It also resyncs on reconnect and tab
  visibility changes. A connection pill shows “Live updates on”,
  “Auto-refresh on”, or “Offline”.
- Dark-theme support when rendered inside the existing
  `.customer-theme-scope[data-theme="dark"]` theme scope. The component does
  not create its own theme context; the Expert shell must provide that wrapper
  and theme state (see below).

The component handles both customer and professional viewers. It decides which
side is the “own” message using `viewerId` and whether the counterpart is the
customer or expert using `conversation.customer_id`.

## 3. Add an Expert Messages page

Create `src/app/expert/messages/page.tsx` as a server component following the
same auth/role checks as `src/app/expert/page.tsx`. Use the existing route
pattern from the Customer page at
`src/app/customer/messages/page.tsx`.

Minimal server page:

```tsx
import { Suspense } from "react";
import { redirect } from "next/navigation";
import ChatWorkspace from "@/components/chat/chat-workspace";
import { CustomerThemeProvider } from "@/components/customer-theme-provider";
import RolePlaceholder from "@/app/role-placeholder";
import { getCurrentUser } from "@/lib/actions/auth";
import { getMyRoles } from "@/lib/actions/roles";
import { getMyConversations, getOrCreateConversation } from "@/lib/actions/chat";
import { chatId } from "@/lib/chat/format";
import { isChatUuid } from "@/lib/chat/validation";

type ExpertMessagesPageProps = {
  searchParams: Promise<{
    application?: string | string[];
    conversation?: string | string[];
  }>;
};

export default function ExpertMessagesPage({
  searchParams,
}: ExpertMessagesPageProps) {
  return (
    <Suspense fallback={<main className="customer-dashboard"><div className="customer-loading">Loading your messages…</div></main>}>
      <ExpertMessagesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ExpertMessagesContent({
  searchParams,
}: ExpertMessagesPageProps) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) redirect("/login");

  const roleResult = await getMyRoles();
  const roles: string[] = roleResult.success ? (roleResult.roles as string[]) : [];
  if (roles.includes("admin")) redirect("/admin");
  if (!roleResult.success || (!roles.includes("worker") && !roles.includes("both"))) {
    return <RolePlaceholder role="expert" />;
  }

  let notice: string | null = null;
  const requestedApplicationId = chatId(params.application);
  if (requestedApplicationId) {
    const opened = await getOrCreateConversation(requestedApplicationId);
    if (opened.success) {
      redirect(`/expert/messages?conversation=${opened.conversationId}`);
    }
    notice = opened.error;
  }

  const conversationsResult = await getMyConversations();
  const conversations = conversationsResult.success ? conversationsResult.conversations : [];
  const requestedConversationId = chatId(params.conversation);
  const initialConversationId =
    requestedConversationId &&
    isChatUuid(requestedConversationId) &&
    conversations.some((conversation) => conversation.id === requestedConversationId)
      ? requestedConversationId
      : null;

  return (
    <CustomerThemeProvider>
      <div className="customer-theme-scope">
        <div className="customer-dashboard">
          {/* Reuse the existing Expert topbar from src/app/expert/page.tsx and add a Messages link. */}
          <main className="customer-dashboard-main expert-dashboard-main messages-main">
            {notice && <p className="messages-notice" role="alert">{notice}</p>}
            <ChatWorkspace
              viewerId={user.id}
              initialConversations={conversations}
              initialConversationsError={conversationsResult.success ? null : conversationsResult.error}
              initialConversationId={initialConversationId}
            />
          </main>
        </div>
      </div>
    </CustomerThemeProvider>
  );
}
```

Keeping the page inside the Expert Dashboard shell is preferable. If the
existing Expert shell already renders a `<main>`, place the notice and
`<ChatWorkspace />` inside the existing content section instead of nesting a
second `<main>`.

### Dark theme requirement

All shared chat dark-mode styles are scoped to
`.customer-theme-scope[data-theme="dark"]` in `src/app/globals.css`. The
Worker/Expert shell is not inside the Customer layout, so it does **not** get
that scope automatically. To support the shared chat's dark theme, the Expert
page (or Expert layout) must:

1. Import and render `CustomerThemeProvider` from
   `@/components/customer-theme-provider` (the same provider used by
   `src/app/customer/layout.tsx`).
2. Wrap the page content, including `ChatWorkspace`, in a single element with
   class `customer-theme-scope`.

`CustomerThemeProvider` persists the theme preference under the shared settings
key and sets `data-theme` on the first `.customer-theme-scope` element in the
document. Avoid rendering multiple `.customer-theme-scope` wrappers on the
Expert route; if the Expert layout already owns a scope, reuse that one instead
of adding a nested scope. If the Expert shell intentionally does not adopt the
theme provider, the fallback is to render the chat inside a wrapper with
`className="customer-theme-scope"` and an explicit `data-theme="dark"` (or
`"light"`) when a dark-only or fixed theme is desired. No Worker Dashboard file
is changed by the chat implementation itself; this is wiring for the Expert
owner to apply.

## 4. Add Expert entry points

1. **Navigation** in `src/app/expert/page.tsx`: add a `Messages` link to both
   the desktop `.customer-nav-links` and mobile `.customer-mobile-links` navs,
   pointing to `/expert/messages`. Add an `activePage` style/prop only if you
   keep the shared page within the same nav component.
2. **Per-job button** in `src/app/expert/assigned-jobs-board.tsx`: every
   `AssignedJob` already has `applicationId`. Add a link/button (for example in
   `.expert-job-actions`) to:

   ```tsx
   <Link
     className="customer-button customer-button-secondary"
     href={`/expert/messages?application=${encodeURIComponent(job.applicationId)}`}
     prefetch={false}
   >
     <MessageCircle size={14} aria-hidden="true" /> Message Customer
   </Link>
   ```

   The `?application=` entry calls `getOrCreateConversation`, which is
   idempotent and only succeeds for the application's professional or the job's
   customer. The resulting conversation URL uses `?conversation=<id>`.

## 5. Customer-side reference

The Customer integration is already implemented:

- Navigation entry: `src/app/customer/customer-nav.tsx` → `/customer/messages`.
- Page: `src/app/customer/messages/page.tsx`.
- Application card action: `src/app/customer/applications/applications-board.tsx`
  → `/customer/messages?application=<applicationId>`.
- Job details shortcut: `src/app/customer/jobs/[id]/page.tsx` → Messages.
- Styles: `src/app/globals.css`, shared `.chat-*` and `.messages-*` classes
  plus dark-theme overrides under `.customer-theme-scope[data-theme="dark"]`.

## 6. Verification checklist

- Apply the migration and confirm `get_my_conversations()` returns rows for both
  the customer and the application's professional. Pending applications are
  intentionally supported so customers and applicants can discuss work before
  acceptance.
- Verify the base schema prevents later mutation of `applications.job_id`,
  `applications.professional_id`, and `jobs.customer_id`, or add reviewed
  database protection on those tables.
- Verify another professional who applied to the same job receives no
  conversation/messages and cannot call `send_chat_message` for that
  conversation.
- Verify Realtime delivers a new message to the other open browser session and
  does not duplicate it.
- Verify the fallback pill changes to `Auto-refresh on` if Realtime is blocked
  and messages still arrive through polling/manual refresh.
- Run `npx tsc --noEmit`, `npm run lint`, and `npm run build`.
