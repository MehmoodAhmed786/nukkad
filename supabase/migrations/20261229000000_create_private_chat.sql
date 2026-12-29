-- Nukkad private customer-expert chat foundation
-- One private conversation per application, plus immutable messages.
--
-- Security model:
-- - A conversation is linked to one application and the application's job,
--   customer, and professional. The linkage is validated by the database.
-- - Only the job's customer and the application's professional can access the
--   conversation. Other applicants, including applicants to the same job, cannot.
-- - All conversation/message writes go through security-definer RPCs that use
--   auth.uid() as the sender/reader. Client-supplied user IDs are never trusted.
-- - Private chats are intentionally not exposed to admins through these tables.
--   Admin-specific workflows must add an explicitly reviewed admin RPC if needed.

begin;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  job_id uuid not null,
  customer_id uuid not null,
  professional_id uuid not null,
  customer_last_read_at timestamptz not null default now(),
  professional_last_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint conversations_application_id_key unique (application_id),
  constraint conversations_application_id_fkey
    foreign key (application_id) references public.applications(id) on delete cascade,
  constraint conversations_job_id_fkey
    foreign key (job_id) references public.jobs(id) on delete cascade,
  constraint conversations_customer_id_fkey
    foreign key (customer_id) references public.profiles(id) on delete restrict,
  constraint conversations_professional_id_fkey
    foreign key (professional_id) references public.profiles(id) on delete restrict,
  constraint conversations_distinct_participants check (customer_id <> professional_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  sender_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),

  constraint messages_conversation_id_fkey
    foreign key (conversation_id) references public.conversations(id) on delete cascade,
  constraint messages_sender_id_fkey
    foreign key (sender_id) references public.profiles(id) on delete restrict,
  constraint messages_body_length check (char_length(body) between 1 and 2000),
  constraint messages_body_trimmed check (body = btrim(body))
);

create index if not exists conversations_customer_updated_idx
  on public.conversations (customer_id, updated_at desc);

create index if not exists conversations_professional_updated_idx
  on public.conversations (professional_id, updated_at desc);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc, id desc);

create index if not exists messages_sender_idx
  on public.messages (sender_id);

-- Validate that a conversation always mirrors its application, job, customer,
-- and professional. This also prevents accidental linkage changes on update.
create or replace function public.validate_conversation_linkage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid;
  v_professional_id uuid;
  v_customer_id uuid;
begin
  select a.job_id, a.professional_id
    into v_job_id, v_professional_id
  from public.applications a
  where a.id = new.application_id;

  if not found then
    raise exception 'Application not found for conversation linkage'
      using errcode = '23503';
  end if;

  select j.customer_id
    into v_customer_id
  from public.jobs j
  where j.id = v_job_id;

  if not found then
    raise exception 'Job not found for conversation linkage'
      using errcode = '23503';
  end if;

  if new.job_id is distinct from v_job_id
     or new.customer_id is distinct from v_customer_id
     or new.professional_id is distinct from v_professional_id then
    raise exception 'Conversation must match the application job, customer, and professional'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists conversations_validate_linkage on public.conversations;
create trigger conversations_validate_linkage
  before insert or update
  on public.conversations
  for each row
  execute function public.validate_conversation_linkage();

-- Only the two conversation participants may be recorded as message senders.
create or replace function public.validate_message_sender()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_professional_id uuid;
begin
  select c.customer_id, c.professional_id
    into v_customer_id, v_professional_id
  from public.conversations c
  where c.id = new.conversation_id;

  if not found then
    raise exception 'Conversation not found for message'
      using errcode = '23503';
  end if;

  if new.sender_id is distinct from v_customer_id
     and new.sender_id is distinct from v_professional_id then
    raise exception 'Sender is not a participant in this conversation'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists messages_validate_sender on public.messages;
create trigger messages_validate_sender
  before insert
  on public.messages
  for each row
  execute function public.validate_message_sender();

-- Keep the conversation ordering timestamp in sync with new messages.
create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set updated_at = greatest(updated_at, new.created_at)
  where id = new.conversation_id;

  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert
  on public.messages
  for each row
  execute function public.touch_conversation_on_message();

-- Row Level Security: conversations
alter table public.conversations enable row level security;

drop policy if exists "Participants can view their conversations" on public.conversations;
create policy "Participants can view their conversations"
  on public.conversations
  for select
  to authenticated
  using (
    customer_id = auth.uid()
    or professional_id = auth.uid()
  );

-- Row Level Security: messages
alter table public.messages enable row level security;

drop policy if exists "Participants can view their messages" on public.messages;
create policy "Participants can view their messages"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.customer_id = auth.uid() or c.professional_id = auth.uid())
    )
  );

