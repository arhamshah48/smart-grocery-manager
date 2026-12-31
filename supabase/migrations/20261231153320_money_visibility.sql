-- Who in a household can see what things cost.
--
-- Money covers purchases, receipts, expenses, budgets and the prices of single groceries. The
-- owners choose the lowest role that sees it. Everyone else still sees the groceries and how much
-- there is. In the history they don't see purchases or the budget, and no entry has an amount.

alter table public.household_preferences
  add column money_min_role public.household_role not null default 'member';
comment on column public.household_preferences.money_min_role is
  'The lowest role that can see money. Only set_money_visibility changes it.';

-- The money version of my_household_ids: both the role asked for and the household's own choice.
create function private.my_money_household_ids(p_minimum_role public.household_role default 'viewer')
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id
  from public.household_members as m
  join public.household_preferences as r on r.household_id = m.household_id
  where m.user_id = (select auth.uid())
    and m.role >= greatest(p_minimum_role, r.money_min_role);
$$;
grant execute on function private.my_money_household_ids(public.household_role) to authenticated;

create function private.can_see_money(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.my_money_household_ids() as h (id) where h.id = p_household_id);
$$;

create function private.require_money_role(p_household_id uuid, p_minimum_role public.household_role)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, p_minimum_role);
  if not private.can_see_money(p_household_id) then
    raise exception 'money_hidden' using errcode = 'P0001';
  end if;
end;
$$;

-- Owners only: otherwise administrators could give themselves back what an owner took away.
create function private.set_money_visibility(p_household_id uuid, p_minimum_role public.household_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'owner');
  update public.household_preferences as r
  set money_min_role = p_minimum_role
  where r.household_id = p_household_id;
end;
$$;

create function public.set_money_visibility(p_household_id uuid, p_minimum_role public.household_role)
returns void language sql security invoker set search_path = ''
as $$ select private.set_money_visibility(p_household_id, p_minimum_role); $$;

grant execute on function
  private.set_money_visibility(uuid, public.household_role),
  public.set_money_visibility(uuid, public.household_role)
to authenticated;

-- That a purchase was made, and where, is about money too.
alter policy "Members see their household's activity"
  on public.activity_logs
  using (
    household_id in (select private.my_household_ids('viewer'))
    and (
      split_part(action, '.', 1) not in ('purchase', 'budget')
      or household_id in (select private.my_money_household_ids())
    )
  );

-- Prices of single groceries -----------------------------------------------------------------
--
-- Policies hide rows, not columns, so prices move out of the batches that everyone can see.

create table public.inventory_batch_prices (
  batch_id uuid primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  price numeric(12, 2) not null constraint inventory_batch_prices_price_check check (price >= 0),
  -- An amount of money always says which money.
  currency_code text not null
    constraint inventory_batch_prices_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_batch_prices_batch_fkey
    foreign key (household_id, batch_id) references public.inventory_batches (household_id, id) on delete cascade
);
create index inventory_batch_prices_batch_idx on public.inventory_batch_prices (household_id, batch_id);
create trigger inventory_batch_prices_set_updated_at
  before update on public.inventory_batch_prices
  for each row execute function private.set_updated_at();

insert into public.inventory_batch_prices (batch_id, household_id, price, currency_code)
select b.id, b.household_id, b.price, b.currency_code
from public.inventory_batches as b
where b.price is not null;

alter table public.inventory_batch_prices enable row level security;
revoke all on table public.inventory_batch_prices from anon, authenticated;
grant select on table public.inventory_batch_prices to authenticated;
create policy "People who may see money see prices"
  on public.inventory_batch_prices for select
  to authenticated
  using (household_id in (select private.my_money_household_ids()));

-- The same view as before, except that the price is empty for anyone who may not see it.
drop view public.inventory_items;
alter table public.inventory_batches drop column price, drop column currency_code;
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
  m.price,
  m.currency_code,
  b.notes,
  b.created_at,
  private.search_key(concat_ws(' ', p.name, b.brand)) as search_text
from public.inventory_batches as b
join public.products as p on p.id = b.product_id
join public.product_categories as c on c.id = p.category_id
join public.storage_locations as l on l.id = b.location_id
join public.households as h on h.id = b.household_id
join public.household_preferences as r on r.household_id = b.household_id
left join public.inventory_batch_prices as m on m.household_id = b.household_id and m.batch_id = b.id
cross join lateral (select b.use_by_date - (now() at time zone h.timezone)::date as days_left) as d
where b.quantity > 0;
revoke all on table public.inventory_items from anon, authenticated;
grant select on table public.inventory_items to authenticated;

