-- Nukkad Admin skill verification and category management RPCs
-- Review this migration before applying it in the Supabase SQL Editor.
--
-- Design notes:
-- - All mutations are SECURITY DEFINER and repeat the explicit authentication
--   and Admin role checks used by the existing payment Admin RPCs.
-- - Skill decisions are limited to VERIFIED / REJECTED, validate note length,
--   and record the deciding Admin and decision timestamp in existing columns.
-- - Category changes validate inputs and duplicates server-side. Deletion is
--   blocked while skills or jobs still reference the category; no cascading
--   deletes are used.
-- - Apply as a trusted privileged migration owner (the Supabase SQL Editor
--   postgres role is expected). SECURITY DEFINER ownership must not be granted
--   to untrusted roles.

begin;

-- Skill verification ---------------------------------------------------------

create or replace function public.admin_decide_professional_skill(
  p_skill_id uuid,
  p_new_status text,
  p_admin_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_notes text;
  v_current_status text;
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

  if p_skill_id is null then
    raise exception 'Skill request is required'
      using errcode = '22023';
  end if;

  v_status := upper(btrim(coalesce(p_new_status, '')));
  if v_status not in ('VERIFIED', 'REJECTED') then
    raise exception 'Decision must be VERIFIED or REJECTED'
      using errcode = '22023';
  end if;

  v_notes := nullif(btrim(coalesce(p_admin_notes, '')), '');
  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Admin notes must be 500 characters or fewer'
      using errcode = '22023';
  end if;

  select ps.status::text
    into v_current_status
  from public.professional_skills ps
  where ps.id = p_skill_id
  for update;

  if not found then
    raise exception 'Skill request not found'
      using errcode = 'P0002';
  end if;

  -- Existing REVOKED records can be deliberately re-reviewed to VERIFIED or
  -- REJECTED. Repeating the current status is rejected.
  if upper(coalesce(v_current_status, '')) = v_status then
    raise exception 'This skill already has that status'
      using errcode = '22023';
  end if;

  if upper(coalesce(v_current_status, '')) not in (
    'PENDING',
    'VERIFIED',
    'REJECTED',
    'REVOKED'
  ) then
    raise exception 'This skill has an unsupported status'
      using errcode = '22023';
  end if;

  update public.professional_skills ps
  set status = v_status::public.skill_verification_status,
      admin_notes = v_notes,
      verified_by = v_actor,
      verified_at = now(),
      updated_at = now()
  where ps.id = p_skill_id;

  return p_skill_id;
end;
$$;

-- Category management --------------------------------------------------------

create or replace function public.admin_create_category(
  p_name text,
  p_slug text,
  p_description text default null,
  p_icon text default null,
  p_is_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
  v_slug text;
  v_description text;
  v_icon text;
  v_category_id uuid := gen_random_uuid();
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

  v_name := btrim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'Category name is required'
      using errcode = '22023';
  end if;
  if char_length(v_name) > 100 then
    raise exception 'Category name must be 100 characters or fewer'
      using errcode = '22023';
  end if;

  v_slug := lower(btrim(coalesce(p_slug, '')));
  if v_slug = '' then
    raise exception 'Category slug is required'
      using errcode = '22023';
  end if;
  if v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug must use lowercase letters, numbers, and hyphens'
      using errcode = '22023';
  end if;
  if char_length(v_slug) > 80 then
    raise exception 'Category slug must be 80 characters or fewer'
      using errcode = '22023';
  end if;

  v_description := nullif(btrim(coalesce(p_description, '')), '');
  if v_description is not null and char_length(v_description) > 1000 then
    raise exception 'Category description must be 1000 characters or fewer'
      using errcode = '22023';
  end if;

  v_icon := nullif(btrim(coalesce(p_icon, '')), '');
  if v_icon is not null and char_length(v_icon) > 100 then
    raise exception 'Category icon must be 100 characters or fewer'
      using errcode = '22023';
  end if;

  if p_is_active is null then
    raise exception 'Category active status is required'
      using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.categories:write'));

  if exists (
    select 1
    from public.categories c
    where lower(btrim(c.name::text)) = lower(v_name)
  ) then
    raise exception 'A category with this name already exists'
      using errcode = '23505';
  end if;

  if exists (
    select 1
    from public.categories c
    where lower(btrim(c.slug::text)) = v_slug
  ) then
    raise exception 'A category with this slug already exists'
      using errcode = '23505';
  end if;

  insert into public.categories (
    id,
    name,
    slug,
    description,
    icon,
    is_active,
    created_at
  )
  values (
    v_category_id,
    v_name,
    v_slug,
    v_description,
    v_icon,
    p_is_active,
    now()
  );

  return v_category_id;
exception
  when unique_violation then
    raise exception 'A category with this name or slug already exists'
      using errcode = '23505';
  when check_violation or string_data_right_truncation then
    raise exception 'Category details are invalid or exceed allowed database limits'
      using errcode = '22023';
end;
$$;

create or replace function public.admin_update_category(
  p_category_id uuid,
  p_name text,
  p_slug text,
  p_description text default null,
  p_icon text default null,
  p_is_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
  v_slug text;
  v_description text;
  v_icon text;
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

  if p_category_id is null then
    raise exception 'Category is required'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
  ) then
    raise exception 'Category not found'
      using errcode = 'P0002';
  end if;

  v_name := btrim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'Category name is required'
      using errcode = '22023';
  end if;
  if char_length(v_name) > 100 then
    raise exception 'Category name must be 100 characters or fewer'
      using errcode = '22023';
  end if;

  v_slug := lower(btrim(coalesce(p_slug, '')));
  if v_slug = '' then
    raise exception 'Category slug is required'
      using errcode = '22023';
  end if;
  if v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Slug must use lowercase letters, numbers, and hyphens'
      using errcode = '22023';
  end if;
  if char_length(v_slug) > 80 then
    raise exception 'Category slug must be 80 characters or fewer'
      using errcode = '22023';
  end if;

  v_description := nullif(btrim(coalesce(p_description, '')), '');
  if v_description is not null and char_length(v_description) > 1000 then
    raise exception 'Category description must be 1000 characters or fewer'
      using errcode = '22023';
  end if;

  v_icon := nullif(btrim(coalesce(p_icon, '')), '');
  if v_icon is not null and char_length(v_icon) > 100 then
    raise exception 'Category icon must be 100 characters or fewer'
      using errcode = '22023';
  end if;

  if p_is_active is null then
    raise exception 'Category active status is required'
      using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.categories:write'));

  if exists (
    select 1
    from public.categories c
    where lower(btrim(c.name::text)) = lower(v_name)
      and c.id <> p_category_id
  ) then
    raise exception 'A category with this name already exists'
      using errcode = '23505';
  end if;

  if exists (
    select 1
    from public.categories c
    where lower(btrim(c.slug::text)) = v_slug
      and c.id <> p_category_id
  ) then
    raise exception 'A category with this slug already exists'
      using errcode = '23505';
  end if;

  update public.categories c
  set name = v_name,
      slug = v_slug,
      description = v_description,
      icon = v_icon,
      is_active = p_is_active
  where c.id = p_category_id;

  return p_category_id;
exception
  when unique_violation then
    raise exception 'A category with this name or slug already exists'
      using errcode = '23505';
  when check_violation or string_data_right_truncation then
    raise exception 'Category details are invalid or exceed allowed database limits'
      using errcode = '22023';
end;
$$;

create or replace function public.admin_set_category_active(
  p_category_id uuid,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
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

  if p_category_id is null then
    raise exception 'Category is required'
      using errcode = '22023';
  end if;

  if p_is_active is null then
    raise exception 'Category active status is required'
      using errcode = '22023';
  end if;

  update public.categories c
  set is_active = p_is_active
  where c.id = p_category_id;

  if not found then
    raise exception 'Category not found'
      using errcode = 'P0002';
  end if;

  return p_category_id;
end;
$$;

create or replace function public.admin_delete_category(
  p_category_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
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

  if p_category_id is null then
    raise exception 'Category is required'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
  ) then
    raise exception 'Category not found'
      using errcode = 'P0002';
  end if;

  if exists (
    select 1
    from public.skills s
    where s.category_id = p_category_id
  ) or exists (
    select 1
    from public.jobs j
    where j.category_id = p_category_id
  ) then
    raise exception 'Category is in use by existing skills or jobs. Deactivate it instead.'
      using errcode = '23503';
  end if;

  delete from public.categories c
  where c.id = p_category_id;

  return p_category_id;
end;
$$;

-- Execution privileges -------------------------------------------------------

revoke all on function public.admin_decide_professional_skill(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_decide_professional_skill(uuid, text, text)
  to authenticated;

revoke all on function public.admin_create_category(text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_create_category(text, text, text, text, boolean)
  to authenticated;

revoke all on function public.admin_update_category(uuid, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_update_category(uuid, text, text, text, text, boolean)
  to authenticated;

revoke all on function public.admin_set_category_active(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_set_category_active(uuid, boolean)
  to authenticated;

revoke all on function public.admin_delete_category(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_delete_category(uuid)
  to authenticated;

commit;

notify pgrst, 'reload schema';