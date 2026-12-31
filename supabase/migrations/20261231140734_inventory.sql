-- Inventory: categories, places, products, batches and the history of every change.
--
-- A product is a kind of thing ("Milk"). A batch is one purchase of it, with its own date
-- and amount. Movements explain how each batch got to the amount it has now.

create type public.measurement_unit as enum ('g', 'kg', 'oz', 'lb', 'ml', 'l', 'fl_oz', 'item');
-- Expiry and best-before mean different things, so which one it is gets stored with the date.
create type public.batch_date_type as enum ('expiry', 'best_before', 'none');
create type public.inventory_movement_kind as enum ('added', 'consumed', 'discarded', 'adjusted', 'transferred');
-- How close a batch is to its date, soonest first. Only `expired` means an expiry date has passed.
create type public.freshness as enum ('expired', 'past_best_before', 'today', 'urgent', 'soon', 'fresh', 'undated');

-- Amounts only convert within a group. Weight never becomes volume, because that depends on the food.
create function private.unit_dimension(p_unit public.measurement_unit)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_unit in ('g', 'kg', 'oz', 'lb') then 'mass'
    when p_unit in ('ml', 'l', 'fl_oz') then 'volume'
    else 'count'
  end;
$$;

-- Grams or millilitres in one of this unit. The fluid ounce is the US one.
create function private.unit_factor(p_unit public.measurement_unit)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case p_unit
    when 'kg' then 1000
    when 'oz' then 28.349523125
    when 'lb' then 453.59237
    when 'l' then 1000
    when 'fl_oz' then 29.5735295625
    else 1
  end;
$$;

-- Lower case without accents, so "creme" finds "Crème fraîche".
create function private.search_key(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(normalize(p_text, NFD), '[\u0300-\u036f]', '', 'g'));
$$;

-- The views below run as the person reading them, so they need these.
grant execute on function
  private.unit_dimension(public.measurement_unit),
  private.unit_factor(public.measurement_unit),
  private.search_key(text)
to authenticated;

-- Tables ---------------------------------------------------------------------------------

-- `key` identifies the ones every household starts with, whatever they get renamed to.
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  key text,
  name text not null
    constraint product_categories_name_check check (name = btrim(name) and char_length(name) between 1 and 40),
  sort_order smallint not null default 500,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_categories_household_id_key unique (household_id, id),
  constraint product_categories_household_key_key unique (household_id, key)
);
create unique index product_categories_name_key on public.product_categories (household_id, lower(name));

-- Archived rather than deleted, so the history can still say where something was.
create table public.storage_locations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  key text,
  name text not null
    constraint storage_locations_name_check check (name = btrim(name) and char_length(name) between 1 and 40),
  sort_order smallint not null default 500,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint storage_locations_household_id_key unique (household_id, id),
  constraint storage_locations_household_key_key unique (household_id, key)
);
create unique index storage_locations_name_key
  on public.storage_locations (household_id, lower(name)) where archived_at is null;

-- References carry the household too, so nothing can ever point into another household.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  category_id uuid not null,
  name text not null
    constraint products_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  default_unit public.measurement_unit not null,
  -- In the default unit. Empty means nobody asked to be told.
  low_stock_quantity numeric(12, 3)
    constraint products_low_stock_quantity_check check (low_stock_quantity > 0),
  archived_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_household_id_key unique (household_id, id),
  constraint products_category_fkey
    foreign key (household_id, category_id) references public.product_categories (household_id, id)
);
-- Archived names count too: adding "Milk" again brings back the old product and its history.
create unique index products_name_key on public.products (household_id, lower(name));
create index products_category_idx on public.products (household_id, category_id);
create index products_created_by_idx on public.products (created_by);

create table public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  product_id uuid not null,
  location_id uuid not null,
  -- Only changes together with a movement. The functions in the next migration do both.
  quantity numeric(12, 3) not null constraint inventory_batches_quantity_check check (quantity >= 0),
  unit public.measurement_unit not null,
  date_type public.batch_date_type not null,
  use_by_date date,
  purchased_on date,
  brand text constraint inventory_batches_brand_check check (brand = btrim(brand) and char_length(brand) between 1 and 80),
  price numeric(12, 2) constraint inventory_batches_price_check check (price >= 0),
  currency_code text constraint inventory_batches_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  notes text constraint inventory_batches_notes_check check (notes = btrim(notes) and char_length(notes) between 1 and 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_batches_household_id_key unique (household_id, id),
  constraint inventory_batches_product_fkey
    foreign key (household_id, product_id) references public.products (household_id, id),
  constraint inventory_batches_location_fkey
    foreign key (household_id, location_id) references public.storage_locations (household_id, id),
  constraint inventory_batches_date_check check ((date_type = 'none') = (use_by_date is null)),
  constraint inventory_batches_date_range_check check (
    use_by_date between '2000-01-01' and '2199-12-31' and purchased_on between '2000-01-01' and '2199-12-31'
  ),
  -- An amount of money always says which money.
  constraint inventory_batches_price_currency_check check ((price is null) = (currency_code is null))
);
create index inventory_batches_product_idx on public.inventory_batches (household_id, product_id);
create index inventory_batches_location_idx on public.inventory_batches (household_id, location_id);
create index inventory_batches_in_stock_idx
  on public.inventory_batches (household_id, use_by_date) where quantity > 0;
