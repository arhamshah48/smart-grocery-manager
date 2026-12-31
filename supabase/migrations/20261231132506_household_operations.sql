-- Household operations that must change several tables together, or check rules a
-- row-level policy can't express.
--
-- Each one has two parts. The function in `private` is SECURITY DEFINER, checks the caller
-- itself and does the work. The function in `public` is a thin SECURITY INVOKER wrapper the
-- Data API can call. Errors are raised as short codes that src/lib/errors.ts turns into messages.
--
-- Rules:
--   * Owners manage everyone. Administrators manage members and viewers only.
--   * A household always keeps at least one owner.
--   * Someone outside a household gets `not_found`, never a hint that it exists.

create function private.require_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = 'P0001';
  end if;
  return auth.uid();
end;
$$;

-- Locks the household, then reads the caller's role. Changes to one household's people run
-- one at a time, so two owners can't step down at the same moment and leave it with none.
create function private.lock_household_as(p_household_id uuid, p_minimum_role public.household_role)
returns public.household_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
  v_role public.household_role;
begin
  perform 1 from public.households as h where h.id = p_household_id for update;

  select m.role into v_role
  from public.household_members as m
  where m.household_id = p_household_id and m.user_id = v_user_id;

  if v_role is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_role < p_minimum_role then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return v_role;
end;
$$;

create function private.assert_not_last_owner(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.household_members as m
    where m.id = p_member_id
      and m.role = 'owner'
      and not exists (
        select 1 from public.household_members as other
        where other.household_id = m.household_id and other.role = 'owner' and other.id <> m.id
      )
  ) then
    raise exception 'last_owner' using errcode = 'P0001';
  end if;
end;
$$;

