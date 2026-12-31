-- Shopping lists.
--
-- An item is open until it is dealt with. Ticking it (purchased_at) means it is in the basket.
-- It leaves the list (finished_at) when the shopping is put away, or when a receipt shows it was
-- bought. It is kept after that, so the list can suggest what this household usually buys.

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null
    constraint shopping_lists_name_check check (name = btrim(name) and char_length(name) between 1 and 40),
  -- Archived rather than deleted, because its finished items are still useful.
  archived_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_lists_household_id_key unique (household_id, id)
);
create unique index shopping_lists_name_key
  on public.shopping_lists (household_id, lower(name)) where archived_at is null;
create index shopping_lists_created_by_idx on public.shopping_lists (created_by);

create table public.shopping_items (
  -- Chosen by the app, so adding the same thing twice after a lost answer adds it once.
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  list_id uuid not null,
  -- Set when the name is one the household already has. Then its category is the product's.
  product_id uuid,
  category_id uuid,
  name text not null
    constraint shopping_items_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  -- Empty means nobody said how much.
  quantity numeric(12, 3) constraint shopping_items_quantity_check check (quantity > 0),
  unit public.measurement_unit,
  note text constraint shopping_items_note_check check (note = btrim(note) and char_length(note) between 1 and 200),
  purchased_at timestamptz,
  purchased_by uuid references public.profiles (id) on delete set null,
  finished_at timestamptz,
  -- Everything that left a list together: one trip to the shop.
  trip_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_items_list_fkey
    foreign key (household_id, list_id) references public.shopping_lists (household_id, id) on delete cascade,
  constraint shopping_items_product_fkey
    foreign key (household_id, product_id) references public.products (household_id, id),
  constraint shopping_items_category_fkey
    foreign key (household_id, category_id) references public.product_categories (household_id, id)
    on delete set null (category_id),
  constraint shopping_items_one_category_check check (product_id is null or category_id is null),
  constraint shopping_items_amount_check check ((quantity is null) = (unit is null)),
  constraint shopping_items_finished_check check (
    (finished_at is null) = (trip_id is null) and (finished_at is null or purchased_at is not null)
  )
);
-- The same thing is on a list once.
create unique index shopping_items_name_key
  on public.shopping_items (list_id, lower(name)) where finished_at is null;
create index shopping_items_list_idx on public.shopping_items (household_id, list_id);
create index shopping_items_product_idx on public.shopping_items (household_id, product_id);
create index shopping_items_category_idx on public.shopping_items (household_id, category_id);
create index shopping_items_name_idx on public.shopping_items (household_id, lower(name));
create index shopping_items_trip_idx on public.shopping_items (household_id, trip_id) where trip_id is not null;
create index shopping_items_purchased_by_idx on public.shopping_items (purchased_by);
create index shopping_items_created_by_idx on public.shopping_items (created_by);

create trigger shopping_lists_set_updated_at
  before update on public.shopping_lists
  for each row execute function private.set_updated_at();
create trigger shopping_items_set_updated_at
  before update on public.shopping_items
  for each row execute function private.set_updated_at();

-- Every household starts with one list, so the first thing to do is write something on it.
create function private.add_first_shopping_list()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.shopping_lists (household_id, name) values (new.id, 'Groceries');
  return null;
end;
$$;
create trigger households_add_first_shopping_list
  after insert on public.households
  for each row execute function private.add_first_shopping_list();
insert into public.shopping_lists (household_id, name)
select h.id, 'Groceries' from public.households as h;

-- Access ---------------------------------------------------------------------------------

alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;
revoke all on table public.shopping_lists, public.shopping_items from anon, authenticated;
-- Only the functions below can write.
grant select on table public.shopping_lists, public.shopping_items to authenticated;

create policy "Members see their household's shopping lists"
  on public.shopping_lists for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));
create policy "Members see what is on their household's shopping lists"
  on public.shopping_items for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

-- Reading ----------------------------------------------------------------------------------