-- Defense in depth: even if insert is granted later, a user can only insert as
-- themselves into a conversation they participate in. Normal writes use the RPC.
drop policy if exists "Participants can send messages as themselves" on public.messages;
create policy "Participants can send messages as themselves"
  on public.messages
  for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.customer_id = auth.uid() or c.professional_id = auth.uid())
    )
  );

-- Permissions: reads are available to authenticated participants through RLS.
-- All writes go through the audited/validated RPCs below.
revoke all on table public.conversations from public, anon, authenticated;
revoke all on table public.messages from public, anon, authenticated;

grant select on table public.conversations to authenticated;
grant select on table public.messages to authenticated;

grant all on table public.conversations to service_role;
grant all on table public.messages to service_role;

-- Get the existing conversation for an application, or create it when the
-- authenticated user is the job's customer or the application's professional.
create or replace function public.get_or_create_conversation(
  p_application_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_job_id uuid;
  v_customer_id uuid;
  v_professional_id uuid;
  v_conversation_id uuid;
  v_existing_job_id uuid;
  v_existing_customer_id uuid;
  v_existing_professional_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  if p_application_id is null then
    raise exception 'Application is required'
      using errcode = '22023';
  end if;

  select a.job_id, a.professional_id
    into v_job_id, v_professional_id
  from public.applications a
  where a.id = p_application_id;

  if not found then
    raise exception 'Application not found or unavailable'
      using errcode = 'P0002';
  end if;

  select j.customer_id
    into v_customer_id
  from public.jobs j
  where j.id = v_job_id;

  if not found then
    raise exception 'Application not found or unavailable'
      using errcode = 'P0002';
  end if;

  if v_user_id is distinct from v_customer_id
     and v_user_id is distinct from v_professional_id then
    raise exception 'Application not found or unavailable'
      using errcode = '42501';
  end if;

  insert into public.conversations (
    application_id,
    job_id,
    customer_id,
    professional_id
  )
  values (
    p_application_id,
    v_job_id,
    v_customer_id,
    v_professional_id
  )
  on conflict (application_id) do nothing;

  select c.id, c.job_id, c.customer_id, c.professional_id
    into
      v_conversation_id,
      v_existing_job_id,
      v_existing_customer_id,
      v_existing_professional_id
  from public.conversations c
  where c.application_id = p_application_id;

  if v_conversation_id is null then
    raise exception 'Conversation could not be created'
      using errcode = 'P0001';
  end if;

  -- Fail closed if the stored conversation no longer mirrors the current
  -- application/job linkage or no longer includes the caller as a participant.
  -- This protects against upstream application/job ownership columns changing
  -- after the conversation was created.
  if v_existing_job_id is distinct from v_job_id
     or v_existing_customer_id is distinct from v_customer_id
     or v_existing_professional_id is distinct from v_professional_id
     or (
       v_user_id is distinct from v_existing_customer_id
       and v_user_id is distinct from v_existing_professional_id
     ) then
    raise exception 'Conversation no longer matches the application participants or job owner'
      using errcode = '42501';
  end if;

  return v_conversation_id;
end;
$$;

-- Return the authenticated user's conversations with job, application,
-- counterpart profile, last message, and unread count.
create or replace function public.get_my_conversations()
returns table (
  conversation_id uuid,
  job_id uuid,
  job_title text,
  job_status text,
  application_id uuid,
  application_status text,
  customer_id uuid,
  professional_id uuid,
  counterpart_id uuid,
  counterpart_name text,
  counterpart_avatar_url text,
  counterpart_city text,
  counterpart_area text,
  counterpart_bio text,
  last_message_body text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  unread_count bigint,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id as conversation_id,
    c.job_id,
    j.title::text as job_title,
    j.status::text as job_status,
    c.application_id,
    a.status::text as application_status,
    c.customer_id,
    c.professional_id,
    case
      when c.customer_id = auth.uid() then c.professional_id
      else c.customer_id
    end as counterpart_id,
    case
      when c.customer_id = auth.uid() then pp.full_name
      else cp.full_name
    end as counterpart_name,
    case
      when c.customer_id = auth.uid() then pp.avatar_url
      else cp.avatar_url
    end as counterpart_avatar_url,
    case
      when c.customer_id = auth.uid() then pp.city
      else cp.city
    end as counterpart_city,
    case
      when c.customer_id = auth.uid() then pp.area
      else cp.area
    end as counterpart_area,
    case
      when c.customer_id = auth.uid() then pp.bio
      else cp.bio
    end as counterpart_bio,
    lm.body as last_message_body,
    lm.created_at as last_message_at,
    lm.sender_id as last_message_sender_id,
    (
      select count(*)
      from public.messages m
      where m.conversation_id = c.id
        and m.sender_id <> auth.uid()
        and m.created_at > case
          when c.customer_id = auth.uid() then c.customer_last_read_at
          else c.professional_last_read_at
        end
    ) as unread_count,
    c.created_at,
    c.updated_at
  from public.conversations c
  join public.jobs j on j.id = c.job_id
  join public.applications a on a.id = c.application_id
  left join public.profiles cp on cp.id = c.customer_id
  left join public.profiles pp on pp.id = c.professional_id
  left join lateral (
    select m.body, m.created_at, m.sender_id
    from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc, m.id desc
    limit 1
  ) lm on true
  where c.customer_id = auth.uid()
     or c.professional_id = auth.uid()
  order by coalesce(lm.created_at, c.created_at) desc, c.id desc;
$$;

-- Return one page of messages, newest first so the caller can fetch older pages
-- with the (created_at, id) cursor. The action reverses the page for display.
create or replace function public.get_conversation_messages(
  p_conversation_id uuid,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 30
)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and (c.customer_id = v_user_id or c.professional_id = v_user_id)
  ) then
    raise exception 'Conversation not found or unavailable'
      using errcode = '42501';
  end if;

  return query
  select m.id, m.conversation_id, m.sender_id, m.body, m.created_at
  from public.messages m
  where m.conversation_id = p_conversation_id
    and (
      p_before_created_at is null
      or m.created_at < p_before_created_at
      or (
        m.created_at = p_before_created_at
        and (p_before_id is null or m.id < p_before_id)
      )
    )
  order by m.created_at desc, m.id desc
  limit v_limit + 1;
end;
$$;

-- Send a message as the authenticated participant. The sender is derived from
-- auth.uid() and cannot be supplied by the caller.
create or replace function public.send_chat_message(
  p_conversation_id uuid,
  p_body text
)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_message_id uuid;
  v_message_conversation_id uuid;
  v_message_sender_id uuid;
  v_message_body text;
  v_message_created_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  if p_conversation_id is null then
    raise exception 'Conversation is required'
      using errcode = '22023';
  end if;

  if char_length(v_body) = 0 then
    raise exception 'Message cannot be empty'
      using errcode = '22023';
  end if;

  if char_length(v_body) > 2000 then
    raise exception 'Message is too long'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and (c.customer_id = v_user_id or c.professional_id = v_user_id)
  ) then
    raise exception 'Conversation not found or unavailable'
      using errcode = '42501';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation_id, v_user_id, v_body)
  returning
    messages.id,
    messages.conversation_id,
    messages.sender_id,
    messages.body,
    messages.created_at
  into
    v_message_id,
    v_message_conversation_id,
    v_message_sender_id,
    v_message_body,
    v_message_created_at;

  return query
  select
    v_message_id,
    v_message_conversation_id,
    v_message_sender_id,
    v_message_body,
    v_message_created_at;
