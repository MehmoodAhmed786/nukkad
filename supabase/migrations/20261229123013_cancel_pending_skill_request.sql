-- Allow a worker to cancel (delete) their own pending skill verification request.
-- The function runs as the owner because authenticated users have no DELETE
-- privilege or policy on public.professional_skills.

create or replace function public.cancel_pending_skill_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_request public.professional_skills%rowtype;
begin
  v_user_id := auth.uid();

  if v_user_id is null or p_request_id is null then
    return false;
  end if;

  select ps.*
  into v_request
  from public.professional_skills ps
  where ps.id = p_request_id
  for update;

  if not found then
    return false;
  end if;

  if v_request.professional_id is distinct from v_user_id then
    return false;
  end if;

  if v_request.status::text is distinct from 'PENDING' then
    return false;
  end if;

  delete from public.professional_skills ps
  where ps.id = v_request.id
    and ps.professional_id = v_user_id
    and ps.status::text = 'PENDING';

  return found;
end;
$$;

alter function public.cancel_pending_skill_request(uuid) owner to postgres;

revoke all on function public.cancel_pending_skill_request(uuid) from public;
revoke all on function public.cancel_pending_skill_request(uuid) from anon;
grant execute on function public.cancel_pending_skill_request(uuid) to authenticated;