create index inventory_batches_created_by_idx on public.inventory_batches (created_by);

-- Append-only. For any batch, the changes add up to its quantity.
--
-- Undoing something adds the opposite movement with the same kind, so adding up one kind
-- gives what really happened: food put back doesn't count as used.
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  batch_id uuid not null,
  -- 1 is the batch's first movement.
  position integer not null constraint inventory_movements_position_check check (position > 0),
  kind public.inventory_movement_kind not null,
  -- In the batch's unit.
  quantity_change numeric(12, 3) not null,
  quantity_after numeric(12, 3) not null
    constraint inventory_movements_quantity_after_check check (quantity_after >= 0),
  from_location_id uuid,
  to_location_id uuid,
  reason text,
  undoes_id uuid,
  -- Chosen by the app for each thing a person does, so a repeated tap or a retry counts once.
  request_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  actor_name text not null,
  created_at timestamptz not null default now(),
  constraint inventory_movements_batch_position_key unique (batch_id, position),
  constraint inventory_movements_request_key unique (household_id, request_id),
  constraint inventory_movements_household_id_key unique (household_id, id),
  constraint inventory_movements_batch_fkey
    foreign key (household_id, batch_id) references public.inventory_batches (household_id, id) on delete cascade,
  constraint inventory_movements_from_location_fkey
    foreign key (household_id, from_location_id) references public.storage_locations (household_id, id),
  constraint inventory_movements_to_location_fkey
    foreign key (household_id, to_location_id) references public.storage_locations (household_id, id),
  constraint inventory_movements_undoes_fkey
    foreign key (household_id, undoes_id) references public.inventory_movements (household_id, id),
  constraint inventory_movements_undoes_key unique (household_id, undoes_id),
  constraint inventory_movements_direction_check check (
    undoes_id is not null
    or case kind
      when 'added' then quantity_change > 0
      when 'consumed' then quantity_change < 0
      when 'discarded' then quantity_change < 0
      when 'adjusted' then quantity_change <> 0
      else true
    end
  ),
  constraint inventory_movements_locations_check check (
    (kind = 'transferred') = (from_location_id is not null and to_location_id is not null)
    and (from_location_id is null) = (to_location_id is null)
  ),
  constraint inventory_movements_reason_check check (
    reason is null
    or (kind = 'discarded' and reason in ('past_date', 'spoiled', 'unwanted', 'other'))
    or (kind = 'adjusted' and reason = 'mistake')
  )
);
create index inventory_movements_batch_idx on public.inventory_movements (household_id, batch_id);
create index inventory_movements_from_location_idx on public.inventory_movements (household_id, from_location_id);
create index inventory_movements_to_location_idx on public.inventory_movements (household_id, to_location_id);
create index inventory_movements_created_by_idx on public.inventory_movements (created_by);

-- How many days ahead counts as urgent, and as soon.
alter table public.household_preferences
  add column urgent_days smallint not null default 2,
  add column soon_days smallint not null default 7,
  add constraint household_preferences_freshness_check
    check (urgent_days >= 1 and urgent_days < soon_days and soon_days <= 60);
grant update (urgent_days, soon_days) on table public.household_preferences to authenticated;

create trigger product_categories_set_updated_at
  before update on public.product_categories
  for each row execute function private.set_updated_at();
create trigger storage_locations_set_updated_at
  before update on public.storage_locations
  for each row execute function private.set_updated_at();
create trigger products_set_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();
create trigger inventory_batches_set_updated_at
  before update on public.inventory_batches
  for each row execute function private.set_updated_at();

-- What every household starts with ---------------------------------------------------------

