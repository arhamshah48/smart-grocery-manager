-- Barcodes a household has met, so scanning the same thing again fills in the form.
--
-- A barcode belongs to one household's own list. What it says came from someone in that
-- household, or from Open Food Facts once someone had checked it.

create type public.barcode_source as enum ('manual', 'open_food_facts');

-- EAN-13 or EAN-8, with a correct last digit. A UPC is stored as the EAN-13 it stands for,
-- so the same carton matches whichever way a scanner reads it.
create function private.is_valid_barcode(p_barcode text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when p_barcode ~ '^([0-9]{8}|[0-9]{13})$' then (
    select sum(substr(lpad(p_barcode, 14, '0'), i, 1)::integer * case when i % 2 = 1 then 3 else 1 end) % 10 = 0
    from generate_series(1, 14) as i
  ) else false end;
$$;

-- Brand and pack size belong to the barcode, because "Milk" is one product with many cartons.
create table public.product_barcodes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  product_id uuid not null,
  barcode text not null
    constraint product_barcodes_barcode_check check (private.is_valid_barcode(barcode)),
  brand text
    constraint product_barcodes_brand_check check (brand = btrim(brand) and char_length(brand) between 1 and 80),
  -- What is in one package.
  pack_quantity numeric(12, 3) not null constraint product_barcodes_pack_quantity_check check (pack_quantity > 0),
  pack_unit public.measurement_unit not null,
  source public.barcode_source not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_barcodes_household_barcode_key unique (household_id, barcode),
  constraint product_barcodes_product_fkey
    foreign key (household_id, product_id) references public.products (household_id, id) on delete cascade
);
create index product_barcodes_product_idx on public.product_barcodes (household_id, product_id);
create index product_barcodes_created_by_idx on public.product_barcodes (created_by);
create trigger product_barcodes_set_updated_at
  before update on public.product_barcodes
  for each row execute function private.set_updated_at();

alter table public.product_barcodes enable row level security;
revoke all on table public.product_barcodes from anon, authenticated;
grant select on table public.product_barcodes to authenticated;
create policy "Members see their household's barcodes"
  on public.product_barcodes for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

-- Looking one up ---------------------------------------------------------------------------

-- Counts every lookup, because an unknown barcode goes on to Open Food Facts, which is a free
-- service that asks not to be flooded.
create function private.find_barcode(p_household_id uuid, p_barcode text)
returns table (
  product_name text,
  category_id uuid,
  default_unit public.measurement_unit,
  brand text,
  pack_quantity numeric,
  pack_unit public.measurement_unit
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'member');
  if not private.is_valid_barcode(p_barcode) then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('barcode.lookup', 300, interval '1 hour');
  return query
    select p.name, p.category_id, p.default_unit, b.brand, b.pack_quantity, b.pack_unit
    from public.product_barcodes as b
    join public.products as p on p.id = b.product_id
    where b.household_id = p_household_id and b.barcode = p_barcode;
end;
$$;

-- Adding groceries, taken apart so that receipts can use the same pieces ----------------------

-- The same name is the same product, whatever its capitals. It comes back locked, so its unit
-- can't change to another kind before the batch exists.
create function private.find_or_create_product(
  p_household_id uuid,
  p_name text,
  p_category_id uuid,
  p_unit public.measurement_unit
)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
  v_product public.products;
begin
  insert into public.products (household_id, category_id, name, default_unit, created_by)
  values (
    p_household_id,
    coalesce(
      p_category_id,
      (select c.id from public.product_categories as c where c.household_id = p_household_id and c.key = 'other')
    ),
    v_name, p_unit, auth.uid()
  )
  on conflict (household_id, lower(name)) do nothing;

  select * into v_product
  from public.products as p
  where p.household_id = p_household_id and lower(p.name) = lower(v_name)
  for no key update;
  return v_product;
end;
$$;

-- Starts a batch and its history. The caller checks the role and the place.
create function private.start_batch(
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
    brand, price, currency_code, notes, created_by
  )
  values (
    p_product.household_id, p_product.id, p_location_id, 0, p_unit, p_date_type, p_use_by_date, p_purchased_on,
    nullif(btrim(p_brand), ''),
    p_price,
    case when p_price is not null then
      (select h.currency_code from public.households as h where h.id = p_product.household_id)
    end,
    nullif(btrim(p_notes), ''),
    auth.uid()
  )
  returning * into v_batch;

  -- Also refuses a unit that can't be added to what this product is measured in.
  perform private.convert_quantity(p_quantity, p_unit, p_product.default_unit);
  v_movement_id := private.record_movement(
    v_batch, 'added', private.convert_quantity(p_quantity, p_unit, p_unit), p_request_id
  );
  select * into v_movement from public.inventory_movements as m where m.id = v_movement_id;
  return v_movement;
