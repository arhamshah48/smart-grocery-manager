-- Leaving for good: deleting an account, and a copy of what it can see.

-- Says no rather than raising an error, because an error would also undo the count of attempts.
create function private.check_my_password(p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('account.password', 10, interval '15 minutes');
  select u.encrypted_password into v_hash from auth.users as u where u.id = auth.uid();
  return coalesce(v_hash <> '' and extensions.crypt(p_password, v_hash) = v_hash, false);
end;
$$;

/*
  Deletes the account, and the households nobody else is in. False when the password is wrong.
  A household that others use has to have another owner first. What someone added to it stays,
  without their name.
*/
create function private.delete_my_account(p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_mine uuid[];
  v_alone uuid[];
  v_member_ids uuid[];
  v_gone constant text := 'Someone who left';
begin
  if not private.check_my_password(p_password) then
    return false;
  end if;

  -- Held to the end, so nobody can join or leave these while this decides what to delete.
  select array_agg(m.household_id) into v_mine from public.household_members as m where m.user_id = v_user_id;
  perform 1 from public.households as h where h.id = any (v_mine) order by h.id for update;

  select array_agg(mine) into v_alone
  from unnest(v_mine) as mine
  where not exists (
    select 1 from public.household_members as other where other.household_id = mine and other.user_id <> v_user_id
  );
  if exists (
    select 1 from public.household_members as m
    where m.user_id = v_user_id and m.role = 'owner' and not m.household_id = any (coalesce(v_alone, '{}'))
      and not exists (
        select 1 from public.household_members as other
        where other.household_id = m.household_id and other.role = 'owner' and other.user_id <> v_user_id
      )
  ) then
    raise exception 'only_owner' using errcode = 'P0001';
  end if;

  -- Only the storage service can delete files, so the app does that first.
  if exists (
    select 1 from storage.objects as o
    where o.bucket_id = 'receipts' and split_part(o.name, '/', 1) = any (select a::text from unnest(v_alone) as a)
  ) then
    raise exception 'files_remain' using errcode = 'P0001';
  end if;

  select array_agg(l.entity_id) into v_member_ids
  from (
    select m.id as entity_id from public.household_members as m where m.user_id = v_user_id
    union
    select a.entity_id from public.activity_logs as a where a.actor_id = v_user_id and a.action = 'member.joined'
  ) as l;
  update public.activity_logs as a
  set details = jsonb_set(a.details, '{member_name}', to_jsonb(v_gone))
  where a.entity_type = 'member' and a.entity_id = any (v_member_ids) and a.details ? 'member_name';
  update public.activity_logs as a set actor_name = v_gone where a.actor_id = v_user_id;
  update public.inventory_movements as m set actor_name = v_gone where m.created_by = v_user_id;
  delete from public.household_invitations as i
  where i.accepted_by = v_user_id
    or lower(i.email) = (select lower(u.email) from auth.users as u where u.id = v_user_id);

  delete from public.households as h where h.id = any (v_alone);
  delete from auth.users as u where u.id = v_user_id;
  return true;
end;
$$;

-- A copy reads everything there is, so it can't be asked for without end.
create function private.start_my_export()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('account.export', 10, interval '1 hour');
end;
$$;

create function public.check_my_password(p_password text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.check_my_password(p_password); $$;

create function public.delete_my_account(p_password text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.delete_my_account(p_password); $$;

create function public.start_my_export()
returns void language sql security invoker set search_path = ''
as $$ select private.start_my_export(); $$;

revoke all on function
  private.check_my_password(text), private.delete_my_account(text), private.start_my_export(),
  public.check_my_password(text), public.delete_my_account(text), public.start_my_export()
from public, anon;
grant execute on function
  private.check_my_password(text), private.delete_my_account(text), private.start_my_export(),
  public.check_my_password(text), public.delete_my_account(text), public.start_my_export()
to authenticated;
