-- Bills that members of a household share equally. They only say what each person's share is:
-- nothing here is a debt, and nothing counts as spending. That stays with purchases.

create table public.bill_splits (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  request_id uuid not null,
  store_name text constraint bill_splits_store_name_check check (char_length(btrim(store_name)) between 1 and 80),
  billed_on date not null constraint bill_splits_billed_on_check check (billed_on between '2000-01-01' and '2199-12-31'),
  total numeric(12, 2) not null constraint bill_splits_total_check check (total > 0),
  currency_code text not null constraint bill_splits_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint bill_splits_request_key unique (household_id, request_id),
  constraint bill_splits_household_key unique (household_id, id)
);
create index bill_splits_recent_idx on public.bill_splits (household_id, billed_on desc, created_at desc);
create index bill_splits_created_by_idx on public.bill_splits (created_by);

-- The order matters: when a total can't be divided exactly, the first ones pay a cent more.
-- Someone who deletes their account leaves an empty place, so the other shares stay the same.
create table public.bill_split_people (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  split_id uuid not null,
  position integer not null constraint bill_split_people_position_check check (position >= 1),
  user_id uuid references public.profiles (id) on delete set null,
  constraint bill_split_people_split_fkey
    foreign key (household_id, split_id) references public.bill_splits (household_id, id) on delete cascade,
  constraint bill_split_people_position_key unique (split_id, position),
  constraint bill_split_people_user_key unique (split_id, user_id)
);
create index bill_split_people_split_idx on public.bill_split_people (household_id, split_id);
create index bill_split_people_user_idx on public.bill_split_people (user_id);

-- Everyone who may see money, and whoever shares the bill, because it is their money too.
create function private.my_bill_split_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.bill_splits as s
  where s.household_id in (select private.my_money_household_ids())
  union
  select p.split_id from public.bill_split_people as p
  where p.user_id = (select auth.uid())
    and p.household_id in (select private.my_household_ids('viewer'));
$$;

alter table public.bill_splits enable row level security;
alter table public.bill_split_people enable row level security;
revoke all on table public.bill_splits, public.bill_split_people from anon, authenticated;
grant select on table public.bill_splits, public.bill_split_people to authenticated;
create policy "People who may see money or share the bill see it"
  on public.bill_splits for select
  to authenticated
  using (id in (select private.my_bill_split_ids()));
create policy "People who see a bill see who shares it"
  on public.bill_split_people for select
  to authenticated
  using (split_id in (select private.my_bill_split_ids()));

create function private.create_bill_split(
  p_household_id uuid,
  p_request_id uuid,
  p_store_name text,
  p_billed_on date,
  p_total numeric,
  p_people uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_split_id uuid;
begin
  perform private.require_money_role(p_household_id, 'member');
  -- A retry after a lost answer.
  select s.id into v_split_id from public.bill_splits as s
  where s.household_id = p_household_id and s.request_id = p_request_id;
  if v_split_id is not null then
    return v_split_id;
  end if;

  if coalesce(cardinality(p_people), 0) < 2
    or cardinality(p_people) <> (select count(distinct t.id) from unnest(p_people) as t (id))
    or cardinality(p_people) <> (
      select count(*) from public.household_members as m
      where m.household_id = p_household_id and m.user_id = any (p_people)
    )
  then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('bill.split', 100, interval '1 hour');

  insert into public.bill_splits (household_id, request_id, store_name, billed_on, total, currency_code, created_by)
  select p_household_id, p_request_id, nullif(btrim(p_store_name), ''), p_billed_on, p_total, h.currency_code, auth.uid()
  from public.households as h where h.id = p_household_id
  on conflict (household_id, request_id) do nothing
  returning id into v_split_id;
  if v_split_id is null then
    return (
      select s.id from public.bill_splits as s
      where s.household_id = p_household_id and s.request_id = p_request_id
    );
  end if;
  insert into public.bill_split_people (household_id, split_id, position, user_id)
  select p_household_id, v_split_id, t.position, t.id from unnest(p_people) with ordinality as t (id, position);
  return v_split_id;
end;
$$;

-- Whoever made it, or an administrator.
create function private.delete_bill_split(p_split_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_split public.bill_splits;
begin
  select * into v_split from public.bill_splits as s
  where s.id = p_split_id and s.id in (select private.my_bill_split_ids());
  if v_split.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform private.require_role(
    v_split.household_id,
    case when v_split.created_by = auth.uid() then 'member' else 'administrator' end::public.household_role
  );
  delete from public.bill_splits as s where s.id = p_split_id;
end;
$$;

-- Reading a photo takes work, whether or not anything is saved afterwards.
create function private.count_bill_reading(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_money_role(p_household_id, 'member');
  perform private.consume_rate_limit('receipt.read', 60, interval '1 hour');
end;
$$;

create function public.create_bill_split(
  p_household_id uuid,
  p_request_id uuid,
  p_billed_on date,
  p_total numeric,
  p_people uuid[],
  p_store_name text default null
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.create_bill_split(p_household_id, p_request_id, p_store_name, p_billed_on, p_total, p_people); $$;
create function public.delete_bill_split(p_split_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_bill_split(p_split_id); $$;
create function public.count_bill_reading(p_household_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.count_bill_reading(p_household_id); $$;

revoke execute on function
  private.my_bill_split_ids(),
  private.create_bill_split(uuid, uuid, text, date, numeric, uuid[]),
  private.delete_bill_split(uuid),
  private.count_bill_reading(uuid),
  public.create_bill_split(uuid, uuid, date, numeric, uuid[], text),
  public.delete_bill_split(uuid),
  public.count_bill_reading(uuid)
from public, anon;
grant execute on function
  private.my_bill_split_ids(),
  private.create_bill_split(uuid, uuid, text, date, numeric, uuid[]),
  private.delete_bill_split(uuid),
  private.count_bill_reading(uuid),
  public.create_bill_split(uuid, uuid, date, numeric, uuid[], text),
  public.delete_bill_split(uuid),
  public.count_bill_reading(uuid)
to authenticated;

create trigger bill_splits_announce_insert after insert on public.bill_splits referencing new table as changed
  for each statement execute function private.announce_change('money');
create trigger bill_splits_announce_delete after delete on public.bill_splits referencing old table as changed
  for each statement execute function private.announce_change('money');
