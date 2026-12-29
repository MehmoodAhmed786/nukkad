-- Nukkad Customer Payment History foundation
-- Review this migration before applying it in the Supabase SQL Editor.
--
-- Design notes:
-- - No payment gateway integration is assumed. This is a manual/offline workflow.
-- - Customers may create only PENDING records for their own accepted applications.
-- - Only admins may verify a payment as PAID or move a PENDING payment to FAILED/CANCELLED.
-- - Only admins may move a PAID payment to REFUNDED.
-- - Customers can read only their own payment records and cannot read audit events.
-- - Professionals do not receive direct payment-table access; no professional payment
--   workflow exists yet, so no professional policy is granted.
-- - `payments.paid_at` records when an admin marked the payment PAID. It is a
--   verification timestamp, not necessarily the time the customer physically paid.
-- - Payment and audit records are retained. All payment/event foreign keys use
--   ON DELETE RESTRICT, and payment_events is append-only. No cascading deletes are used.
-- - Payment audit events are admin-readable only; customers never see admin identities.
-- - Apply this migration as a trusted, privileged migration owner (the Supabase
--   SQL Editor postgres role is expected). SECURITY DEFINER objects are owned by
--   that role, so that ownership must not be granted to untrusted roles.

begin;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null,
  customer_id uuid not null,
  professional_id uuid not null,
  application_id uuid not null,
  amount numeric(12,2) not null,
  currency text not null,
  payment_status text not null default 'PENDING',
  payment_method text not null default 'MANUAL',
  transaction_reference text null,
  provider_reference text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz null,
  verified_by uuid null,
  verified_at timestamptz null,

  constraint payments_job_id_fkey
    foreign key (job_id) references public.jobs(id) on delete restrict,
  constraint payments_customer_id_fkey
    foreign key (customer_id) references public.profiles(id) on delete restrict,
  constraint payments_professional_id_fkey
    foreign key (professional_id) references public.profiles(id) on delete restrict,
  constraint payments_application_id_fkey
    foreign key (application_id) references public.applications(id) on delete restrict,
  constraint payments_verified_by_fkey
    foreign key (verified_by) references public.profiles(id) on delete restrict,

  constraint payments_amount_positive check (amount > 0),
  constraint payments_currency_not_blank check (char_length(btrim(currency)) between 1 and 10),
  constraint payments_status_valid check (
    payment_status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')
  ),
  constraint payments_method_valid check (
    payment_method in (
      'MANUAL',
      'CASH',
      'UPI',
      'BANK_TRANSFER',
      'OTHER'
    )
  ),
  constraint payments_transaction_reference_length check (
    transaction_reference is null
    or char_length(btrim(transaction_reference)) between 1 and 120
  ),
  constraint payments_provider_reference_length check (
    provider_reference is null
    or char_length(btrim(provider_reference)) between 1 and 160
  ),
  constraint payments_paid_at_consistency check (
    (payment_status in ('PAID', 'REFUNDED') and paid_at is not null)
    or (payment_status in ('PENDING', 'FAILED', 'CANCELLED') and paid_at is null)
  )
);

comment on table public.payments is
  'Manual/offline customer payment records. Financial records are retained and use restrictive foreign keys.';
comment on column public.payments.paid_at is
  'Timestamp when an admin marked the payment PAID. This is a verification timestamp, not necessarily the time the offline payment was made.';
comment on column public.payments.verified_by is
  'Most recent admin who changed the payment status. Full history is retained in public.payment_events.';

create index if not exists payments_customer_created_idx
  on public.payments (customer_id, created_at desc);

create index if not exists payments_job_id_idx
  on public.payments (job_id);

create index if not exists payments_professional_id_idx
  on public.payments (professional_id);

create index if not exists payments_application_id_idx
  on public.payments (application_id);

create index if not exists payments_status_idx
  on public.payments (payment_status);

-- Prevent more than one open or verified payment for the same accepted application.
create unique index if not exists payments_one_active_application_uidx
  on public.payments (application_id)
  where payment_status in ('PENDING', 'PAID');

