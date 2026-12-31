-- Receipts, and the purchases they become.
--
-- A receipt is what was photographed and what a computer made of it. A purchase is what someone
-- in the household said was true. Only confirm_receipt turns one into the other, and it does
-- everything at once: the purchase, its lines, and the groceries.
--
-- Receipts and purchases show what a household spends, and a photo can show part of a card
-- number, so viewers can't see them. Phase 4 lets each household choose.

create type public.receipt_status as enum ('uploaded', 'processing', 'review_required', 'completed', 'failed');
-- pending: nobody has decided. accepted: it is part of the purchase. ignored: it wasn't an item.
create type public.receipt_item_decision as enum ('pending', 'accepted', 'ignored');

-- Checks a list such as [{"label": "HST", "amount": 1.30}].
create function private.is_valid_taxes(p_taxes jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_taxes) <> 'array' then false else
    jsonb_array_length(p_taxes) <= 6
    and not exists (
      select 1 from jsonb_array_elements(p_taxes) as t (tax)
      where jsonb_typeof(t.tax) <> 'object'
        or jsonb_typeof(t.tax -> 'label') is distinct from 'string'
        or char_length(t.tax ->> 'label') not between 1 and 20
        or jsonb_typeof(t.tax -> 'amount') is distinct from 'number'
        or (t.tax -> 'amount')::numeric not between 0 and 99999999
        or (t.tax -> 'amount')::numeric <> round((t.tax -> 'amount')::numeric, 2)
    )
  end;
$$;

create function private.sum_taxes(p_taxes jsonb)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum((t.tax -> 'amount')::numeric), 0) from jsonb_array_elements(p_taxes) as t (tax);
$$;

-- Tables ---------------------------------------------------------------------------------

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  store_name text
    constraint purchases_store_name_check check (store_name = btrim(store_name) and char_length(store_name) between 1 and 80),
  purchased_on date not null
    constraint purchases_purchased_on_check check (purchased_on between '2000-01-01' and '2199-12-31'),
  -- Positive: how much came off.
  discount_total numeric(12, 2) not null default 0 constraint purchases_discount_total_check check (discount_total >= 0),
  -- Each tax as the receipt names it, because which ones apply depends on where you live.
  taxes jsonb not null default '[]' constraint purchases_taxes_check check (private.is_valid_taxes(taxes)),
  tax_total numeric(12, 2) not null generated always as (private.sum_taxes(taxes)) stored,
  total numeric(12, 2) not null constraint purchases_total_check check (total >= 0),
  currency_code text not null constraint purchases_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchases_household_id_key unique (household_id, id)
);
create index purchases_date_idx on public.purchases (household_id, purchased_on desc);
create index purchases_created_by_idx on public.purchases (created_by);

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  purchase_id uuid not null,
  position smallint not null constraint purchase_items_position_check check (position > 0),
  -- Empty for things nobody keeps track of, such as a bag or a deposit.
  product_id uuid,
  description text not null
    constraint purchase_items_description_check check (description = btrim(description) and char_length(description) between 1 and 80),
  quantity numeric(12, 3) constraint purchase_items_quantity_check check (quantity > 0),
  unit public.measurement_unit,
  -- Before tax, for the whole line.
  line_total numeric(12, 2) constraint purchase_items_line_total_check check (line_total >= 0),
  created_at timestamptz not null default now(),
  constraint purchase_items_household_id_key unique (household_id, id),
  constraint purchase_items_position_key unique (purchase_id, position),
  constraint purchase_items_purchase_fkey
    foreign key (household_id, purchase_id) references public.purchases (household_id, id) on delete cascade,
  constraint purchase_items_product_fkey
    foreign key (household_id, product_id) references public.products (household_id, id),
  constraint purchase_items_amount_check check ((quantity is null) = (unit is null))
);
create index purchase_items_purchase_idx on public.purchase_items (household_id, purchase_id);
create index purchase_items_product_idx on public.purchase_items (household_id, product_id);