end;
$$;

drop function public.add_inventory_batch(
  uuid, uuid, text, uuid, numeric, public.measurement_unit, uuid, public.batch_date_type, date, date, text, numeric, text
);
drop function private.add_inventory_batch(
  uuid, uuid, text, uuid, uuid, numeric, public.measurement_unit, public.batch_date_type, date, date, text, numeric, text
);

create function private.add_inventory_batch(
  p_household_id uuid,
  p_request_id uuid,
  p_product_name text,
  p_category_id uuid,
  p_location_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit,
  p_date_type public.batch_date_type,
  p_use_by_date date,
  p_purchased_on date,
  p_brand text,
  p_price numeric,
  p_notes text,
  p_barcode text,
  p_barcode_source public.barcode_source,
  p_pack_quantity numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement_id uuid;
  v_location_name text;
  v_product public.products;
  v_movement public.inventory_movements;
begin
  perform private.require_role(p_household_id, 'member');
  v_movement_id := private.find_request(p_household_id, p_request_id);
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_location_name := private.require_location(p_household_id, p_location_id);

  v_product := private.find_or_create_product(p_household_id, p_product_name, p_category_id, p_unit);
  v_movement := private.start_batch(
    v_product, p_location_id, p_quantity, p_unit, p_date_type, p_use_by_date, p_purchased_on,
    p_brand, p_price, p_notes, p_request_id
  );

  -- Scanning it again brings back what was confirmed this time. If someone chose another
  -- product for the same barcode, that is a correction, so the newest one wins.
  if p_barcode is not null then
    insert into public.product_barcodes as b (
      household_id, product_id, barcode, brand, pack_quantity, pack_unit, source, created_by
    )
    values (
      p_household_id, v_product.id, p_barcode, nullif(btrim(p_brand), ''),
      coalesce(p_pack_quantity, p_quantity), p_unit, coalesce(p_barcode_source, 'manual'), auth.uid()
    )
    on conflict (household_id, barcode) do update
      set product_id = excluded.product_id,
          brand = excluded.brand,
          pack_quantity = excluded.pack_quantity,
          pack_unit = excluded.pack_unit;
  end if;

  perform private.log_activity(
    p_household_id, 'inventory.added', 'product', v_product.id,
    jsonb_build_object(
      'product_name', v_product.name, 'quantity', p_quantity, 'unit', p_unit, 'location_name', v_location_name
    )
  );
  return v_movement.id;
end;
$$;

create function public.add_inventory_batch(
  p_household_id uuid,
  p_request_id uuid,
  p_product_name text,
  p_location_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit,
  p_category_id uuid default null,
  p_date_type public.batch_date_type default 'none',
  p_use_by_date date default null,
  p_purchased_on date default null,
  p_brand text default null,
  p_price numeric default null,
  p_notes text default null,
  p_barcode text default null,
  p_barcode_source public.barcode_source default null,
  p_pack_quantity numeric default null
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.add_inventory_batch(
    p_household_id, p_request_id, p_product_name, p_category_id, p_location_id, p_quantity, p_unit,
    p_date_type, p_use_by_date, p_purchased_on, p_brand, p_price, p_notes,
    p_barcode, p_barcode_source, p_pack_quantity
  );
$$;

create function public.find_barcode(p_household_id uuid, p_barcode text)
returns table (
  product_name text,
  category_id uuid,
  default_unit public.measurement_unit,
  brand text,
  pack_quantity numeric,
  pack_unit public.measurement_unit
)
language sql security invoker set search_path = ''
as $$ select * from private.find_barcode(p_household_id, p_barcode); $$;

grant execute on function
  private.add_inventory_batch(
    uuid, uuid, text, uuid, uuid, numeric, public.measurement_unit, public.batch_date_type, date, date, text,
    numeric, text, text, public.barcode_source, numeric
  ),
  public.add_inventory_batch(
    uuid, uuid, text, uuid, numeric, public.measurement_unit, uuid, public.batch_date_type, date, date, text,
    numeric, text, text, public.barcode_source, numeric
  ),
  private.find_barcode(uuid, text),
  public.find_barcode(uuid, text)
to authenticated;