-- Jobs are single-assignment in the current workflow, so only one active payment
-- attempt is allowed per job as well.
create unique index if not exists payments_one_active_job_uidx
  on public.payments (job_id)
  where payment_status in ('PENDING', 'PAID');

-- Prevent duplicate transaction/provider references across payment attempts.
create unique index if not exists payments_transaction_reference_uidx
  on public.payments (transaction_reference)
  where transaction_reference is not null;

create unique index if not exists payments_provider_reference_uidx
  on public.payments (provider_reference)
  where provider_reference is not null;

-- Append-only audit trail. Events are inserted by the payment RPCs in the same
-- transaction as the payment insert/update. Do not cascade deletes from payments.
create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null,
  event_type text not null,
  previous_status text null,
  new_status text not null,
  previous_provider_reference text null,
  new_provider_reference text null,
  performed_by uuid not null,
  event_note text null,
  created_at timestamptz not null default now(),

  constraint payment_events_payment_id_fkey
    foreign key (payment_id) references public.payments(id) on delete restrict,
  constraint payment_events_performed_by_fkey
    foreign key (performed_by) references public.profiles(id) on delete restrict,

  constraint payment_events_type_valid check (
    event_type in ('PAYMENT_CREATED', 'STATUS_CHANGED')
  ),
  constraint payment_events_new_status_valid check (
    new_status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')
  ),
  constraint payment_events_previous_status_valid check (
    previous_status is null
    or previous_status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')
  ),
  constraint payment_events_transition_shape check (
    (
      event_type = 'PAYMENT_CREATED'
      and previous_status is null
      and new_status = 'PENDING'
    )
    or (
      event_type = 'STATUS_CHANGED'
      and previous_status is not null
      and previous_status <> new_status
    )
  ),
  constraint payment_events_note_length check (
    event_note is null
    or char_length(btrim(event_note)) between 1 and 500
  ),
  constraint payment_events_previous_reference_length check (
    previous_provider_reference is null
    or char_length(btrim(previous_provider_reference)) between 1 and 160
  ),
  constraint payment_events_new_reference_length check (
    new_provider_reference is null
    or char_length(btrim(new_provider_reference)) between 1 and 160
  )
);

comment on table public.payment_events is
  'Append-only payment audit events. Admin-readable only; customers do not receive access to admin identities or audit history.';
comment on column public.payment_events.previous_status is
  'NULL for PAYMENT_CREATED events; the prior status for STATUS_CHANGED events.';
comment on column public.payment_events.previous_provider_reference is
  'Provider reference before this event, preserving the original reference across refunds.';
comment on column public.payment_events.new_provider_reference is
  'Provider reference after this event.';

create index if not exists payment_events_payment_created_idx
  on public.payment_events (payment_id, created_at asc, id asc);

create index if not exists payment_events_performed_by_idx
  on public.payment_events (performed_by);

-- Keep updated_at accurate for direct admin/database updates as well as RPC updates.
create or replace function public.set_payments_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at
  before update on public.payments
  for each row
  execute function public.set_payments_updated_at();

-- Ensure each payment is linked to the application's job, customer, and professional.
create or replace function public.validate_payment_linkage()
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
    raise exception 'Application not found for payment linkage'
      using errcode = '23503';
  end if;

  select j.customer_id
    into v_customer_id
  from public.jobs j
  where j.id = v_job_id;

  if not found then
    raise exception 'Job not found for payment linkage'
      using errcode = '23503';
  end if;

  if new.job_id is distinct from v_job_id
     or new.professional_id is distinct from v_professional_id
     or new.customer_id is distinct from v_customer_id then
    raise exception 'Payment must match the job, customer, and professional from the application records'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_validate_linkage on public.payments;
create trigger payments_validate_linkage
  before insert or update
  on public.payments
  for each row
  execute function public.validate_payment_linkage();

