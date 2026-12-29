-- Nukkad Admin profile read RPCs
-- Review this migration before applying it in the Supabase SQL Editor.
--
-- Design notes:
-- - Admin overview/user listing must not require a table-level SELECT grant on
--   public.profiles and must not widen the existing profiles RLS policies.
-- - Both functions are SECURITY DEFINER and repeat the explicit authentication
--   and Admin role checks used by the existing payment Admin RPCs.
-- - Only limited fields needed by the Admin Users page are returned.
-- - Apply as a trusted privileged migration owner (the Supabase SQL Editor
--   postgres role is expected). SECURITY DEFINER ownership must not be granted
--   to untrusted roles.

begin;

create or replace function public.admin_count_profiles()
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

  return (select count(*) from public.profiles);
end;
$$;

create or replace function public.admin_list_profiles(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  full_name text,
  city text,
  area text,
  phone text,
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
    p.id,
    p.full_name::text,
    p.city::text,
    p.area::text,
    p.phone::text,
    p.created_at
  from public.profiles p
  order by p.created_at desc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

revoke all on function public.admin_count_profiles() from public, anon, authenticated;
grant execute on function public.admin_count_profiles() to authenticated;

revoke all on function public.admin_list_profiles(integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_profiles(integer, integer)
  to authenticated;

commit;

notify pgrst, 'reload schema';
