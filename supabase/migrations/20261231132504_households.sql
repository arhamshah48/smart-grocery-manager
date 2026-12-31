-- Households, membership, invitations and activity history.

-- Declared from least to most access, so roles compare with < and >=.
create type public.household_role as enum ('viewer', 'member', 'administrator', 'owner');

-- Regional settings have no defaults here: the app picks them from its region list,
-- so no country is built into the schema.
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint households_name_check
    check (name = btrim(name) and char_length(name) between 1 and 80),
  country_code text not null constraint households_country_code_check check (country_code ~ '^[A-Z]{2}$'),
  currency_code text not null constraint households_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  locale text not null constraint households_locale_check check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  timezone text not null constraint households_timezone_check check (private.is_valid_timezone(timezone)),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index households_created_by_idx on public.households (created_by);

-- How a household likes things shown. Later phases add their own columns.
create table public.household_preferences (
  household_id uuid primary key references public.households (id) on delete cascade,
  measurement_system text not null
    constraint household_preferences_measurement_system_check check (measurement_system in ('metric', 'imperial')),
  -- 0 is Sunday, 6 is Saturday.
  week_starts_on smallint not null
    constraint household_preferences_week_starts_on_check check (week_starts_on between 0 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.household_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint household_members_household_user_key unique (household_id, user_id)
);
create index household_members_user_id_idx on public.household_members (user_id, household_id);

-- The link's secret is stored only as a hash, so reading this table can't reveal a working link.
create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text not null
    constraint household_invitations_email_check
    check (email = lower(btrim(email)) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.household_role not null
    constraint household_invitations_role_check check (role <> 'owner'),
  token_hash bytea not null constraint household_invitations_token_hash_key unique,
  invited_by uuid references public.profiles (id) on delete set null,
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index household_invitations_pending_email_key
  on public.household_invitations (household_id, email) where accepted_at is null;
create index household_invitations_invited_by_idx on public.household_invitations (invited_by);
create index household_invitations_accepted_by_idx on public.household_invitations (accepted_by);

-- Append-only. The actor's name is copied so history still reads well after someone leaves.
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null,
  action text not null constraint activity_logs_action_check check (action ~ '^[a-z_]+\.[a-z_]+$'),
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb
    constraint activity_logs_details_check check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create index activity_logs_household_created_idx on public.activity_logs (household_id, created_at desc, id desc);
create index activity_logs_actor_id_idx on public.activity_logs (actor_id);

create trigger households_set_updated_at
  before update on public.households
  for each row execute function private.set_updated_at();
create trigger household_preferences_set_updated_at
  before update on public.household_preferences
  for each row execute function private.set_updated_at();
create trigger household_members_set_updated_at
  before update on public.household_members
  for each row execute function private.set_updated_at();
create trigger household_invitations_set_updated_at
  before update on public.household_invitations
  for each row execute function private.set_updated_at();

-- Every household policy goes through this function. It is SECURITY DEFINER because a policy
-- on household_members that reads household_members would recurse. It takes no user
-- argument, so it can only ever answer for the caller.
create function private.my_household_ids(p_minimum_role public.household_role default 'viewer')
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id
  from public.household_members as m
  where m.user_id = (select auth.uid())
    and m.role >= p_minimum_role;
$$;
grant execute on function private.my_household_ids(public.household_role) to authenticated;

create function private.my_housemate_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct m.user_id
  from public.household_members as m
  where m.household_id in (select private.my_household_ids());
$$;
grant execute on function private.my_housemate_ids() to authenticated;

alter table public.households enable row level security;
alter table public.household_preferences enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invitations enable row level security;
alter table public.activity_logs enable row level security;

revoke all on table
  public.households,
  public.household_preferences,
  public.household_members,
  public.household_invitations,
  public.activity_logs
from anon, authenticated;

-- There is no insert grant on any of these tables, and members and invitations have no
-- write grant at all. The functions in the next migration make those changes.
grant select, delete on table public.households to authenticated;
grant update (name, country_code, currency_code, locale, timezone) on table public.households to authenticated;
grant select on table public.household_preferences to authenticated;
grant update (measurement_system, week_starts_on) on table public.household_preferences to authenticated;
grant select on table public.household_members to authenticated;
grant select on table public.activity_logs to authenticated;
-- Every column except token_hash.
grant select (id, household_id, email, role, invited_by, accepted_by, accepted_at, expires_at, created_at, updated_at)
  on table public.household_invitations to authenticated;

create policy "Users see themselves and people they share a household with"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or id in (select private.my_housemate_ids()));

create policy "Members see their households"
  on public.households for select
  to authenticated
  using (id in (select private.my_household_ids('viewer')));

create policy "Administrators update their household"
  on public.households for update
  to authenticated
  using (id in (select private.my_household_ids('administrator')))
  with check (id in (select private.my_household_ids('administrator')));

create policy "Owners delete their household"
  on public.households for delete
  to authenticated
  using (id in (select private.my_household_ids('owner')));

create policy "Members see their household's preferences"
  on public.household_preferences for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

create policy "Administrators update their household's preferences"
  on public.household_preferences for update
  to authenticated
  using (household_id in (select private.my_household_ids('administrator')))
  with check (household_id in (select private.my_household_ids('administrator')));

create policy "Members see who belongs to their households"
  on public.household_members for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

create policy "Administrators see their household's invitations"
  on public.household_invitations for select
  to authenticated
  using (household_id in (select private.my_household_ids('administrator')));

create policy "Members see their household's activity"
  on public.activity_logs for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

create function private.log_activity(
  p_household_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_name text;
begin
  select p.display_name into v_actor_name from public.profiles as p where p.id = auth.uid();

  insert into public.activity_logs (household_id, actor_id, actor_name, action, entity_type, entity_id, details)
  values (p_household_id, auth.uid(), coalesce(v_actor_name, 'System'), p_action, p_entity_type, p_entity_id, p_details);
end;
$$;

-- Settings are edited straight through the API, so a trigger records them whatever the route.
create function private.log_household_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fields jsonb;
begin
  select coalesce(jsonb_agg(n.key order by n.key), '[]'::jsonb)
  into v_fields
  from jsonb_each(to_jsonb(new)) as n
  -- created_by is only ever cleared by the database, when that account is deleted.
  where n.key not in ('updated_at', 'created_by')
    and n.value is distinct from to_jsonb(old) -> n.key;

  if v_fields <> '[]'::jsonb then
    perform private.log_activity(
      case tg_table_name when 'households' then (to_jsonb(new) ->> 'id')::uuid else (to_jsonb(new) ->> 'household_id')::uuid end,
      'household.updated',
      'household',
      case tg_table_name when 'households' then (to_jsonb(new) ->> 'id')::uuid else (to_jsonb(new) ->> 'household_id')::uuid end,
      jsonb_build_object('fields', v_fields)
    );
  end if;
  return null;
end;
$$;

create trigger households_log_change
  after update on public.households
  for each row execute function private.log_household_change();
create trigger household_preferences_log_change
  after update on public.household_preferences
  for each row execute function private.log_household_change();