-- Prevent mutation or deletion of audit events even for roles that can reach the
-- table directly. Only the payment RPCs may append events.
create or replace function public.prevent_payment_event_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Payment audit events are append-only and cannot be modified or deleted'
    using errcode = '42501';
end;
$$;

drop trigger if exists payment_events_prevent_mutation on public.payment_events;
create trigger payment_events_prevent_mutation
  before update or delete
  on public.payment_events
  for each row
  execute function public.prevent_payment_event_mutation();

-- Row Level Security: payments
alter table public.payments enable row level security;

drop policy if exists "Customers can view their own payments" on public.payments;
create policy "Customers can view their own payments"
  on public.payments
  for select
  to authenticated
  using (customer_id = auth.uid());

drop policy if exists "Admins can view all payments" on public.payments;
create policy "Admins can view all payments"
  on public.payments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role = 'admin'
    )
  );

-- Direct writes are intentionally not granted. Writes go through the audited RPCs below.
-- verified_by/verified_at are admin audit fields and are not exposed to customers
-- through direct table selects; admins get verification data via the admin RPCs
-- and the full actor history via payment_events.
revoke all on table public.payments from anon;
revoke all on table public.payments from authenticated;
grant select (
  id,
  job_id,
  customer_id,
  professional_id,
  application_id,
  amount,
  currency,
  payment_status,
  payment_method,
  transaction_reference,
  provider_reference,
  created_at,
  updated_at,
  paid_at
) on table public.payments to authenticated;
grant all on table public.payments to service_role;

-- Row Level Security: payment_events
-- Customers and professionals receive no direct audit-event access. Admins may
-- read audit events; no direct INSERT/UPDATE/DELETE grants are provided.
alter table public.payment_events enable row level security;

drop policy if exists "Admins can view payment events" on public.payment_events;
create policy "Admins can view payment events"
  on public.payment_events
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role = 'admin'
    )
  );

revoke all on table public.payment_events from anon;
revoke all on table public.payment_events from authenticated;
revoke all on table public.payment_events from service_role;
grant select on table public.payment_events to authenticated;
grant select on table public.payment_events to service_role;