create function private.set_batch_price(p_household_id uuid, p_batch_id uuid, p_price numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_money_role(p_household_id, 'member');
  if p_price is null then
    delete from public.inventory_batch_prices as m where m.batch_id = p_batch_id;
    return;
  end if;
  insert into public.inventory_batch_prices as m (batch_id, household_id, price, currency_code)
  values (
    p_batch_id, p_household_id, p_price,
    (select h.currency_code from public.households as h where h.id = p_household_id)
  )
  on conflict (batch_id) do update
    set price = excluded.price, currency_code = excluded.currency_code
    -- A price that hasn't changed keeps the currency it was paid in.
    where m.price <> excluded.price;
end;
$$;

create or replace function private.start_batch(
  p_product public.products,
  p_location_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit,
  p_date_type public.batch_date_type,
  p_use_by_date date,
  p_purchased_on date,
  p_brand text,
  p_price numeric,
  p_notes text,
  p_request_id uuid
)
returns public.inventory_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.inventory_batches;
  v_movement public.inventory_movements;
  v_movement_id uuid;
begin
  insert into public.inventory_batches (
    household_id, product_id, location_id, quantity, unit, date_type, use_by_date, purchased_on,
    brand, notes, created_by
  )
  values (
    p_product.household_id, p_product.id, p_location_id, 0, p_unit, p_date_type, p_use_by_date, p_purchased_on,
    nullif(btrim(p_brand), ''), nullif(btrim(p_notes), ''), auth.uid()
  )
  returning * into v_batch;
  if p_price is not null then
    perform private.set_batch_price(v_batch.household_id, v_batch.id, p_price);
  end if;

  -- Also refuses a unit that can't be added to what this product is measured in.
  perform private.convert_quantity(p_quantity, p_unit, p_product.default_unit);
  v_movement_id := private.record_movement(
    v_batch, 'added', private.convert_quantity(p_quantity, p_unit, p_unit), p_request_id
  );
  select * into v_movement from public.inventory_movements as m where m.id = v_movement_id;
  return v_movement;
end;
$$;

create or replace function private.update_inventory_batch(
  p_batch_id uuid,
  p_date_type public.batch_date_type,
  p_use_by_date date,
  p_purchased_on date,
  p_brand text,
  p_price numeric,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := private.household_of_batch(p_batch_id);
  v_batch public.inventory_batches := private.lock_batch(p_batch_id);
begin
  update public.inventory_batches as b
  set date_type = p_date_type,
      use_by_date = p_use_by_date,
      purchased_on = p_purchased_on,
      brand = nullif(btrim(p_brand), ''),
      notes = nullif(btrim(p_notes), '')
  where b.id = p_batch_id;
  -- Someone who can't see the price sends none, which must not wipe it.
  if p_price is not null or private.can_see_money(v_household_id) then
    perform private.set_batch_price(v_household_id, p_batch_id, p_price);
  end if;
  perform private.log_inventory(v_batch, 'inventory.edited');
end;
$$;

-- Purchases and receipts now follow the household's choice ------------------------------------

drop policy "Members who can change groceries see purchases" on public.purchases;
drop policy "Members who can change groceries see purchase lines" on public.purchase_items;
drop policy "Members who can change groceries see receipts" on public.receipts;
drop policy "Members who can change groceries see receipt lines" on public.receipt_items;

create policy "People who may see money see purchases"
  on public.purchases for select
  to authenticated
  using (household_id in (select private.my_money_household_ids()));
create policy "People who may see money see purchase lines"
  on public.purchase_items for select
  to authenticated
  using (household_id in (select private.my_money_household_ids()));
-- A photo can show part of a card number, so viewers never see receipts, whatever the choice.
-- The policies on the files read receipts, so they follow this one.
create policy "Members who may see money see receipts"
  on public.receipts for select
  to authenticated
  using (household_id in (select private.my_money_household_ids('member')));
create policy "Members who may see money see receipt lines"
  on public.receipt_items for select
  to authenticated
  using (household_id in (select private.my_money_household_ids('member')));

create or replace function private.add_receipt(
  p_household_id uuid,
  p_content_hash text,
  p_file_type text,
  p_file_size integer
)
returns public.receipts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts;
begin
  perform private.require_money_role(p_household_id, 'member');
  select * into v_receipt from public.receipts as r
  where r.household_id = p_household_id and r.content_hash = p_content_hash;
  if v_receipt.id is not null then
    return v_receipt;
  end if;

  perform private.consume_rate_limit('receipt.add', 40, interval '1 hour');
  insert into public.receipts (household_id, content_hash, file_type, file_size, uploaded_by)
  values (p_household_id, p_content_hash, p_file_type, p_file_size, auth.uid())
  on conflict (household_id, content_hash) do nothing;
  select * into v_receipt from public.receipts as r
  where r.household_id = p_household_id and r.content_hash = p_content_hash;
  return v_receipt;
end;
$$;

-- Every other receipt function starts by locking the receipt, so this covers them all.
create or replace function private.lock_receipt(p_receipt_id uuid)
returns public.receipts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts;
begin
  perform private.require_money_role(
    (select r.household_id from public.receipts as r where r.id = p_receipt_id), 'member'
  );
  select * into v_receipt from public.receipts as r where r.id = p_receipt_id for update;
  if v_receipt.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_receipt;
end;
$$;
