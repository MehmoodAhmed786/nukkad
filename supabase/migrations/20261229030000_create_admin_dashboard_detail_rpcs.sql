-- Nukkad Admin dashboard detail RPCs
-- Review this migration before applying it in the Supabase SQL Editor.
--
-- Design notes:
-- - Admin Skills, Categories, and Cancellations pages need related profile,
--   skill, category, job, and application context without broad grants on
--   public.profiles or weakening RLS.
-- - Every function is SECURITY DEFINER, uses an empty search_path, and repeats
--   the explicit authentication and Admin role checks used by the existing
--   payment Admin RPCs.
-- - Missing related records return clean fallback labels.
-- - Apply as a trusted privileged migration owner (the Supabase SQL Editor
--   postgres role is expected). SECURITY DEFINER ownership must not be granted
--   to untrusted roles.

begin;

-- Skills ---------------------------------------------------------------------

create or replace function public.admin_count_skills()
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

  return (select count(*) from public.professional_skills);
end;
$$;

create or replace function public.admin_list_skills(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  professional_name text,
  skill_name text,
  skill_slug text,
  skill_description text,
  category_name text,
  status text,
  admin_notes text,
  created_at timestamptz,
  verified_at timestamptz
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
    ps.id,
    coalesce(
      nullif(btrim(prof.full_name::text), ''),
      'Unknown User'
    ) as professional_name,
    coalesce(
      nullif(btrim(s.name::text), ''),
      'Unknown Skill'
    ) as skill_name,
    s.slug::text as skill_slug,
    s.description::text as skill_description,
    coalesce(
      nullif(btrim(cat.name::text), ''),
      'Unknown Category'
    ) as category_name,
    ps.status::text,
    ps.admin_notes::text,
    ps.created_at,
    ps.verified_at
  from public.professional_skills ps
  left join public.profiles prof on prof.id = ps.professional_id
  left join public.skills s on s.id = ps.skill_id
  left join public.categories cat on cat.id = s.category_id
  order by ps.created_at desc, ps.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- Categories -----------------------------------------------------------------

create or replace function public.admin_count_categories()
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

  return (select count(*) from public.categories);
end;
$$;

create or replace function public.admin_list_categories(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  name text,
  slug text,
  description text,
  icon text,
  is_active boolean,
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
    c.id,
    coalesce(nullif(btrim(c.name::text), ''), 'Unknown Category') as name,
    c.slug::text,
    c.description::text,
    c.icon::text,
    c.is_active,
    c.created_at
  from public.categories c
  order by c.name asc, c.id asc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- Cancellations --------------------------------------------------------------

create or replace function public.admin_count_cancellations()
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

  return (select count(*) from public.job_cancellation_requests);
end;
$$;

create or replace function public.admin_list_cancellations(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  job_title text,
  customer_name text,
  professional_name text,
  requested_by_name text,
  requested_by_role text,
  reason text,
  status text,
  created_at timestamptz,
  responded_at timestamptz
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
    cr.id,
    coalesce(nullif(btrim(j.title::text), ''), 'Unknown Job') as job_title,
    coalesce(
      nullif(btrim(cust.full_name::text), ''),
      'Unknown User'
    ) as customer_name,
    coalesce(
      nullif(btrim(prof.full_name::text), ''),
      'Unknown User'
    ) as professional_name,
    coalesce(
      nullif(btrim(req.full_name::text), ''),
      'Unknown User'
    ) as requested_by_name,
    case
      when j.customer_id is not null and cr.requested_by = j.customer_id
        then 'Customer'
      when ap.professional_id is not null
        and cr.requested_by = ap.professional_id
        then 'Professional'
      else 'Unknown role'
    end as requested_by_role,
    cr.reason::text,
    cr.status::text,
    cr.created_at,
    cr.responded_at
  from public.job_cancellation_requests cr
  left join public.jobs j on j.id = cr.job_id
  left join public.profiles cust on cust.id = j.customer_id
  left join lateral (
    select a.professional_id
    from public.applications a
    where a.job_id = j.id
      and a.status = 'ACCEPTED'
    order by a.created_at desc, a.id desc
    limit 1
  ) ap on true
  left join public.profiles prof on prof.id = ap.professional_id
  left join public.profiles req on req.id = cr.requested_by
  order by cr.created_at desc, cr.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- Execution privileges -------------------------------------------------------

revoke all on function public.admin_count_skills() from public, anon, authenticated;
grant execute on function public.admin_count_skills() to authenticated;

revoke all on function public.admin_list_skills(integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_skills(integer, integer)
  to authenticated;

revoke all on function public.admin_count_categories() from public, anon, authenticated;
grant execute on function public.admin_count_categories() to authenticated;

revoke all on function public.admin_list_categories(integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_categories(integer, integer)
  to authenticated;

revoke all on function public.admin_count_cancellations() from public, anon, authenticated;
grant execute on function public.admin_count_cancellations() to authenticated;

revoke all on function public.admin_list_cancellations(integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_cancellations(integer, integer)
  to authenticated;

commit;

notify pgrst, 'reload schema';