create function private.hash_invitation_token(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'));
$$;

-- Creating a household -------------------------------------------------------------------

create function private.create_household(
  p_name text,
  p_country_code text,
  p_currency_code text,
  p_locale text,
  p_timezone text,
  p_measurement_system text,
  p_week_starts_on smallint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
  v_household_id uuid;
begin
  perform private.consume_rate_limit('household.create', 10, interval '1 hour');

  insert into public.households (name, country_code, currency_code, locale, timezone, created_by)
  values (btrim(p_name), p_country_code, p_currency_code, p_locale, p_timezone, v_user_id)
  returning id into v_household_id;

  insert into public.household_preferences (household_id, measurement_system, week_starts_on)
  values (v_household_id, p_measurement_system, p_week_starts_on);

  insert into public.household_members (household_id, user_id, role)
  values (v_household_id, v_user_id, 'owner');

  perform private.log_activity(v_household_id, 'household.created', 'household', v_household_id);
  return v_household_id;
end;
$$;

-- Invitations ----------------------------------------------------------------------------

create function private.create_household_invitation(
  p_household_id uuid,
  p_email text,
  p_role public.household_role
)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role public.household_role := private.lock_household_as(p_household_id, 'administrator');
  v_email text := lower(btrim(p_email));
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires_at timestamptz := now() + interval '7 days';
  v_invitation_id uuid;
begin
  perform private.consume_rate_limit('invitation.create', 30, interval '1 hour');

  if p_role = 'owner' or (p_role = 'administrator' and v_caller_role <> 'owner') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.household_members as m
    join auth.users as u on u.id = m.user_id
    where m.household_id = p_household_id and lower(u.email) = v_email
  ) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  -- An administrator can't replace an invitation only an owner could have sent.
  if v_caller_role <> 'owner' and exists (
    select 1 from public.household_invitations as i
    where i.household_id = p_household_id and i.email = v_email
      and i.accepted_at is null and i.role = 'administrator'
  ) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- Inviting an address again replaces the old link.
  delete from public.household_invitations as i
  where i.household_id = p_household_id and i.email = v_email and i.accepted_at is null;

  insert into public.household_invitations as i (household_id, email, role, token_hash, invited_by, expires_at)
  values (p_household_id, v_email, p_role, private.hash_invitation_token(v_token), auth.uid(), v_expires_at)
  returning i.id into v_invitation_id;

  -- The address is left out: members and viewers can read the activity history.
  perform private.log_activity(
    p_household_id, 'invitation.created', 'invitation', v_invitation_id, jsonb_build_object('role', p_role)
  );
  return query select v_invitation_id, v_token, v_expires_at;
end;
$$;

create function private.revoke_household_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_invitation_role public.household_role;
  v_caller_role public.household_role;
begin
  perform private.require_user();
  select i.household_id into v_household_id
  from public.household_invitations as i where i.id = p_invitation_id;
  if v_household_id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_caller_role := private.lock_household_as(v_household_id, 'administrator');

  select i.role into v_invitation_role
  from public.household_invitations as i
  where i.id = p_invitation_id and i.accepted_at is null;
  if v_invitation_role is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_invitation_role = 'administrator' and v_caller_role <> 'owner' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  delete from public.household_invitations as i where i.id = p_invitation_id;
  perform private.log_activity(
    v_household_id, 'invitation.revoked', 'invitation', p_invitation_id, jsonb_build_object('role', v_invitation_role)
  );
end;
$$;

-- What the invited person sees before accepting. Holding the link is what grants access here.
create function private.preview_household_invitation(p_token text)
returns table (
  household_name text,
  inviter_name text,
  role public.household_role,
  status text,
  email_matches boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
begin
  perform private.consume_rate_limit('invitation.preview', 60, interval '10 minutes');

  return query
  select
    h.name,
    p.display_name,
    i.role,
    case
      when i.accepted_at is not null then 'accepted'
      when i.expires_at <= now() then 'expired'
      else 'pending'
    end,
    exists (
      select 1 from auth.users as u
      where u.id = v_user_id and lower(u.email) = i.email and u.email_confirmed_at is not null
    )
  from public.household_invitations as i
  join public.households as h on h.id = i.household_id
  left join public.profiles as p on p.id = i.invited_by
  where i.token_hash = private.hash_invitation_token(p_token);
end;
$$;

create function private.accept_household_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
  v_token_hash bytea := private.hash_invitation_token(p_token);
  v_invitation public.household_invitations;
  v_member_id uuid;
begin
  perform private.consume_rate_limit('invitation.accept', 30, interval '10 minutes');

  -- Lock the household before the invitation, in the same order as every other function.
  perform 1
  from public.households as h
  where h.id = (select i.household_id from public.household_invitations as i where i.token_hash = v_token_hash)
  for update;

  select * into v_invitation
  from public.household_invitations as i where i.token_hash = v_token_hash
  for update;

  if v_invitation.id is null then
    raise exception 'invitation_not_found' using errcode = 'P0001';
  end if;
  if v_invitation.accepted_at is not null then
    -- Opening the link again after joining should just work for the person who used it.
    if v_invitation.accepted_by = v_user_id and exists (
      select 1 from public.household_members as m
      where m.household_id = v_invitation.household_id and m.user_id = v_user_id
    ) then
      return v_invitation.household_id;
    end if;
    raise exception 'invitation_not_found' using errcode = 'P0001';
  end if;
  if v_invitation.expires_at <= now() then
    raise exception 'invitation_expired' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from auth.users as u
    where u.id = v_user_id and lower(u.email) = v_invitation.email and u.email_confirmed_at is not null
  ) then
    raise exception 'invitation_email_mismatch' using errcode = 'P0001';
  end if;

  update public.household_invitations as i
  set accepted_at = now(), accepted_by = v_user_id
  where i.id = v_invitation.id;

  -- Someone who already belongs keeps the role they have.
  insert into public.household_members (household_id, user_id, role)
  values (v_invitation.household_id, v_user_id, v_invitation.role)
  on conflict on constraint household_members_household_user_key do nothing
  returning id into v_member_id;

  if v_member_id is not null then
    perform private.log_activity(
      v_invitation.household_id, 'member.joined', 'member', v_member_id, jsonb_build_object('role', v_invitation.role)
    );
  end if;
  return v_invitation.household_id;
end;
$$;

-- Members --------------------------------------------------------------------------------

create function private.change_household_member_role(p_member_id uuid, p_role public.household_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_target public.household_members;
  v_caller_role public.household_role;
begin
  perform private.require_user();
  select m.household_id into v_household_id from public.household_members as m where m.id = p_member_id;
  if v_household_id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_caller_role := private.lock_household_as(v_household_id, 'administrator');

  select * into v_target from public.household_members as m where m.id = p_member_id;
  if v_target.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_caller_role <> 'owner' and (v_target.role >= 'administrator' or p_role >= 'administrator') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_target.role = p_role then
    return;
  end if;
  if v_target.role = 'owner' then
    perform private.assert_not_last_owner(p_member_id);
  end if;

  update public.household_members as m set role = p_role where m.id = p_member_id;

  -- Links they sent stop working once they could no longer send them.
  delete from public.household_invitations as i
  where i.household_id = v_household_id
    and i.invited_by = v_target.user_id
    and i.accepted_at is null
    and (p_role < 'administrator' or (p_role < 'owner' and i.role = 'administrator'));

  perform private.log_activity(
    v_household_id, 'member.role_changed', 'member', p_member_id,
    jsonb_build_object(
      'member_name', (select p.display_name from public.profiles as p where p.id = v_target.user_id),
      'from', v_target.role,
      'to', p_role
    )
  );
end;
$$;

-- Removes someone else, or the caller when the membership is their own.
create function private.remove_household_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
  v_household_id uuid;
  v_target public.household_members;
  v_caller_role public.household_role;
  v_is_self boolean;
begin
  select m.household_id into v_household_id from public.household_members as m where m.id = p_member_id;
  if v_household_id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_caller_role := private.lock_household_as(v_household_id, 'viewer');

  select * into v_target from public.household_members as m where m.id = p_member_id;
  if v_target.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_is_self := v_target.user_id = v_user_id;

  if not v_is_self and (
    v_caller_role < 'administrator'
    or (v_caller_role <> 'owner' and v_target.role >= 'administrator')
  ) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  perform private.assert_not_last_owner(p_member_id);

  -- Logged first, while the caller's name can still be read.
  perform private.log_activity(
    v_household_id,
    case when v_is_self then 'member.left' else 'member.removed' end,
    'member',
    p_member_id,
    jsonb_build_object('member_name', (select p.display_name from public.profiles as p where p.id = v_target.user_id))
  );

  delete from public.household_invitations as i
  where i.household_id = v_household_id and i.invited_by = v_target.user_id and i.accepted_at is null;
  delete from public.household_members as m where m.id = p_member_id;
end;
$$;

-- Public wrappers ------------------------------------------------------------------------

create function public.create_household(
  p_name text,
  p_country_code text,
  p_currency_code text,
  p_locale text,
  p_timezone text,
  p_measurement_system text,
  p_week_starts_on smallint
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.create_household(
    p_name, p_country_code, p_currency_code, p_locale, p_timezone, p_measurement_system, p_week_starts_on
  );
$$;

-- Settings live in two tables. Row-level security still applies here, because this runs as
-- the caller: the function only makes the two updates succeed or fail together.
create function public.update_household_settings(
  p_household_id uuid,
  p_name text,
  p_country_code text,
  p_currency_code text,
  p_locale text,
  p_timezone text,
  p_measurement_system text,
  p_week_starts_on smallint
)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  update public.households as h
  set name = btrim(p_name),
      country_code = p_country_code,
      currency_code = p_currency_code,
      locale = p_locale,
      timezone = p_timezone
  where h.id = p_household_id;
  if not found then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  update public.household_preferences as p
  set measurement_system = p_measurement_system,
      week_starts_on = p_week_starts_on
  where p.household_id = p_household_id;
end;
$$;

create function public.create_household_invitation(p_household_id uuid, p_email text, p_role public.household_role)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language sql security invoker set search_path = ''
as $$ select * from private.create_household_invitation(p_household_id, p_email, p_role); $$;

create function public.revoke_household_invitation(p_invitation_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.revoke_household_invitation(p_invitation_id); $$;

create function public.preview_household_invitation(p_token text)
returns table (household_name text, inviter_name text, role public.household_role, status text, email_matches boolean)
language sql security invoker set search_path = ''
as $$ select * from private.preview_household_invitation(p_token); $$;

create function public.accept_household_invitation(p_token text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.accept_household_invitation(p_token); $$;

create function public.change_household_member_role(p_member_id uuid, p_role public.household_role)
returns void language sql security invoker set search_path = ''
as $$ select private.change_household_member_role(p_member_id, p_role); $$;

create function public.remove_household_member(p_member_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_household_member(p_member_id); $$;

grant execute on function
  private.create_household(text, text, text, text, text, text, smallint),
  private.create_household_invitation(uuid, text, public.household_role),
  private.revoke_household_invitation(uuid),
  private.preview_household_invitation(text),
  private.accept_household_invitation(text),
  private.change_household_member_role(uuid, public.household_role),
  private.remove_household_member(uuid),
  public.create_household(text, text, text, text, text, text, smallint),
  public.update_household_settings(uuid, text, text, text, text, text, text, smallint),
  public.create_household_invitation(uuid, text, public.household_role),
  public.revoke_household_invitation(uuid),
  public.preview_household_invitation(text),
  public.accept_household_invitation(text),
  public.change_household_member_role(uuid, public.household_role),
  public.remove_household_member(uuid)
to authenticated;