-- What is on the lists now, each with the category it belongs to.
create view public.open_shopping_items
with (security_invoker = true)
as
select
  i.id,
  i.household_id,
  i.list_id,
  i.product_id,
  -- A product that was renamed since is still the same product.
  coalesce(p.name, i.name) as name,
  i.quantity,
  i.unit,
  i.note,
  c.id as category_id,
  c.name as category_name,
  c.sort_order as category_order,
  i.purchased_at,
  b.display_name as purchased_by_name,
  i.created_at
from public.shopping_items as i
left join public.products as p on p.household_id = i.household_id and p.id = i.product_id
join public.product_categories as c
  on c.household_id = i.household_id
  and case
    when coalesce(p.category_id, i.category_id) is null then c.key = 'other'
    else c.id = coalesce(p.category_id, i.category_id)
  end
left join public.profiles as b on b.id = i.purchased_by
where i.finished_at is null;

create view public.open_shopping_lists
with (security_invoker = true)
as
select
  l.id,
  l.household_id,
  l.name,
  l.created_at,
  s.to_buy_count,
  s.in_basket_count
from public.shopping_lists as l
cross join lateral (
  select
    count(*) filter (where i.purchased_at is null)::integer as to_buy_count,
    count(*) filter (where i.purchased_at is not null)::integer as in_basket_count
  from public.shopping_items as i
  where i.household_id = l.household_id and i.list_id = l.id and i.finished_at is null
) as s
where l.archived_at is null;

-- What was bought from any list before and isn't on one now: the name and amount of the last time.
create view public.bought_before
with (security_invoker = true)
as
with items as (
  select i.household_id, coalesce(p.name, i.name) as name, i.quantity, i.unit, i.trip_id, i.finished_at
  from public.shopping_items as i
  left join public.products as p on p.household_id = i.household_id and p.id = i.product_id
)
select distinct on (i.household_id, lower(i.name))
  i.household_id,
  i.name,
  i.quantity,
  i.unit,
  i.trip_id,
  i.finished_at as last_bought_at,
  count(*) over (partition by i.household_id, lower(i.name))::integer as times_bought
from items as i
where i.finished_at is not null
  and not exists (
    select 1 from items as o
    where o.household_id = i.household_id and lower(o.name) = lower(i.name) and o.finished_at is null
  )
order by i.household_id, lower(i.name), i.finished_at desc;

revoke all on table public.open_shopping_items, public.open_shopping_lists, public.bought_before
from anon, authenticated;
grant select on table public.open_shopping_items, public.open_shopping_lists, public.bought_before
to authenticated;

-- Changing ---------------------------------------------------------------------------------

-- Checks the caller and keeps the list from being removed until the end.
create function private.use_shopping_list(p_list_id uuid)
returns public.shopping_lists
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists;
begin
  perform private.require_role(
    (select l.household_id from public.shopping_lists as l where l.id = p_list_id), 'member'
  );
  select * into v_list from public.shopping_lists as l where l.id = p_list_id and l.archived_at is null for share;
  if v_list.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_list;
end;
$$;

-- One entry an hour for each person and list. Otherwise writing a list would fill the history.
create function private.log_shopping_update(p_list public.shopping_lists)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.activity_logs as a
    where a.household_id = p_list.household_id
      and a.created_at > now() - interval '1 hour'
      and a.action = 'shopping.updated'
      and a.entity_id = p_list.id
      and a.actor_id = auth.uid()
  ) then
    return;
  end if;
  perform private.log_activity(
    p_list.household_id, 'shopping.updated', 'shopping_list', p_list.id, jsonb_build_object('list_name', p_list.name)
  );
end;
$$;