create function private.add_grocery_defaults(p_household_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.product_categories (household_id, key, name, sort_order)
  values
    (p_household_id, 'fruits', 'Fruits', 10),
    (p_household_id, 'vegetables', 'Vegetables', 20),
    (p_household_id, 'dairy', 'Dairy', 30),
    (p_household_id, 'meat_seafood', 'Meat and seafood', 40),
    (p_household_id, 'frozen', 'Frozen', 50),
    (p_household_id, 'grains', 'Grains and cereals', 60),
    (p_household_id, 'bakery', 'Bakery', 70),
    (p_household_id, 'beverages', 'Beverages', 80),
    (p_household_id, 'snacks', 'Snacks', 90),
    (p_household_id, 'spices', 'Spices and condiments', 100),
    (p_household_id, 'canned', 'Canned and packaged', 110),
    (p_household_id, 'household', 'Household essentials', 120),
    (p_household_id, 'other', 'Other', 1000);

  insert into public.storage_locations (household_id, key, name, sort_order)
  values
    (p_household_id, 'refrigerator', 'Refrigerator', 10),
    (p_household_id, 'freezer', 'Freezer', 20),
    (p_household_id, 'pantry', 'Pantry', 30),
    (p_household_id, 'cabinet', 'Kitchen cabinet', 40),
    (p_household_id, 'other', 'Other', 1000);
$$;

create function private.on_household_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.add_grocery_defaults(new.id);
  return null;
end;
$$;
create trigger households_add_grocery_defaults
  after insert on public.households
  for each row execute function private.on_household_created();

select private.add_grocery_defaults(h.id) from public.households as h;

-- Access ---------------------------------------------------------------------------------

alter table public.product_categories enable row level security;
alter table public.storage_locations enable row level security;
alter table public.products enable row level security;
alter table public.inventory_batches enable row level security;
alter table public.inventory_movements enable row level security;

revoke all on table
  public.product_categories,
  public.storage_locations,
  public.products,
  public.inventory_batches,
  public.inventory_movements
from anon, authenticated;

-- Products, batches and movements can't be written directly at all: the functions in the
-- next migration are the only way, so the amounts and the history can't drift apart.
grant select on table
  public.product_categories,
  public.storage_locations,
  public.products,
  public.inventory_batches,
  public.inventory_movements
to authenticated;
grant insert (household_id, name), update (name) on table public.product_categories to authenticated;
grant insert (household_id, name), update (name) on table public.storage_locations to authenticated;

create policy "Members see their household's categories"
  on public.product_categories for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));
create policy "Administrators add categories"
  on public.product_categories for insert
  to authenticated
  with check (household_id in (select private.my_household_ids('administrator')));
create policy "Administrators rename categories"
  on public.product_categories for update
  to authenticated
  using (household_id in (select private.my_household_ids('administrator')))
  with check (household_id in (select private.my_household_ids('administrator')));

create policy "Members see their household's places"
  on public.storage_locations for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));
create policy "Administrators add places"
  on public.storage_locations for insert
  to authenticated
  with check (household_id in (select private.my_household_ids('administrator')));
create policy "Administrators rename places"
  on public.storage_locations for update
  to authenticated
  using (household_id in (select private.my_household_ids('administrator')))
  with check (household_id in (select private.my_household_ids('administrator')));

create policy "Members see their household's products"
  on public.products for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

create policy "Members see their household's batches"
  on public.inventory_batches for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

create policy "Members see their household's movements"
  on public.inventory_movements for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

-- Reading ----------------------------------------------------------------------------------
--
-- Both views run with the reader's own access (security_invoker), so the policies above apply.

-- Everything in stock, one row per batch. Freshness depends on today's date where the
-- household lives and on the number of days it chose, so it is worked out here, not stored.
create view public.inventory_items
with (security_invoker = true)
as
select
  b.id,
  b.household_id,
  b.product_id,
  p.name as product_name,
  p.category_id,
  c.name as category_name,
  b.location_id,
  l.name as location_name,
  l.sort_order as location_order,
  b.quantity,
  b.unit,
  b.date_type,
  b.use_by_date,
  d.days_left,
  (case
    when b.date_type = 'none' then 'undated'
    when d.days_left < 0 and b.date_type = 'expiry' then 'expired'
    when d.days_left < 0 then 'past_best_before'
    when d.days_left = 0 then 'today'
    when d.days_left <= r.urgent_days then 'urgent'
    when d.days_left <= r.soon_days then 'soon'
    else 'fresh'
  end)::public.freshness as freshness,
  b.purchased_on,
  b.brand,
  b.price,
  b.currency_code,
  b.notes,
  b.created_at,
  private.search_key(concat_ws(' ', p.name, b.brand)) as search_text
from public.inventory_batches as b
join public.products as p on p.id = b.product_id
join public.product_categories as c on c.id = p.category_id
join public.storage_locations as l on l.id = b.location_id
join public.households as h on h.id = b.household_id
join public.household_preferences as r on r.household_id = b.household_id
cross join lateral (select b.use_by_date - (now() at time zone h.timezone)::date as days_left) as d
where b.quantity > 0;

-- Every product still being tracked, with what is left of it in its own unit.
create view public.product_stock
with (security_invoker = true)
as
select
  p.id,
  p.household_id,
  p.name,
  p.category_id,
  c.name as category_name,
  p.default_unit,
  p.low_stock_quantity,
  s.quantity,
  s.batch_count,
  coalesce(s.quantity < p.low_stock_quantity, false) as is_low,
  private.search_key(p.name) as search_text
from public.products as p
join public.product_categories as c on c.id = p.category_id
cross join lateral (
  select
    round(coalesce(sum(b.quantity * private.unit_factor(b.unit)), 0) / private.unit_factor(p.default_unit), 3) as quantity,
    count(*)::integer as batch_count
  from public.inventory_batches as b
  where b.household_id = p.household_id and b.product_id = p.id and b.quantity > 0
) as s
where p.archived_at is null;

revoke all on table public.inventory_items, public.product_stock from anon, authenticated;
grant select on table public.inventory_items, public.product_stock to authenticated;
