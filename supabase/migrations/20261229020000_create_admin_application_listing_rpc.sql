-- Nukkad Admin application listing RPCs
-- Review this migration before applying it in the Supabase SQL Editor.
--
-- Design notes:
-- - Admin application listing needs related job and profile display names
--   without granting broad SELECT access to public.profiles or public.jobs.
-- - Both functions are SECURITY DEFINER and repeat the explicit authentication
--   and Admin role checks used by the existing payment Admin RPCs.
-- - Missing related records are returned with clean fallback labels.
-- - Only the fields needed by the Admin Applications page are returned.
-- - Apply as a trusted privileged migration owner (the Supabase SQL Editor
--   postgres role is expected). SECURITY DEFINER ownership must not be granted
--   to untrusted roles.

begin;

create or replace function public.admin_count_applications()
returns bigint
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

  return (select count(*) from public.applications);
end;
$$;

create or replace function public.admin_list_applications(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  job_title text,
  professional_name text,
  customer_name text,
  proposed_price numeric,
  message text,
  status text,
  created_at timestamptz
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
    a.id,
    coalesce(nullif(btrim(j.title::text), ''), 'Unknown Job') as job_title,
    coalesce(
      nullif(btrim(prof.full_name::text), ''),
      'Unknown User'
    ) as professional_name,
    coalesce(
      nullif(btrim(cust.full_name::text), ''),
      'Unknown User'
    ) as customer_name,
    a.proposed_price,
    a.message::text,
    a.status::text,
    a.created_at
  from public.applications a
  left join public.jobs j on j.id = a.job_id
  left join public.profiles prof on prof.id = a.professional_id
  left join public.profiles cust on cust.id = j.customer_id
  order by a.created_at desc, a.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

revoke all on function public.admin_count_applications() from public, anon, authenticated;
grant execute on function public.admin_count_applications() to authenticated;

revoke all on function public.admin_list_applications(integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_applications(integer, integer)
  to authenticated;

commit;

notify pgrst, 'reload schema';