create function private.create_shopping_list(p_household_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists;
begin
  perform private.require_role(p_household_id, 'member');
  perform private.consume_rate_limit('shopping.list', 60, interval '1 hour');
  if (
    select count(*) from public.shopping_lists as l
    where l.household_id = p_household_id and l.archived_at is null
  ) >= 20 then
    raise exception 'too_many_lists' using errcode = 'P0001';
  end if;
  insert into public.shopping_lists (household_id, name, created_by)
  values (p_household_id, btrim(p_name), auth.uid())
  returning * into v_list;
  perform private.log_activity(
    p_household_id, 'shopping.list_added', 'shopping_list', v_list.id, jsonb_build_object('name', v_list.name)
  );
  return v_list.id;
end;
$$;

create function private.rename_shopping_list(p_list_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists := private.use_shopping_list(p_list_id);
begin
  if v_list.name = btrim(p_name) then
    return;
  end if;
  update public.shopping_lists as l set name = btrim(p_name) where l.id = p_list_id;
  perform private.log_activity(
    v_list.household_id, 'shopping.list_renamed', 'shopping_list', p_list_id,
    jsonb_build_object('from', v_list.name, 'to', btrim(p_name))
  );
end;
$$;

-- What was still on it goes. What was bought from it stays in the history.
create function private.remove_shopping_list(p_list_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists := private.use_shopping_list(p_list_id);
begin
  update public.shopping_lists as l set archived_at = now() where l.id = p_list_id;
  delete from public.shopping_items as i
  where i.household_id = v_list.household_id and i.list_id = p_list_id and i.finished_at is null;
  perform private.log_activity(
    v_list.household_id, 'shopping.list_removed', 'shopping_list', p_list_id, jsonb_build_object('name', v_list.name)
  );
end;
$$;

-- A known product keeps its own category. Anything else goes where it went last time.
create function private.describe_shopping_item(
  p_household_id uuid,
  p_name text,
  p_category_id uuid,
  out item_name text,
  out item_product_id uuid,
  out item_category_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
begin
  select p.id, p.name into item_product_id, item_name
  from public.products as p
  where p.household_id = p_household_id and lower(p.name) = lower(v_name);
  if item_product_id is null then
    item_name := v_name;
    item_category_id := coalesce(
      p_category_id,
      (
        select i.category_id from public.shopping_items as i
        where i.household_id = p_household_id and lower(i.name) = lower(v_name) and i.category_id is not null
        order by i.created_at desc
        limit 1
      )
    );
  end if;
end;
$$;

-- Returns how many of the items are on the list because of this call or an earlier attempt at
-- it. The others were there already.
create function private.add_shopping_items(p_list_id uuid, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists := private.use_shopping_list(p_list_id);
  v_item record;
  v_added integer;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('shopping.change', 1000, interval '1 hour');

  for v_item in
    select i.id, i.quantity, i.unit, nullif(btrim(i.note), '') as note, d.*
    from jsonb_to_recordset(p_items) as i (
      id uuid, name text, category_id uuid, quantity numeric, unit public.measurement_unit, note text
    )
    cross join lateral private.describe_shopping_item(v_list.household_id, i.name, i.category_id) as d
  loop
    insert into public.shopping_items (
      id, household_id, list_id, product_id, category_id, name, quantity, unit, note, created_by
    )
    values (
      v_item.id, v_list.household_id, p_list_id, v_item.item_product_id, v_item.item_category_id,
      v_item.item_name, v_item.quantity, v_item.unit, v_item.note, auth.uid()
    )
    on conflict do nothing;
  end loop;

  if (
    select count(*) from public.shopping_items as i
    where i.household_id = v_list.household_id and i.list_id = p_list_id and i.finished_at is null
  ) > 300 then
    raise exception 'list_full' using errcode = 'P0001';
  end if;
  select count(*) into v_added
  from public.shopping_items as i
  where i.household_id = v_list.household_id
    and i.list_id = p_list_id
    and i.id in (select (t.item ->> 'id')::uuid from jsonb_array_elements(p_items) as t (item));
  if v_added > 0 then
    perform private.log_shopping_update(v_list);
  end if;
  return v_added;
end;
$$;

-- The item, locked, if it is still on a list the caller may change.
create function private.lock_shopping_item(p_item_id uuid)
returns public.shopping_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.shopping_items;
begin
  perform private.require_role(
    (select i.household_id from public.shopping_items as i where i.id = p_item_id), 'member'
  );
  select * into v_item from public.shopping_items as i where i.id = p_item_id and i.finished_at is null for update;
  if v_item.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('shopping.change', 1000, interval '1 hour');
  return v_item;
end;
$$;

create function private.update_shopping_item(
  p_item_id uuid,
  p_name text,
  p_quantity numeric,
  p_unit public.measurement_unit,
  p_note text,
  p_category_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.shopping_items := private.lock_shopping_item(p_item_id);
begin
  update public.shopping_items as i
  set name = d.item_name,
      product_id = d.item_product_id,
      category_id = d.item_category_id,
      quantity = p_quantity,
      unit = p_unit,
      note = nullif(btrim(p_note), '')
  from private.describe_shopping_item(v_item.household_id, p_name, p_category_id) as d
  where i.id = p_item_id;
  perform private.log_shopping_update(l) from public.shopping_lists as l where l.id = v_item.list_id;
end;
$$;

create function private.set_shopping_item_bought(p_item_id uuid, p_is_bought boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.shopping_items := private.lock_shopping_item(p_item_id);
begin
  -- Two people tapping the same thing both mean the same.
  if (v_item.purchased_at is not null) = p_is_bought then
    return;
  end if;
  update public.shopping_items as i
  set purchased_at = case when p_is_bought then now() end,
      purchased_by = case when p_is_bought then auth.uid() end
  where i.id = p_item_id;
end;
$$;

create function private.remove_shopping_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.shopping_items := private.lock_shopping_item(p_item_id);
begin
  delete from public.shopping_items as i where i.id = p_item_id;
  perform private.log_shopping_update(l) from public.shopping_lists as l where l.id = v_item.list_id;
end;
$$;

-- What the API calls --------------------------------------------------------------------------

create function public.create_shopping_list(p_household_id uuid, p_name text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.create_shopping_list(p_household_id, p_name); $$;

create function public.rename_shopping_list(p_list_id uuid, p_name text)
returns void language sql security invoker set search_path = ''
as $$ select private.rename_shopping_list(p_list_id, p_name); $$;

create function public.remove_shopping_list(p_list_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_shopping_list(p_list_id); $$;

create function public.add_shopping_items(p_list_id uuid, p_items jsonb)
returns integer language sql security invoker set search_path = ''
as $$ select private.add_shopping_items(p_list_id, p_items); $$;

create function public.update_shopping_item(
  p_item_id uuid,
  p_name text,
  p_quantity numeric default null,
  p_unit public.measurement_unit default null,
  p_note text default null,
  p_category_id uuid default null
)
returns void language sql security invoker set search_path = ''
as $$ select private.update_shopping_item(p_item_id, p_name, p_quantity, p_unit, p_note, p_category_id); $$;

create function public.set_shopping_item_bought(p_item_id uuid, p_is_bought boolean)
returns void language sql security invoker set search_path = ''
as $$ select private.set_shopping_item_bought(p_item_id, p_is_bought); $$;

create function public.remove_shopping_item(p_item_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_shopping_item(p_item_id); $$;

grant execute on function
  private.create_shopping_list(uuid, text),
  private.rename_shopping_list(uuid, text),
  private.remove_shopping_list(uuid),
  private.add_shopping_items(uuid, jsonb),
  private.update_shopping_item(uuid, text, numeric, public.measurement_unit, text, uuid),
  private.set_shopping_item_bought(uuid, boolean),
  private.remove_shopping_item(uuid),
  public.create_shopping_list(uuid, text),
  public.rename_shopping_list(uuid, text),
  public.remove_shopping_list(uuid),
  public.add_shopping_items(uuid, jsonb),
  public.update_shopping_item(uuid, text, numeric, public.measurement_unit, text, uuid),
  public.set_shopping_item_bought(uuid, boolean),
  public.remove_shopping_item(uuid)
to authenticated;
