-- Nukkad Admin cancellation decision RPC
-- Review this migration before applying it in the Supabase SQL Editor.
--
-- Design notes:
-- - SECURITY DEFINER with explicit authentication and Admin role checks,
--   matching the existing Admin payment/profile RPC pattern.
-- - Uses the existing cancellation_status enum values: PENDING, ACCEPTED, REJECTED.
-- - Only PENDING requests can be decided, preventing duplicate or invalid decisions.
-- - Approving is allowed only for ASSIGNED or IN_PROGRESS jobs and marks the
--   related job CANCELLED using the existing job_status enum.
-- - Approving also rejects sibling PENDING requests for the same job while
--   preserving the selected request as ACCEPTED.
-- - Rejecting a request changes only that request and leaves the job and
--   sibling requests unchanged.
-- - Records the deciding Admin in responded_by and the decision time in responded_at.
-- - Lock order is the associated job row first, then the selected request row,
--   so simultaneous decisions for the same job are serialized without deadlocks.
-- - Apply as a trusted privileged migration owner (the Supabase SQL Editor
--   postgres role is expected). SECURITY DEFINER ownership must not be granted
--   to untrusted roles.

begin;

create or replace function public.admin_decide_cancellation_request(
  p_request_id uuid,
  p_decision text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_decision text;
  v_request_status text;
  v_job_id uuid;
  v_locked_job_id uuid;
  v_job_status text;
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

  if p_request_id is null then
    raise exception 'Cancellation request is required'
      using errcode = '22023';
  end if;

  v_decision := upper(btrim(coalesce(p_decision, '')));
  if v_decision not in ('ACCEPTED', 'REJECTED') then
    raise exception 'Decision must be ACCEPTED or REJECTED'
      using errcode = '22023';
  end if;

  -- Read the request's job linkage without locking so the associated job can
  -- be locked first. This keeps a consistent lock order across concurrent
  -- decisions for the same job and avoids deadlocks on sibling requests.
  select cr.job_id
    into v_job_id
  from public.job_cancellation_requests cr
  where cr.id = p_request_id;

  if not found then
    raise exception 'Cancellation request not found'
      using errcode = 'P0002';
  end if;

  select j.status::text
    into v_job_status
  from public.jobs j
  where j.id = v_job_id
  for update;

  if not found then
    raise exception 'Job not found'
      using errcode = 'P0002';
  end if;

  select cr.job_id, cr.status::text
    into v_locked_job_id, v_request_status
  from public.job_cancellation_requests cr
  where cr.id = p_request_id
  for update;

  if not found then
    raise exception 'Cancellation request not found'
      using errcode = 'P0002';
  end if;

  if v_locked_job_id is distinct from v_job_id then
    raise exception 'Cancellation request changed while processing. Please retry.'
      using errcode = '40001';
  end if;

  if upper(coalesce(v_request_status, '')) <> 'PENDING' then
    raise exception 'This cancellation request has already been decided'
      using errcode = '22023';
  end if;

  if v_decision = 'ACCEPTED' then
    if upper(coalesce(v_job_status, '')) = 'COMPLETED' then
      raise exception 'Completed jobs cannot be cancelled'
        using errcode = '22023';
    end if;

    if upper(coalesce(v_job_status, '')) = 'CANCELLED' then
      raise exception 'This job has already been cancelled'
        using errcode = '22023';
    end if;

    if upper(coalesce(v_job_status, '')) not in (
      'ASSIGNED',
      'IN_PROGRESS'
    ) then
      raise exception 'Only assigned or in-progress jobs can be cancelled'
        using errcode = '22023';
    end if;

    update public.jobs j
    set status = 'CANCELLED'::public.job_status,
        updated_at = now()
    where j.id = v_job_id;

    -- Close sibling pending requests for the same job so no stale request
    -- remains actionable after the job is cancelled.
    update public.job_cancellation_requests cr
    set status = 'REJECTED'::public.cancellation_status,
        responded_by = v_actor,
        responded_at = now()
    where cr.job_id = v_job_id
      and cr.id <> p_request_id
      and cr.status = 'PENDING'::public.cancellation_status;
  end if;

  update public.job_cancellation_requests cr
  set status = v_decision::public.cancellation_status,
      responded_by = v_actor,
      responded_at = now()
  where cr.id = p_request_id;

  return p_request_id;
end;
$$;

revoke all on function public.admin_decide_cancellation_request(uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_decide_cancellation_request(uuid, text)
  to authenticated;

commit;

notify pgrst, 'reload schema';