-- Unique, so one line of a receipt can't put two batches on the shelf.
alter table public.inventory_batches
  add column purchase_item_id uuid,
  add constraint inventory_batches_purchase_item_key unique (household_id, purchase_item_id),
  add constraint inventory_batches_purchase_item_fkey
    foreign key (household_id, purchase_item_id) references public.purchase_items (household_id, id)
    on delete set null (purchase_item_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  status public.receipt_status not null default 'uploaded',
  failure_reason text
    constraint receipts_failure_reason_check check (failure_reason in ('unreadable', 'file_missing', 'reader_failed')),
  file_path text generated always as (
    household_id::text || '/' || id::text || case file_type when 'application/pdf' then '.pdf' else '.jpg' end
  ) stored,
  -- Photos are always saved again as JPEG, whatever arrived.
  file_type text not null constraint receipts_file_type_check check (file_type in ('image/jpeg', 'application/pdf')),
  file_size integer not null constraint receipts_file_size_check check (file_size between 1 and 5242880),
  -- SHA-256 of the file as it arrived.
  content_hash text not null constraint receipts_content_hash_check check (content_hash ~ '^[0-9a-f]{64}$'),
  -- Names one attempt at reading it, so an attempt that was given up on can't save its answer.
  reading_id uuid,
  reading_started_at timestamptz,
  store_name text constraint receipts_store_name_check check (char_length(store_name) between 1 and 80),
  purchased_on date,
  discount_total numeric(12, 2) constraint receipts_discount_total_check check (discount_total >= 0),
  taxes jsonb not null default '[]' constraint receipts_taxes_check check (private.is_valid_taxes(taxes)),
  total numeric(12, 2) constraint receipts_total_check check (total >= 0),
  purchase_id uuid,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint receipts_household_id_key unique (household_id, id),
  -- The same file is the same receipt.
  constraint receipts_content_hash_key unique (household_id, content_hash),
  constraint receipts_purchase_key unique (household_id, purchase_id),
  constraint receipts_purchase_fkey
    foreign key (household_id, purchase_id) references public.purchases (household_id, id) on delete cascade,
  constraint receipts_completed_check check ((status = 'completed') = (purchase_id is not null)),
  constraint receipts_processing_check check (status <> 'processing' or (reading_id is not null and reading_started_at is not null)),
  constraint receipts_failed_check check ((status = 'failed') = (failure_reason is not null))
);
create index receipts_created_at_idx on public.receipts (household_id, created_at desc);
create unique index receipts_file_path_key on public.receipts (file_path);
create index receipts_uploaded_by_idx on public.receipts (uploaded_by);

-- The lines as they were read. Kept afterwards, because they are how the app learns that
-- "MLK 2% 4L" on this household's receipts means Milk.
create table public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  receipt_id uuid not null,
  position smallint not null constraint receipt_items_position_check check (position > 0),
  raw_text text not null constraint receipt_items_raw_text_check check (char_length(raw_text) between 1 and 200),
  name text not null constraint receipt_items_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  quantity numeric(12, 3) not null constraint receipt_items_quantity_check check (quantity > 0),
  unit public.measurement_unit not null,
  line_total numeric(12, 2) constraint receipt_items_line_total_check check (line_total >= 0),
  -- The reader wasn't sure, so someone has to look at it.
  is_uncertain boolean not null,
  -- A deposit or a bag rather than groceries.
  is_charge boolean not null,
  decision public.receipt_item_decision not null default 'pending',
  product_id uuid,
  created_at timestamptz not null default now(),
  constraint receipt_items_household_id_key unique (household_id, id),
  constraint receipt_items_position_key unique (receipt_id, position),
  constraint receipt_items_receipt_fkey
    foreign key (household_id, receipt_id) references public.receipts (household_id, id) on delete cascade,
  constraint receipt_items_product_fkey
    foreign key (household_id, product_id) references public.products (household_id, id)
);
create index receipt_items_receipt_idx on public.receipt_items (household_id, receipt_id);
create index receipt_items_product_idx on public.receipt_items (household_id, product_id);
-- Finds what the same words meant last time.
create index receipt_items_name_idx on public.receipt_items (household_id, name) where decision = 'accepted';

create trigger purchases_set_updated_at
  before update on public.purchases
  for each row execute function private.set_updated_at();
create trigger receipts_set_updated_at
  before update on public.receipts
  for each row execute function private.set_updated_at();

-- Access ---------------------------------------------------------------------------------

alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;