-- Customer payment initiation for an accepted application.
-- Amount is derived server-side from applications.proposed_price and jobs.currency.
-- The job and application rows are locked and rechecked before the payment is inserted.
create or replace function public.initiate_application_payment(
  p_application_id uuid,
  p_payment_method text default 'MANUAL',
  p_transaction_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_method text;
  v_reference text;
  v_job_id uuid;
  v_owner_id uuid;
  v_job record;
  v_application record;
  v_currency text;
  v_payment_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  if p_application_id is null then
    raise exception 'Application is required'
      using errcode = '22023';
  end if;

  v_method := upper(btrim(coalesce(p_payment_method, 'MANUAL')));
  if v_method not in (
    'MANUAL',
    'CASH',
    'UPI',
    'BANK_TRANSFER',
    'OTHER'
  ) then
    raise exception 'Invalid payment method'
      using errcode = '22023';
  end if;

  v_reference := nullif(btrim(coalesce(p_transaction_reference, '')), '');
  if v_reference is not null and char_length(v_reference) > 120 then
    raise exception 'Transaction reference is too long'
      using errcode = '22023';
  end if;

  -- Initial read is used only to identify the rows and reject non-owners before
  -- taking row locks. Eligibility is rechecked after both rows are locked.
  select a.job_id, j.customer_id
    into v_job_id, v_owner_id
  from public.applications a
  join public.jobs j on j.id = a.job_id
  where a.id = p_application_id;

  if not found then
    raise exception 'Application not found or unavailable'
      using errcode = 'P0002';
  end if;

  if v_owner_id is distinct from v_user_id then
    raise exception 'Not authorized for this application'
      using errcode = '42501';
  end if;

  select
    j.id,
    j.customer_id,
    j.status::text as job_status,
    j.currency::text as currency
  into v_job
  from public.jobs j
  where j.id = v_job_id
  for update;

  if not found then
    raise exception 'Job not found or unavailable'
      using errcode = 'P0002';
  end if;

  select
    a.id,
    a.job_id,
    a.professional_id,
    a.proposed_price,
    a.status::text as application_status
  into v_application
  from public.applications a
  where a.id = p_application_id
  for update;

  if not found or v_application.job_id is distinct from v_job.id then
    raise exception 'Application not found or unavailable'
      using errcode = 'P0002';
  end if;

  if v_job.customer_id is distinct from v_user_id then
    raise exception 'Not authorized for this application'
      using errcode = '42501';
  end if;

  if upper(coalesce(v_application.application_status, '')) <> 'ACCEPTED' then
    raise exception 'Only accepted applications can be paid'
      using errcode = '22023';
  end if;

  if upper(coalesce(v_job.job_status, '')) not in (
    'ASSIGNED',
    'IN_PROGRESS',
    'COMPLETED'
  ) then
    raise exception 'This job is not eligible for payment'
      using errcode = '22023';
  end if;

  if v_application.proposed_price is null or v_application.proposed_price <= 0 then
    raise exception 'A positive accepted price is required before payment can be recorded'
      using errcode = '22023';
  end if;

  v_currency := upper(btrim(coalesce(v_job.currency, '')));
  if v_currency = '' then
    raise exception 'Job currency is required before payment can be recorded'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.payments p
    where p.application_id = p_application_id
      and p.payment_status in ('PENDING', 'PAID')
  ) then
    raise exception 'A pending or paid payment already exists for this application'
      using errcode = '23505';
  end if;

  if exists (
    select 1
    from public.payments p
    where p.job_id = v_job.id
      and p.payment_status in ('PENDING', 'PAID')
  ) then
    raise exception 'A pending or paid payment already exists for this job'
      using errcode = '23505';
  end if;

  insert into public.payments (
    job_id,
    customer_id,
    professional_id,
    application_id,
    amount,
    currency,
    payment_status,
    payment_method,
    transaction_reference
  )
  values (
    v_job.id,
    v_job.customer_id,
    v_application.professional_id,
    p_application_id,
    v_application.proposed_price,
    v_currency,
    'PENDING',
    v_method,
    v_reference
  )
  returning id into v_payment_id;

  insert into public.payment_events (
    payment_id,
    event_type,
    previous_status,
    new_status,
    previous_provider_reference,
    new_provider_reference,
    performed_by,
    event_note
  )
  values (
    v_payment_id,
    'PAYMENT_CREATED',
    null,
    'PENDING',
    null,
    null,
    v_user_id,
    null
  );

  return v_payment_id;
exception
  when unique_violation then
    raise exception 'A duplicate payment record already exists for this attempt'
      using errcode = '23505';
end;
$$;

-- Drop the superseded 3-argument signature if this migration was ever partially
-- applied during review. The live migration is expected to create only the
-- 4-argument function below.
drop function if exists public.admin_update_payment_status(uuid, text, text);