end;
$$;

-- Mark the authenticated participant's side of a conversation as read.
create or replace function public.mark_conversation_read(
  p_conversation_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_read_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  update public.conversations c
  set
    customer_last_read_at = case
      when c.customer_id = v_user_id then now()
      else c.customer_last_read_at
    end,
    professional_last_read_at = case
      when c.professional_id = v_user_id then now()
      else c.professional_last_read_at
    end
  where c.id = p_conversation_id
    and (c.customer_id = v_user_id or c.professional_id = v_user_id)
  returning case
    when c.customer_id = v_user_id then c.customer_last_read_at
    else c.professional_last_read_at
  end into v_read_at;

  if v_read_at is null then
    raise exception 'Conversation not found or unavailable'
      using errcode = '42501';
  end if;

  return v_read_at;
end;
$$;

-- Function permissions
revoke all on function public.validate_conversation_linkage() from public, anon, authenticated;
revoke all on function public.validate_message_sender() from public, anon, authenticated;
revoke all on function public.touch_conversation_on_message() from public, anon, authenticated;

revoke all on function public.get_or_create_conversation(uuid) from public, anon, authenticated;
revoke all on function public.get_my_conversations() from public, anon, authenticated;
revoke all on function public.get_conversation_messages(uuid, timestamptz, uuid, integer) from public, anon, authenticated;
revoke all on function public.send_chat_message(uuid, text) from public, anon, authenticated;
revoke all on function public.mark_conversation_read(uuid) from public, anon, authenticated;

grant execute on function public.get_or_create_conversation(uuid) to authenticated;
grant execute on function public.get_my_conversations() to authenticated;
grant execute on function public.get_conversation_messages(uuid, timestamptz, uuid, integer) to authenticated;
grant execute on function public.send_chat_message(uuid, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Realtime: stream new messages and new conversations to authorized clients.
-- Postgres Changes respects the RLS SELECT policies on these tables.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'conversations'
    ) then
      alter publication supabase_realtime add table public.conversations;
    end if;
  end if;
end;
$$;

commit;

notify pgrst, 'reload schema';
