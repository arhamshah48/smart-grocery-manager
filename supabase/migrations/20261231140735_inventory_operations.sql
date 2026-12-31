-- Every change to what is in stock.
--
-- Same shape as the household operations: a SECURITY DEFINER function in `private` checks the
-- caller and does the work, and a thin SECURITY INVOKER wrapper in `public` is what the API calls.
--
-- Rules:
--   * Members and above change groceries. Only administrators change categories and places.
--   * The amount and the movement that explains it are written together, by record_movement.
--   * A batch is locked before its amount is read, so two people using it at once can't both
--     take the last of it.
--   * Each change carries a request ID. Sending the same one again changes nothing and returns
--     the first answer, so a retry on a bad connection is safe.

-- Like lock_household_as, without making everyone in the household wait for each other.
create function private.require_role(p_household_id uuid, p_minimum_role public.household_role)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
  v_role public.household_role;
begin
  select m.role into v_role
  from public.household_members as m
  where m.household_id = p_household_id and m.user_id = v_user_id;

  if v_role is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_role < p_minimum_role then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
end;
$$;

-- The movement an earlier attempt made, if there was one. The lock makes two copies of the
-- same request take turns, so the second one finds what the first did.
create function private.find_request(p_household_id uuid, p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement_id uuid;
begin
  if p_request_id is null then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select m.id into v_movement_id
  from public.inventory_movements as m
  where m.household_id = p_household_id and m.request_id = p_request_id;
  if v_movement_id is null then
    perform private.consume_rate_limit('inventory.change', 1000, interval '1 hour');
  end if;
  return v_movement_id;
end;
$$;

create function private.household_of_batch(p_batch_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  select b.household_id into v_household_id from public.inventory_batches as b where b.id = p_batch_id;
  perform private.require_role(v_household_id, 'member');
  return v_household_id;
end;
$$;

create function private.lock_batch(p_batch_id uuid)
returns public.inventory_batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.inventory_batches;
begin
  select * into v_batch from public.inventory_batches as b where b.id = p_batch_id for update;
  if v_batch.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_batch;
end;
$$;

-- Checks that the place is in this household and still in use, and keeps it that way until the end.
create function private.require_location(p_household_id uuid, p_location_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select l.name into v_name
  from public.storage_locations as l
  where l.household_id = p_household_id and l.id = p_location_id and l.archived_at is null
  for share;
  if v_name is null then
    raise exception 'location_not_found' using errcode = 'P0001';
  end if;
  return v_name;
end;
$$;

create function private.convert_quantity(
  p_quantity numeric,
  p_from public.measurement_unit,
  p_to public.measurement_unit
)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_quantity numeric;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if private.unit_dimension(p_from) <> private.unit_dimension(p_to) then
    raise exception 'unit_mismatch' using errcode = 'P0001';
  end if;
  v_quantity := round(p_quantity * private.unit_factor(p_from) / private.unit_factor(p_to), 3);
  if v_quantity = 0 then
    raise exception 'quantity_too_small' using errcode = 'P0001';
  end if;
  return v_quantity;
end;
$$;

-- The only place that changes an amount. The caller must have locked the batch.
create function private.record_movement(
  p_batch public.inventory_batches,
  p_kind public.inventory_movement_kind,
  p_change numeric,
  p_request_id uuid,
  p_reason text default null,
  p_from_location_id uuid default null,
  p_to_location_id uuid default null,
  p_undoes_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_after numeric := p_batch.quantity + p_change;
  v_movement_id uuid;
begin
  if v_after < 0 then
    raise exception 'not_enough' using errcode = 'P0001';
  end if;

  update public.inventory_batches as b
  set quantity = v_after,
      -- Moving part of a batch starts another one there, so only a whole move changes the place.
      location_id = case when p_kind = 'transferred' and p_change = 0 then p_to_location_id else b.location_id end
  where b.id = p_batch.id;

  if v_after > 0 then
    update public.products as p
    set archived_at = null
    where p.id = p_batch.product_id and p.archived_at is not null;
  end if;

  insert into public.inventory_movements (
    household_id, batch_id, position, kind, quantity_change, quantity_after,
    from_location_id, to_location_id, reason, undoes_id, request_id, created_by, actor_name
  )
  values (
    p_batch.household_id,
    p_batch.id,
    (select coalesce(max(m.position), 0) + 1 from public.inventory_movements as m where m.batch_id = p_batch.id),
    p_kind, p_change, v_after,
    p_from_location_id, p_to_location_id, p_reason, p_undoes_id, p_request_id,
    auth.uid(),
    coalesce((select p.display_name from public.profiles as p where p.id = auth.uid()), 'System')
  )
  returning id into v_movement_id;
  return v_movement_id;
end;
$$;

create function private.log_inventory(
  p_batch public.inventory_batches,
  p_action text,
  p_details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.log_activity(
    p_batch.household_id, p_action, 'product', p_batch.product_id,
    jsonb_build_object('product_name', (select p.name from public.products as p where p.id = p_batch.product_id))
      || p_details
  );
$$;

-- A product that only ever existed by mistake leaves the list with its one batch.
create function private.archive_if_mistake(p_batch public.inventory_batches)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.products as p
  set archived_at = now()
  where p.id = p_batch.product_id
    and not exists (
      select 1 from public.inventory_batches as b
      where b.household_id = p_batch.household_id and b.product_id = p.id and b.id <> p_batch.id
    );
$$;

-- Changing amounts -----------------------------------------------------------------------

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
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(p_product_name, '\s+', ' ', 'g'));
  v_movement_id uuid;
  v_location_name text;
  v_product public.products;
  v_batch public.inventory_batches;
begin
  perform private.require_role(p_household_id, 'member');
  v_movement_id := private.find_request(p_household_id, p_request_id);
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_location_name := private.require_location(p_household_id, p_location_id);

  -- The same name is the same product, whatever its capitals.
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

  -- Locked, so its unit can't change to another kind before this batch exists.
  select * into v_product
  from public.products as p
  where p.household_id = p_household_id and lower(p.name) = lower(v_name)
  for no key update;

  insert into public.inventory_batches (
    household_id, product_id, location_id, quantity, unit, date_type, use_by_date, purchased_on,
    brand, price, currency_code, notes, created_by
  )
  values (
    p_household_id, v_product.id, p_location_id, 0, p_unit, p_date_type, p_use_by_date, p_purchased_on,
    nullif(btrim(p_brand), ''),
    p_price,
    case when p_price is not null then (select h.currency_code from public.households as h where h.id = p_household_id) end,
    nullif(btrim(p_notes), ''),
    auth.uid()
  )
  returning * into v_batch;

  -- Also refuses a unit that can't be added to what this product is measured in.
  perform private.convert_quantity(p_quantity, p_unit, v_product.default_unit);
  v_movement_id := private.record_movement(
    v_batch, 'added', private.convert_quantity(p_quantity, p_unit, p_unit), p_request_id
  );
  perform private.log_inventory(
    v_batch, 'inventory.added',
    jsonb_build_object('quantity', p_quantity, 'unit', p_unit, 'location_name', v_location_name)
  );
  return v_movement_id;
end;
$$;

create function private.consume_inventory_batch(
  p_batch_id uuid,
  p_request_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement_id uuid := private.find_request(private.household_of_batch(p_batch_id), p_request_id);
  v_batch public.inventory_batches;
begin
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_batch := private.lock_batch(p_batch_id);
  v_movement_id := private.record_movement(
    v_batch, 'consumed', -private.convert_quantity(p_quantity, p_unit, v_batch.unit), p_request_id
  );
  perform private.log_inventory(
    v_batch, 'inventory.used', jsonb_build_object('quantity', p_quantity, 'unit', p_unit)
  );
  return v_movement_id;
end;
$$;

create function private.discard_inventory_batch(
  p_batch_id uuid,
  p_request_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement_id uuid := private.find_request(private.household_of_batch(p_batch_id), p_request_id);
  v_batch public.inventory_batches;
begin
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_batch := private.lock_batch(p_batch_id);
  v_movement_id := private.record_movement(
    v_batch, 'discarded', -private.convert_quantity(p_quantity, p_unit, v_batch.unit), p_request_id, p_reason
  );
  perform private.log_inventory(
    v_batch, 'inventory.discarded', jsonb_build_object('quantity', p_quantity, 'unit', p_unit)
  );
  return v_movement_id;
end;
$$;

-- Sets the amount to what is really there.
create function private.adjust_inventory_batch(
  p_batch_id uuid,
  p_request_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement_id uuid := private.find_request(private.household_of_batch(p_batch_id), p_request_id);
  v_batch public.inventory_batches;
  v_change numeric;
begin
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_batch := private.lock_batch(p_batch_id);
  v_change := private.convert_quantity(p_quantity, p_unit, v_batch.unit) - v_batch.quantity;
  if v_change = 0 then
    raise exception 'quantity_unchanged' using errcode = 'P0001';
  end if;
  v_movement_id := private.record_movement(v_batch, 'adjusted', v_change, p_request_id);
  perform private.log_inventory(
    v_batch, 'inventory.corrected', jsonb_build_object('quantity', p_quantity, 'unit', p_unit)
  );
  return v_movement_id;
end;
$$;

-- For something that was never really there. Food that was thrown away is a discard.
create function private.remove_inventory_batch(p_batch_id uuid, p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movement_id uuid := private.find_request(private.household_of_batch(p_batch_id), p_request_id);
  v_batch public.inventory_batches;
begin
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_batch := private.lock_batch(p_batch_id);
  if v_batch.quantity = 0 then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_movement_id := private.record_movement(v_batch, 'adjusted', -v_batch.quantity, p_request_id, 'mistake');
  perform private.archive_if_mistake(v_batch);
  perform private.log_inventory(v_batch, 'inventory.removed');
  return v_movement_id;
end;
$$;

-- Moving all of a batch changes its place. Moving part of it starts another batch there with
-- the same details, so each still has one place and one date.
create function private.transfer_inventory_batch(
  p_batch_id uuid,
  p_request_id uuid,
  p_location_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := private.household_of_batch(p_batch_id);
  v_movement_id uuid := private.find_request(v_household_id, p_request_id);
  v_location_name text;
  v_batch public.inventory_batches;
  v_part public.inventory_batches;
  v_quantity numeric;
begin
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_location_name := private.require_location(v_household_id, p_location_id);
  v_batch := private.lock_batch(p_batch_id);
  v_quantity := private.convert_quantity(p_quantity, p_unit, v_batch.unit);
  if v_batch.location_id = p_location_id then
    raise exception 'invalid' using errcode = 'P0001';
  end if;

  if v_quantity = v_batch.quantity then
    v_movement_id := private.record_movement(
      v_batch, 'transferred', 0, p_request_id, null, v_batch.location_id, p_location_id
    );
  else
    v_movement_id := private.record_movement(
      v_batch, 'transferred', -v_quantity, p_request_id, null, v_batch.location_id, p_location_id
    );
    insert into public.inventory_batches (
      household_id, product_id, location_id, quantity, unit, date_type, use_by_date, purchased_on,
      brand, notes, created_by
    )
    values (
      v_batch.household_id, v_batch.product_id, p_location_id, 0, v_batch.unit, v_batch.date_type,
      v_batch.use_by_date, v_batch.purchased_on, v_batch.brand, v_batch.notes, auth.uid()
    )
    returning * into v_part;
    -- The price stays with the first batch, so it is never counted twice.
    perform private.record_movement(
      v_part, 'transferred', v_quantity, null, null, v_batch.location_id, p_location_id
    );
  end if;

  perform private.log_inventory(
    v_batch, 'inventory.moved',
    jsonb_build_object('quantity', p_quantity, 'unit', p_unit, 'location_name', v_location_name)
  );
  return v_movement_id;
end;
$$;

-- Only the last thing that happened to a batch can be undone, so the result is always clear.
create function private.undo_inventory_movement(p_movement_id uuid, p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.inventory_movements;
  v_movement_id uuid;
  v_batch public.inventory_batches;
begin
  select * into v_target from public.inventory_movements as m where m.id = p_movement_id;
  perform private.require_role(v_target.household_id, 'member');
  v_movement_id := private.find_request(v_target.household_id, p_request_id);
  if v_movement_id is not null then
    return v_movement_id;
  end if;
  v_batch := private.lock_batch(v_target.batch_id);

  if v_target.undoes_id is not null
    -- Part of it now lives in another batch, which may have changed since.
    or (v_target.kind = 'transferred' and v_target.quantity_change <> 0)
    or exists (
      select 1 from public.inventory_movements as m
      where m.batch_id = v_target.batch_id and m.position > v_target.position
    )
  then
    raise exception 'cannot_undo' using errcode = 'P0001';
  end if;
  if v_target.kind = 'transferred' then
    perform private.require_location(v_batch.household_id, v_target.from_location_id);
  end if;

  v_movement_id := private.record_movement(
    v_batch, v_target.kind, -v_target.quantity_change, p_request_id, null,
    v_target.to_location_id, v_target.from_location_id, v_target.id
  );
  if v_target.kind = 'added' then
    perform private.archive_if_mistake(v_batch);
  end if;
  perform private.log_inventory(v_batch, 'inventory.undone', jsonb_build_object('kind', v_target.kind));
  return v_movement_id;
end;
$$;

-- Changing details -----------------------------------------------------------------------

create function private.update_inventory_batch(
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
      price = p_price,
      -- A price that hasn't changed keeps the currency it was paid in.
      currency_code = case
        when p_price is null then null
        when p_price = b.price then b.currency_code
        else (select h.currency_code from public.households as h where h.id = v_household_id)
      end,
      notes = nullif(btrim(p_notes), '')
  where b.id = p_batch_id;
  perform private.log_inventory(v_batch, 'inventory.edited');
end;
$$;

create function private.lock_product(p_product_id uuid)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products;
begin
  select * into v_product from public.products as p where p.id = p_product_id;
  perform private.require_role(v_product.household_id, 'member');
  select * into v_product from public.products as p where p.id = p_product_id for update;
  return v_product;
end;
$$;

create function private.update_product(
  p_product_id uuid,
  p_name text,
  p_category_id uuid,
  p_default_unit public.measurement_unit,
  p_low_stock_quantity numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products := private.lock_product(p_product_id);
begin
  if private.unit_dimension(p_default_unit) <> private.unit_dimension(v_product.default_unit) and exists (
    select 1 from public.inventory_batches as b
    where b.household_id = v_product.household_id and b.product_id = v_product.id
  ) then
    raise exception 'unit_mismatch' using errcode = 'P0001';
  end if;

  update public.products as p
  set name = btrim(regexp_replace(p_name, '\s+', ' ', 'g')),
      category_id = p_category_id,
      default_unit = p_default_unit,
      low_stock_quantity = p_low_stock_quantity
  where p.id = v_product.id;
  perform private.log_activity(
    v_product.household_id, 'product.updated', 'product', v_product.id,
    jsonb_build_object('product_name', v_product.name)
  );
end;
$$;

-- Takes a used-up product off the list. Its history stays, and adding it again brings it back.
create function private.remove_product(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products := private.lock_product(p_product_id);
begin
  if exists (
    select 1 from public.inventory_batches as b
    where b.household_id = v_product.household_id and b.product_id = v_product.id and b.quantity > 0
  ) then
    raise exception 'product_in_stock' using errcode = 'P0001';
  end if;
  update public.products as p set archived_at = now() where p.id = v_product.id;
  perform private.log_activity(
    v_product.household_id, 'product.removed', 'product', v_product.id,
    jsonb_build_object('product_name', v_product.name)
  );
end;
$$;

-- Categories and places ------------------------------------------------------------------

-- Its products move to the household's "Other".
create function private.remove_product_category(p_category_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category public.product_categories;
begin
  select * into v_category from public.product_categories as c where c.id = p_category_id;
  perform private.require_role(v_category.household_id, 'administrator');
  if v_category.key = 'other' then
    raise exception 'required_default' using errcode = 'P0001';
  end if;

  perform 1 from public.product_categories as c where c.id = p_category_id for update;
  update public.products as p
  set category_id = (
    select c.id from public.product_categories as c
    where c.household_id = v_category.household_id and c.key = 'other'
  )
  where p.household_id = v_category.household_id and p.category_id = p_category_id;
  delete from public.product_categories as c where c.id = p_category_id;
  perform private.log_activity(
    v_category.household_id, 'category.removed', 'category', v_category.id,
    jsonb_build_object('name', v_category.name)
  );
end;
$$;

create function private.remove_storage_location(p_location_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_location public.storage_locations;
begin
  select * into v_location from public.storage_locations as l where l.id = p_location_id;
  perform private.require_role(v_location.household_id, 'administrator');
  if v_location.key = 'other' then
    raise exception 'required_default' using errcode = 'P0001';
  end if;

  -- Waits for anyone who is putting something there right now.
  perform 1 from public.storage_locations as l where l.id = p_location_id for update;
  if exists (
    select 1 from public.inventory_batches as b
    where b.household_id = v_location.household_id and b.location_id = p_location_id and b.quantity > 0
  ) then
    raise exception 'location_in_use' using errcode = 'P0001';
  end if;
  update public.storage_locations as l
  set archived_at = now()
  where l.id = p_location_id and l.archived_at is null;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform private.log_activity(
    v_location.household_id, 'location.removed', 'location', v_location.id,
    jsonb_build_object('name', v_location.name)
  );
end;
$$;

-- These two are added and renamed straight through the API, so a trigger records it.
create function private.log_grocery_setting_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := case tg_table_name when 'product_categories' then 'category' else 'location' end;
begin
  if tg_op = 'INSERT' then
    -- The ones every household starts with aren't news.
    if new.key is null then
      perform private.log_activity(
        new.household_id, v_entity || '.added', v_entity, new.id, jsonb_build_object('name', new.name)
      );
    end if;
  elsif new.name <> old.name then
    perform private.log_activity(
      new.household_id, v_entity || '.renamed', v_entity, new.id,
      jsonb_build_object('from', old.name, 'to', new.name)
    );
  end if;
  return null;
end;
$$;
create trigger product_categories_log_change
  after insert or update on public.product_categories
  for each row execute function private.log_grocery_setting_change();
create trigger storage_locations_log_change
  after insert or update on public.storage_locations
  for each row execute function private.log_grocery_setting_change();

-- Public wrappers ------------------------------------------------------------------------
--
-- The ones that change an amount return the movement, which is what "Undo" needs.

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
  p_notes text default null
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.add_inventory_batch(
    p_household_id, p_request_id, p_product_name, p_category_id, p_location_id, p_quantity, p_unit,
    p_date_type, p_use_by_date, p_purchased_on, p_brand, p_price, p_notes
  );
$$;

create function public.consume_inventory_batch(
  p_batch_id uuid, p_request_id uuid, p_quantity numeric, p_unit public.measurement_unit
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.consume_inventory_batch(p_batch_id, p_request_id, p_quantity, p_unit); $$;

create function public.discard_inventory_batch(
  p_batch_id uuid, p_request_id uuid, p_quantity numeric, p_unit public.measurement_unit, p_reason text
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.discard_inventory_batch(p_batch_id, p_request_id, p_quantity, p_unit, p_reason); $$;

create function public.adjust_inventory_batch(
  p_batch_id uuid, p_request_id uuid, p_quantity numeric, p_unit public.measurement_unit
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.adjust_inventory_batch(p_batch_id, p_request_id, p_quantity, p_unit); $$;

create function public.remove_inventory_batch(p_batch_id uuid, p_request_id uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select private.remove_inventory_batch(p_batch_id, p_request_id); $$;

create function public.transfer_inventory_batch(
  p_batch_id uuid, p_request_id uuid, p_location_id uuid, p_quantity numeric, p_unit public.measurement_unit
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.transfer_inventory_batch(p_batch_id, p_request_id, p_location_id, p_quantity, p_unit); $$;

create function public.undo_inventory_movement(p_movement_id uuid, p_request_id uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select private.undo_inventory_movement(p_movement_id, p_request_id); $$;

create function public.update_inventory_batch(
  p_batch_id uuid,
  p_date_type public.batch_date_type,
  p_use_by_date date default null,
  p_purchased_on date default null,
  p_brand text default null,
  p_price numeric default null,
  p_notes text default null
)
returns void language sql security invoker set search_path = ''
as $$
  select private.update_inventory_batch(
    p_batch_id, p_date_type, p_use_by_date, p_purchased_on, p_brand, p_price, p_notes
  );
$$;

create function public.update_product(
  p_product_id uuid,
  p_name text,
  p_category_id uuid,
  p_default_unit public.measurement_unit,
  p_low_stock_quantity numeric default null
)
returns void language sql security invoker set search_path = ''
as $$ select private.update_product(p_product_id, p_name, p_category_id, p_default_unit, p_low_stock_quantity); $$;

create function public.remove_product(p_product_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_product(p_product_id); $$;

create function public.remove_product_category(p_category_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_product_category(p_category_id); $$;

create function public.remove_storage_location(p_location_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_storage_location(p_location_id); $$;

-- The helpers above are left out on purpose: they trust their arguments.
grant execute on function
  private.add_inventory_batch(uuid, uuid, text, uuid, uuid, numeric, public.measurement_unit, public.batch_date_type, date, date, text, numeric, text),
  private.consume_inventory_batch(uuid, uuid, numeric, public.measurement_unit),
  private.discard_inventory_batch(uuid, uuid, numeric, public.measurement_unit, text),
  private.adjust_inventory_batch(uuid, uuid, numeric, public.measurement_unit),
  private.remove_inventory_batch(uuid, uuid),
  private.transfer_inventory_batch(uuid, uuid, uuid, numeric, public.measurement_unit),
  private.undo_inventory_movement(uuid, uuid),
  private.update_inventory_batch(uuid, public.batch_date_type, date, date, text, numeric, text),
  private.update_product(uuid, text, uuid, public.measurement_unit, numeric),
  private.remove_product(uuid),
  private.remove_product_category(uuid),
  private.remove_storage_location(uuid),
  public.add_inventory_batch(uuid, uuid, text, uuid, numeric, public.measurement_unit, uuid, public.batch_date_type, date, date, text, numeric, text),
  public.consume_inventory_batch(uuid, uuid, numeric, public.measurement_unit),
  public.discard_inventory_batch(uuid, uuid, numeric, public.measurement_unit, text),
  public.adjust_inventory_batch(uuid, uuid, numeric, public.measurement_unit),
  public.remove_inventory_batch(uuid, uuid),
  public.transfer_inventory_batch(uuid, uuid, uuid, numeric, public.measurement_unit),
  public.undo_inventory_movement(uuid, uuid),
  public.update_inventory_batch(uuid, public.batch_date_type, date, date, text, numeric, text),
  public.update_product(uuid, text, uuid, public.measurement_unit, numeric),
  public.remove_product(uuid),
  public.remove_product_category(uuid),
  public.remove_storage_location(uuid)
to authenticated;