-- Admin-only payment verification/update.
-- PENDING -> PAID / FAILED / CANCELLED, and PAID -> REFUNDED.
-- The status update and audit event insert are one transaction.
create or replace function public.admin_update_payment_status(
  p_payment_id uuid,
  p_new_status text,
  p_provider_reference text default null,
  p_event_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_reference text;
  v_note text;
  v_current_status text;
  v_current_paid_at timestamptz;
  v_current_provider_reference text;
  v_new_provider_reference text;
begin
  if v_actor is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.user_roles ur
    where ur.user_id = v_actor
      and ur.role = 'admin'
  ) then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  if p_payment_id is null then
    raise exception 'Payment is required'
      using errcode = '22023';
  end if;

  v_status := upper(btrim(coalesce(p_new_status, '')));
  if v_status not in ('PAID', 'FAILED', 'CANCELLED', 'REFUNDED') then
    raise exception 'Unsupported payment status'
      using errcode = '22023';
  end if;

  v_reference := nullif(btrim(coalesce(p_provider_reference, '')), '');
  if v_reference is not null and char_length(v_reference) > 160 then
    raise exception 'Provider reference is too long'
      using errcode = '22023';
  end if;

  v_note := nullif(btrim(coalesce(p_event_note, '')), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Audit note is too long'
      using errcode = '22023';
  end if;

  select p.payment_status, p.paid_at, p.provider_reference
    into v_current_status, v_current_paid_at, v_current_provider_reference
  from public.payments p
  where p.id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment not found'
      using errcode = 'P0002';
  end if;

  if v_current_status = 'PENDING' then
    if v_status not in ('PAID', 'FAILED', 'CANCELLED') then
      raise exception 'Pending payments can only be marked PAID, FAILED, or CANCELLED'
        using errcode = '22023';
    end if;
  elsif v_current_status = 'PAID' then
    if v_status <> 'REFUNDED' then
      raise exception 'Paid payments can only be marked REFUNDED'
        using errcode = '22023';
    end if;
  else
    raise exception 'This payment can no longer be updated'
      using errcode = '22023';
  end if;

  v_new_provider_reference := coalesce(v_reference, v_current_provider_reference);

  update public.payments
  set payment_status = v_status,
      provider_reference = v_new_provider_reference,
      paid_at = case when v_status = 'PAID' then now() else v_current_paid_at end,
      verified_by = v_actor,
      verified_at = now(),
      updated_at = now()
  where id = p_payment_id;

  insert into public.payment_events (
    payment_id,
    event_type,
    previous_status,
    new_status,
    previous_provider_reference,
    new_provider_reference,
    performed_by,
    event_note
  )
  values (
    p_payment_id,
    'STATUS_CHANGED',
    v_current_status,
    v_status,
    v_current_provider_reference,
    v_new_provider_reference,
    v_actor,
    v_note
  );

  return p_payment_id;
exception
  when unique_violation then
    raise exception 'Provider reference is already used by another payment'
      using errcode = '23505';
end;
$$;

-- Admin-only paginated payment review list. This returns only the fields needed
-- for verification, including limited job/customer/professional context, even
-- when the underlying jobs/profiles tables have restrictive RLS policies.
create or replace function public.admin_list_payments(
  p_limit integer default 200,
  p_offset integer default 0
)
returns table (
  id uuid,
  job_id uuid,
  application_id uuid,
  amount numeric,
  currency text,
  payment_status text,
  payment_method text,
  transaction_reference text,
  provider_reference text,
  created_at timestamptz,
  updated_at timestamptz,
  paid_at timestamptz,
  verified_at timestamptz,
  job_title text,
  job_status text,
  customer_name text,
  professional_name text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = 'admin'
  ) then
    raise exception 'Admin access required'
      using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.job_id,
    p.application_id,
    p.amount,
    p.currency,
    p.payment_status,
    p.payment_method,
    p.transaction_reference,
    p.provider_reference,
    p.created_at,
    p.updated_at,
    p.paid_at,
    p.verified_at,
    j.title::text as job_title,
    j.status::text as job_status,
    c.full_name::text as customer_name,
    pr.full_name::text as professional_name
  from public.payments p
  left join public.jobs j on j.id = p.job_id
  left join public.profiles c on c.id = p.customer_id
  left join public.profiles pr on pr.id = p.professional_id
  order by p.created_at desc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 200), 500))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

revoke all on function public.set_payments_updated_at() from public, anon, authenticated;
revoke all on function public.validate_payment_linkage() from public, anon, authenticated;
revoke all on function public.prevent_payment_event_mutation() from public, anon, authenticated;

revoke all on function public.admin_list_payments(integer, integer) from public, anon, authenticated;
grant execute on function public.admin_list_payments(integer, integer) to authenticated;

revoke all on function public.initiate_application_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.initiate_application_payment(uuid, text, text) to authenticated;

revoke all on function public.admin_update_payment_status(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_payment_status(uuid, text, text, text) to authenticated;

commit;