revoke all on table public.purchases, public.purchase_items, public.receipts, public.receipt_items
from anon, authenticated;
-- As with the inventory, only the functions below can write.
grant select on table public.purchases, public.purchase_items, public.receipts, public.receipt_items
to authenticated;

create policy "Members who can change groceries see purchases"
  on public.purchases for select
  to authenticated
  using (household_id in (select private.my_household_ids('member')));
create policy "Members who can change groceries see purchase lines"
  on public.purchase_items for select
  to authenticated
  using (household_id in (select private.my_household_ids('member')));
create policy "Members who can change groceries see receipts"
  on public.receipts for select
  to authenticated
  using (household_id in (select private.my_household_ids('member')));
create policy "Members who can change groceries see receipt lines"
  on public.receipt_items for select
  to authenticated
  using (household_id in (select private.my_household_ids('member')));

-- The files --------------------------------------------------------------------------------
--
-- Private bucket. A file can only go where a receipt is already waiting for it, so the limits
-- on receipts also limit files, and nobody can use the bucket for anything else.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'application/pdf']);

create policy "People upload the receipt they just added"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.receipts as r
      where r.file_path = objects.name and r.status = 'uploaded' and r.uploaded_by = (select auth.uid())
    )
  );
-- The subqueries run as the reader, so the policies on receipts decide which files match.
create policy "Members who can change groceries see receipt files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and exists (select 1 from public.receipts as r where r.file_path = objects.name)
  );
create policy "People delete the receipts they may delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.receipts as r
      where r.file_path = objects.name
        and (
          r.uploaded_by = (select auth.uid())
          or r.household_id in (select private.my_household_ids('administrator'))
        )
    )
  );

-- Without its receipt nobody could see or delete a file, so the file has to go first. This also
-- covers deleting a whole household.
create function private.refuse_to_leave_file_behind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from storage.objects as o where o.bucket_id = 'receipts' and o.name = old.file_path) then
    raise exception 'files_remain' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger receipts_file_goes_first
  before delete on public.receipts
  for each row execute function private.refuse_to_leave_file_behind();

-- From a file to something to review ---------------------------------------------------------

create function private.add_receipt(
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
  perform private.require_role(p_household_id, 'member');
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

create function private.lock_receipt(p_receipt_id uuid)
returns public.receipts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts;
begin
  perform private.require_role(
    (select r.household_id from public.receipts as r where r.id = p_receipt_id), 'member'
  );
  select * into v_receipt from public.receipts as r where r.id = p_receipt_id for update;
  if v_receipt.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_receipt;
end;
$$;

-- Claims a receipt for one attempt. An attempt that hasn't finished after two minutes is taken
-- to have died with its server, and can be replaced.
create function private.start_receipt_reading(p_receipt_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts := private.lock_receipt(p_receipt_id);
  v_reading_id uuid := gen_random_uuid();
begin
  if v_receipt.status in ('review_required', 'completed')
    or (v_receipt.status = 'processing' and v_receipt.reading_started_at > now() - interval '2 minutes')
  then
    raise exception 'receipt_not_waiting' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('receipt.read', 60, interval '1 hour');
  update public.receipts as r
  set status = 'processing', failure_reason = null, reading_id = v_reading_id, reading_started_at = now()
  where r.id = p_receipt_id;
  return v_reading_id;
end;
$$;

create function private.lock_reading(p_receipt_id uuid, p_reading_id uuid)
returns public.receipts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts := private.lock_receipt(p_receipt_id);
begin
  if v_receipt.status <> 'processing' or v_receipt.reading_id is distinct from p_reading_id then
    raise exception 'receipt_not_waiting' using errcode = 'P0001';
  end if;
  return v_receipt;
end;
$$;

create function private.fail_receipt_reading(p_receipt_id uuid, p_reading_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_reading(p_receipt_id, p_reading_id);
  update public.receipts as r set status = 'failed', failure_reason = p_reason where r.id = p_receipt_id;
end;
$$;

-- Keeps what was read, for someone to check. Nothing here touches the inventory.
create function private.save_receipt_reading(
  p_receipt_id uuid,
  p_reading_id uuid,
  p_store_name text,
  p_purchased_on date,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts := private.lock_reading(p_receipt_id, p_reading_id);
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  insert into public.receipt_items (
    household_id, receipt_id, position, raw_text, name, quantity, unit, line_total, is_uncertain, is_charge
  )
  select
    v_receipt.household_id, p_receipt_id, t.position, i.raw_text, i.name, i.quantity, i.unit, i.line_total,
    i.is_uncertain, i.is_charge
  from jsonb_array_elements(p_items) with ordinality as t (item, position)
  cross join lateral jsonb_to_record(t.item) as i (
    raw_text text, name text, quantity numeric, unit public.measurement_unit, line_total numeric,
    is_uncertain boolean, is_charge boolean
  );
  update public.receipts as r
  set status = 'review_required',
      store_name = p_store_name,
      purchased_on = p_purchased_on,
      discount_total = p_discount_total,
      taxes = p_taxes,
      total = p_total
  where r.id = p_receipt_id;
end;
$$;

-- From a reviewed receipt to a purchase ------------------------------------------------------
--
-- Each item is one of these:
--   {"action": "add", ...}     goes on the purchase and into the inventory
--   {"action": "keep", ...}    goes on the purchase only
--   {"action": "ignore", ...}  was never an item
create function private.confirm_receipt(
  p_receipt_id uuid,
  p_store_name text,
  p_purchased_on date,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_items jsonb,
  p_allow_duplicate boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts := private.lock_receipt(p_receipt_id);
  v_household_id uuid := v_receipt.household_id;
  v_store_name text := nullif(btrim(p_store_name), '');
  v_purchase_id uuid;
  v_purchase_item_id uuid;
  v_product public.products;
  v_movement public.inventory_movements;
  v_item record;
  v_added integer := 0;
begin
  -- A second tap, or a retry after a lost answer.
  if v_receipt.status = 'completed' then
    return v_receipt.purchase_id;
  end if;
  if v_receipt.status <> 'review_required' then
    raise exception 'receipt_not_waiting' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  -- Every line that was read needs an answer.
  if exists (
    select 1 from public.receipt_items as i
    where i.receipt_id = p_receipt_id
      and not exists (
        select 1 from jsonb_array_elements(p_items) as t (item) where t.item ->> 'item_id' = i.id::text
      )
  ) then
    raise exception 'receipt_lines_undecided' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('inventory.change', 1000, interval '1 hour');

  -- A second photo of the same receipt is a different file, so compare what it says. Taking
  -- turns means two photos confirmed at the same moment are noticed too.
  perform pg_advisory_xact_lock(hashtextextended('purchase:' || v_household_id::text, 0));
  if not coalesce(p_allow_duplicate, false) and exists (
    select 1 from public.purchases as p
    where p.household_id = v_household_id and p.purchased_on = p_purchased_on and p.total = p_total
  ) then
    raise exception 'duplicate_purchase' using errcode = 'P0001';
  end if;

  insert into public.purchases (
    household_id, store_name, purchased_on, discount_total, taxes, total, currency_code, created_by
  )
  values (
    v_household_id, v_store_name, p_purchased_on, coalesce(p_discount_total, 0), coalesce(p_taxes, '[]'), p_total,
    (select h.currency_code from public.households as h where h.id = v_household_id), auth.uid()
  )
  returning id into v_purchase_id;

  for v_item in
    select t.position, i.*
    from jsonb_array_elements(p_items) with ordinality as t (item, position)
    cross join lateral jsonb_to_record(t.item) as i (
      action text, item_id uuid, name text, category_id uuid, quantity numeric, unit public.measurement_unit,
      location_id uuid, date_type public.batch_date_type, use_by_date date, line_total numeric
    )
    order by t.position
  loop
    v_product := null;
    if v_item.action = 'ignore' then
      update public.receipt_items as i
      set decision = 'ignored'
      where i.id = v_item.item_id and i.receipt_id = p_receipt_id;
      continue;
    elsif v_item.action = 'add' then
      perform private.require_location(v_household_id, v_item.location_id);
      v_product := private.find_or_create_product(v_household_id, v_item.name, v_item.category_id, v_item.unit);
    elsif v_item.action is distinct from 'keep' then
      raise exception 'invalid' using errcode = 'P0001';
    end if;

    insert into public.purchase_items (
      household_id, purchase_id, position, product_id, description, quantity, unit, line_total
    )
    values (
      v_household_id, v_purchase_id, v_item.position, v_product.id, btrim(v_item.name), v_item.quantity,
      v_item.unit, v_item.line_total
    )
    returning id into v_purchase_item_id;

    if v_item.action = 'add' then
      v_movement := private.start_batch(
        v_product, v_item.location_id, v_item.quantity, v_item.unit,
        case when v_item.use_by_date is null then 'none' else v_item.date_type end,
        v_item.use_by_date, p_purchased_on, null, v_item.line_total, null, null
      );
      update public.inventory_batches as b
      set purchase_item_id = v_purchase_item_id
      where b.id = v_movement.batch_id;
      v_added := v_added + 1;
    end if;

    update public.receipt_items as i
    set decision = 'accepted', product_id = v_product.id
    where i.id = v_item.item_id and i.receipt_id = p_receipt_id;
  end loop;

  update public.receipts as r set status = 'completed', purchase_id = v_purchase_id where r.id = p_receipt_id;
  -- One entry for the lot, and no amounts of money, because everyone in the household sees these.
  perform private.log_activity(
    v_household_id, 'receipt.saved', 'purchase', v_purchase_id,
    jsonb_strip_nulls(jsonb_build_object('store_name', v_store_name, 'item_count', v_added))
  );
  return v_purchase_id;
end;
$$;

-- Takes away the photo and what was read from it. A purchase that was saved stays.
create function private.delete_receipt(p_receipt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.receipts := private.lock_receipt(p_receipt_id);
begin
  if v_receipt.uploaded_by is distinct from auth.uid() then
    perform private.require_role(v_receipt.household_id, 'administrator');
  end if;
  delete from public.receipts as r where r.id = p_receipt_id;
end;
$$;

-- What the API calls --------------------------------------------------------------------------

create function public.add_receipt(p_household_id uuid, p_content_hash text, p_file_type text, p_file_size integer)
returns public.receipts language sql security invoker set search_path = ''
as $$ select private.add_receipt(p_household_id, p_content_hash, p_file_type, p_file_size); $$;

create function public.start_receipt_reading(p_receipt_id uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select private.start_receipt_reading(p_receipt_id); $$;

create function public.fail_receipt_reading(p_receipt_id uuid, p_reading_id uuid, p_reason text)
returns void language sql security invoker set search_path = ''
as $$ select private.fail_receipt_reading(p_receipt_id, p_reading_id, p_reason); $$;

create function public.save_receipt_reading(
  p_receipt_id uuid,
  p_reading_id uuid,
  p_items jsonb,
  p_store_name text default null,
  p_purchased_on date default null,
  p_discount_total numeric default null,
  p_taxes jsonb default '[]',
  p_total numeric default null
)
returns void language sql security invoker set search_path = ''
as $$
  select private.save_receipt_reading(
    p_receipt_id, p_reading_id, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total, p_items
  );
$$;

create function public.confirm_receipt(
  p_receipt_id uuid,
  p_purchased_on date,
  p_total numeric,
  p_items jsonb,
  p_store_name text default null,
  p_discount_total numeric default 0,
  p_taxes jsonb default '[]',
  p_allow_duplicate boolean default false
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.confirm_receipt(
    p_receipt_id, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total, p_items, p_allow_duplicate
  );
$$;

create function public.delete_receipt(p_receipt_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_receipt(p_receipt_id); $$;

grant execute on function
  private.add_receipt(uuid, text, text, integer),
  private.start_receipt_reading(uuid),
  private.fail_receipt_reading(uuid, uuid, text),
  private.save_receipt_reading(uuid, uuid, text, date, numeric, jsonb, numeric, jsonb),
  private.confirm_receipt(uuid, text, date, numeric, jsonb, numeric, jsonb, boolean),
  private.delete_receipt(uuid),
  public.add_receipt(uuid, text, text, integer),
  public.start_receipt_reading(uuid),
  public.fail_receipt_reading(uuid, uuid, text),
  public.save_receipt_reading(uuid, uuid, jsonb, text, date, numeric, jsonb, numeric),
  public.confirm_receipt(uuid, date, numeric, jsonb, text, numeric, jsonb, boolean),
  public.delete_receipt(uuid)
to authenticated;
