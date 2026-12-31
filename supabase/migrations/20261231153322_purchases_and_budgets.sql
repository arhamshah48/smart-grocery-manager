-- Purchases from anywhere, what the household spends, and its budget.
--
-- A purchase can come from a receipt, from putting a shopping list away, or from someone typing
-- it in. It is always one row, so nothing is counted twice, and every figure about spending is
-- added up from these rows. Using food up is a movement in the inventory and never touches them.

create type public.purchase_source as enum ('receipt', 'shopping_list', 'manual');
create type public.payment_method as enum ('cash', 'debit', 'credit', 'gift_card', 'other');

-- Until now every purchase came from a receipt.
alter table public.purchases add column source public.purchase_source not null default 'receipt';
alter table public.purchases alter column source drop default;
alter table public.purchases
  add column payment_method public.payment_method,
  -- Chosen by the app for each thing a person saves, so a retry doesn't save it twice.
  add column request_id uuid,
  add constraint purchases_request_key unique (household_id, request_id);

-- For lines that aren't a product the household keeps, such as paper towels.
alter table public.purchase_items
  add column category_id uuid,
  add constraint purchase_items_category_fkey
    foreign key (household_id, category_id) references public.product_categories (household_id, id)
    on delete set null (category_id),
  add constraint purchase_items_one_category_check check (product_id is null or category_id is null);
create index purchase_items_category_idx on public.purchase_items (household_id, category_id);

-- A budget holds from its month until the next row. An empty amount means there is none any more.
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  starts_on date not null constraint budgets_starts_on_check check (extract(day from starts_on) = 1),
  amount numeric(12, 2) constraint budgets_amount_check check (amount > 0),
  currency_code text not null constraint budgets_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_month_key unique (household_id, starts_on)
);
create index budgets_created_by_idx on public.budgets (created_by);
create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function private.set_updated_at();

alter table public.budgets enable row level security;
revoke all on table public.budgets from anon, authenticated;
grant select on table public.budgets to authenticated;
create policy "People who may see money see budgets"
  on public.budgets for select
  to authenticated
  using (household_id in (select private.my_money_household_ids()));

-- Reading ----------------------------------------------------------------------------------
--
-- All of these run with the reader's own access, so anyone who may not see money gets nothing.

create type public.expense_kind as enum ('category', 'unsorted', 'tax', 'discount');

-- Each purchase, split by what the money was for. The parts always add up to its total: whatever
-- the lines don't explain is "unsorted". A view rather than a table, so moving a product to
-- another category corrects the reports too.
create view public.expenses
with (security_invoker = true)
as
select
  x.household_id,
  x.id as purchase_id,
  x.purchased_on as spent_on,
  date_trunc('month', x.purchased_on)::date as month,
  x.store_name,
  x.currency_code,
  part.kind,
  part.category_id,
  part.amount
from public.purchases as x
cross join lateral (
  select coalesce(sum(i.line_total), 0) as amount
  from public.purchase_items as i
  where i.household_id = x.household_id and i.purchase_id = x.id
) as lines
cross join lateral (
  -- Where prices include tax, the lines already explain the total, and the tax is only a note.
  select case when lines.amount - x.discount_total = x.total then 0 else x.tax_total end as amount
) as tax
cross join lateral (
  select
    (case when s.category_id is null then 'unsorted' else 'category' end)::public.expense_kind as kind,
    s.category_id,
    s.amount
  from (
    select coalesce(p.category_id, i.category_id) as category_id, sum(i.line_total) as amount
    from public.purchase_items as i
    left join public.products as p on p.household_id = i.household_id and p.id = i.product_id
    where i.household_id = x.household_id and i.purchase_id = x.id
    group by 1
  ) as s
  union all
  select 'tax', null, tax.amount
  union all
  select 'discount', null, -x.discount_total
  union all
  select 'unsorted', null, x.total - lines.amount + x.discount_total - tax.amount
) as part
where part.amount <> 0;

create view public.monthly_spending
with (security_invoker = true)
as
select
  x.household_id,
  date_trunc('month', x.purchased_on)::date as month,
  x.currency_code,
  sum(x.total) as amount,
  count(*)::integer as purchase_count
from public.purchases as x
group by 1, 2, 3;

create view public.monthly_category_spending
with (security_invoker = true)
as
select
  e.household_id,
  e.month,
  e.currency_code,
  e.kind,
  e.category_id,
  c.name as category_name,
  sum(e.amount) as amount
from public.expenses as e
left join public.product_categories as c on c.household_id = e.household_id and c.id = e.category_id
group by 1, 2, 3, 4, 5, 6
having sum(e.amount) <> 0;

-- "Maple Market" and "MAPLE MARKET" are one store, written the way it is written most often.
create view public.monthly_store_spending
with (security_invoker = true)
as
select
  x.household_id,
  date_trunc('month', x.purchased_on)::date as month,
  x.currency_code,
  mode() within group (order by x.store_name) as store_name,
  sum(x.total) as amount,
  count(*)::integer as purchase_count
from public.purchases as x
group by 1, 2, 3, lower(x.store_name);

revoke all on table
  public.expenses, public.monthly_spending, public.monthly_category_spending, public.monthly_store_spending
from anon, authenticated;
grant select on table
  public.expenses, public.monthly_spending, public.monthly_category_spending, public.monthly_store_spending
to authenticated;

-- Saving a purchase --------------------------------------------------------------------------

-- The same date and total is probably the same purchase, from another photo or another person.
-- Taking turns means two saved at the same moment are noticed too.
create function private.refuse_duplicate_purchase(
  p_household_id uuid,
  p_purchased_on date,
  p_total numeric,
  p_allow_duplicate boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('purchase:' || p_household_id::text, 0));
  if not coalesce(p_allow_duplicate, false) and exists (
    select 1 from public.purchases as p
    where p.household_id = p_household_id and p.purchased_on = p_purchased_on and p.total = p_total
  ) then
    raise exception 'duplicate_purchase' using errcode = 'P0001';
  end if;
end;
$$;

create function private.start_purchase(
  p_household_id uuid,
  p_source public.purchase_source,
  p_request_id uuid,
  p_store_name text,
  p_purchased_on date,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_payment_method public.payment_method,
  p_allow_duplicate boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase_id uuid;
begin
  perform private.require_money_role(p_household_id, 'member');
  perform private.refuse_duplicate_purchase(p_household_id, p_purchased_on, p_total, p_allow_duplicate);
  insert into public.purchases (
    household_id, source, request_id, store_name, purchased_on, discount_total, taxes, total, payment_method,
    currency_code, created_by
  )
  values (
    p_household_id, p_source, p_request_id, nullif(btrim(p_store_name), ''), p_purchased_on,
    coalesce(p_discount_total, 0), coalesce(p_taxes, '[]'), p_total, p_payment_method,
    (select h.currency_code from public.households as h where h.id = p_household_id), auth.uid()
  )
  returning id into v_purchase_id;
  return v_purchase_id;
end;
$$;

-- What someone decided about each line of a receipt or a shopping list:
--   {"action": "add", ...}     goes into the inventory, and on the purchase if there is one
--   {"action": "keep", ...}    goes on the purchase only
--   {"action": "ignore", ...}  is neither
-- Receipts and lists share this, so both follow the same rules. Returns what became of each line.
create function private.put_away(
  p_household_id uuid,
  p_purchase_id uuid,
  p_purchased_on date,
  p_items jsonb
)
returns table (line_id uuid, line_action text, line_product_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_product public.products;
  v_purchase_item_id uuid;
  v_movement public.inventory_movements;
begin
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
    v_purchase_item_id := null;
    if v_item.action = 'add' then
      perform private.require_location(p_household_id, v_item.location_id);
      v_product := private.find_or_create_product(p_household_id, v_item.name, v_item.category_id, v_item.unit);
    elsif v_item.action = 'keep' then
      -- Knowing the product puts the money in the right category. It makes no new products.
      select * into v_product from public.products as p
      where p.household_id = p_household_id
        and lower(p.name) = lower(btrim(regexp_replace(v_item.name, '\s+', ' ', 'g')));
    elsif v_item.action is distinct from 'ignore' then
      raise exception 'invalid' using errcode = 'P0001';
    end if;

    if p_purchase_id is not null and v_item.action <> 'ignore' then
      insert into public.purchase_items (
        household_id, purchase_id, position, product_id, category_id, description, quantity, unit, line_total
      )
      values (
        p_household_id, p_purchase_id, v_item.position, v_product.id,
        case when v_product.id is null then v_item.category_id end,
        btrim(v_item.name), v_item.quantity, v_item.unit, v_item.line_total
      )
      returning id into v_purchase_item_id;
    end if;

    if v_item.action = 'add' then
      v_movement := private.start_batch(
        v_product, v_item.location_id, v_item.quantity, v_item.unit,
        case when v_item.use_by_date is null then 'none' else v_item.date_type end,
        v_item.use_by_date, p_purchased_on, null, v_item.line_total, null, null
      );
      update public.inventory_batches as b
      set purchase_item_id = v_purchase_item_id
      where b.id = v_movement.batch_id and v_purchase_item_id is not null;
    end if;

    line_id := v_item.item_id;
    line_action := v_item.action;
    line_product_id := v_product.id;
    return next;
  end loop;
end;
$$;

-- A receipt shows that things were bought, so they come off the shopping lists. A ticked item
-- counts when it was ticked around the day of the receipt. One that nobody ticked counts when it
-- was already on the list that day. The review screen says beforehand which lines this affects.
create function private.finish_items_bought(p_household_id uuid, p_purchase_id uuid, p_purchased_on date)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shopping_items as i
  set finished_at = now(),
      trip_id = p_purchase_id,
      purchased_at = coalesce(i.purchased_at, now()),
      purchased_by = case when i.purchased_at is null then auth.uid() else i.purchased_by end
  from public.households as h
  where h.id = p_household_id
    and i.household_id = p_household_id
    and i.finished_at is null
    and exists (
      select 1 from public.purchase_items as l
      where l.household_id = p_household_id
        and l.purchase_id = p_purchase_id
        and (l.product_id = i.product_id or lower(l.description) = lower(i.name))
    )
    and case
      when i.purchased_at is null then (i.created_at at time zone h.timezone)::date <= p_purchased_on
      else abs((i.purchased_at at time zone h.timezone)::date - p_purchased_on) <= 1
    end;
$$;

-- Replaced rather than changed, because it now takes how it was paid.
drop function public.confirm_receipt(uuid, date, numeric, jsonb, text, numeric, jsonb, boolean);
drop function private.confirm_receipt(uuid, text, date, numeric, jsonb, numeric, jsonb, boolean);
create function private.confirm_receipt(
  p_receipt_id uuid,
  p_store_name text,
  p_purchased_on date,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_payment_method public.payment_method,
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
  v_purchase_id uuid;
  v_line record;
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

  v_purchase_id := private.start_purchase(
    v_receipt.household_id, 'receipt', null, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total,
    p_payment_method, p_allow_duplicate
  );
  for v_line in
    select * from private.put_away(v_receipt.household_id, v_purchase_id, p_purchased_on, p_items)
  loop
    update public.receipt_items as i
    set decision = (case v_line.line_action when 'ignore' then 'ignored' else 'accepted' end)::public.receipt_item_decision,
        product_id = v_line.line_product_id
    where i.id = v_line.line_id and i.receipt_id = p_receipt_id;
    if v_line.line_action = 'add' then
      v_added := v_added + 1;
    end if;
  end loop;
  perform private.finish_items_bought(v_receipt.household_id, v_purchase_id, p_purchased_on);

  update public.receipts as r set status = 'completed', purchase_id = v_purchase_id where r.id = p_receipt_id;
  -- One entry for the lot, and no amounts of money, because everyone in the household sees these.
  perform private.log_activity(
    v_receipt.household_id, 'receipt.saved', 'purchase', v_purchase_id,
    jsonb_strip_nulls(jsonb_build_object('store_name', nullif(btrim(p_store_name), ''), 'item_count', v_added))
  );
  return v_purchase_id;
end;
$$;

-- Putting the shopping away: the ticked items go into the inventory and off the list, and what
-- was paid is saved if someone said it. "ignore" puts an item back on the list, unticked. A line
-- without an item is something that was bought without being on the list.
create function private.finish_shopping(
  p_list_id uuid,
  p_request_id uuid,
  p_purchased_on date,
  p_items jsonb,
  p_store_name text,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_payment_method public.payment_method,
  p_allow_duplicate boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists := private.use_shopping_list(p_list_id);
  v_item_ids uuid[];
  v_purchase_id uuid;
  v_line record;
  v_added integer := 0;
  v_finished integer := 0;
begin
  if p_request_id is null
    or p_purchased_on is null
    or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) not between 1 and 200
  then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  select array_agg((t.item ->> 'item_id')::uuid) into v_item_ids
  from jsonb_array_elements(p_items) as t (item)
  where t.item ->> 'item_id' is not null;
  if v_item_ids is null then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  -- A second tap, or a retry after a lost answer.
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  if exists (
    select 1 from public.shopping_items as i
    where i.household_id = v_list.household_id and i.trip_id = p_request_id
  ) then
    return;
  end if;
  perform private.consume_rate_limit('inventory.change', 1000, interval '1 hour');

  -- Someone else, or a receipt, may have dealt with some of these since the page was opened.
  perform 1 from public.shopping_items as i
  where i.household_id = v_list.household_id
    and i.list_id = p_list_id
    and i.finished_at is null
    and i.id = any (v_item_ids)
  for update;
  if (
    select count(*) from public.shopping_items as i
    where i.household_id = v_list.household_id
      and i.list_id = p_list_id
      and i.finished_at is null
      and i.purchased_at is not null
      and i.id = any (v_item_ids)
  ) <> cardinality(v_item_ids) then
    raise exception 'already_put_away' using errcode = 'P0001';
  end if;

  if p_total is not null then
    v_purchase_id := private.start_purchase(
      v_list.household_id, 'shopping_list', p_request_id, p_store_name, p_purchased_on, p_discount_total, p_taxes,
      p_total, p_payment_method, p_allow_duplicate
    );
  end if;
  for v_line in
    select * from private.put_away(v_list.household_id, v_purchase_id, p_purchased_on, p_items)
  loop
    if v_line.line_action = 'ignore' then
      update public.shopping_items as i set purchased_at = null, purchased_by = null where i.id = v_line.line_id;
      continue;
    end if;
    update public.shopping_items as i
    set finished_at = now(),
        trip_id = p_request_id,
        product_id = v_line.line_product_id,
        category_id = case when v_line.line_product_id is null then i.category_id end
    where i.id = v_line.line_id;
    v_finished := v_finished + 1;
    if v_line.line_action = 'add' then
      v_added := v_added + 1;
    end if;
  end loop;

  if v_finished > 0 then
    perform private.log_activity(
      v_list.household_id, 'shopping.finished', 'shopping_list', v_list.id,
      jsonb_build_object('list_name', v_list.name, 'item_count', v_finished, 'added_count', v_added)
    );
  end if;
end;
$$;

-- Lines someone typed: [{"id": …, "name": …, "category_id": …, "line_total": …}]. Lines with an
-- ID are changed, the rest are new, and lines that are missing go.
create function private.write_purchase_items(p_household_id uuid, p_purchase_id uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_old public.purchase_items;
  v_batch_id uuid;
  v_product_id uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  delete from public.purchase_items as i
  where i.household_id = p_household_id
    and i.purchase_id = p_purchase_id
    and i.id not in (
      select (t.item ->> 'id')::uuid from jsonb_array_elements(p_items) as t (item) where t.item ->> 'id' is not null
    );
  -- Out of the way, so the new order can't run into the old one.
  update public.purchase_items as i
  set position = i.position + 1000
  where i.household_id = p_household_id and i.purchase_id = p_purchase_id;

  for v_item in
    select t.position, i.*
    from jsonb_array_elements(p_items) with ordinality as t (item, position)
    cross join lateral jsonb_to_record(t.item) as i (id uuid, name text, category_id uuid, line_total numeric)
    order by t.position
  loop
    v_old := null;
    v_batch_id := null;
    if v_item.id is not null then
      select * into v_old from public.purchase_items as i
      where i.id = v_item.id and i.household_id = p_household_id and i.purchase_id = p_purchase_id;
      if v_old.id is null then
        raise exception 'not_found' using errcode = 'P0001';
      end if;
      select b.id into v_batch_id from public.inventory_batches as b
      where b.household_id = p_household_id and b.purchase_item_id = v_old.id;
    end if;

    if v_batch_id is not null then
      -- The groceries are on a shelf as this product. Only its price can be wrong here, and the
      -- price on the groceries follows, unless someone gave them another one.
      v_product_id := v_old.product_id;
      if exists (
        select 1 from public.inventory_batches as b
        left join public.inventory_batch_prices as m on m.batch_id = b.id
        where b.id = v_batch_id and m.price is not distinct from v_old.line_total
      ) then
        perform private.set_batch_price(p_household_id, v_batch_id, v_item.line_total);
      end if;
    else
      select p.id into v_product_id from public.products as p
      where p.household_id = p_household_id
        and lower(p.name) = lower(btrim(regexp_replace(v_item.name, '\s+', ' ', 'g')));
    end if;

    if v_old.id is null then
      insert into public.purchase_items (
        household_id, purchase_id, position, product_id, category_id, description, line_total
      )
      values (
        p_household_id, p_purchase_id, v_item.position, v_product_id,
        case when v_product_id is null then v_item.category_id end, btrim(v_item.name), v_item.line_total
      );
    else
      update public.purchase_items as i
      set position = v_item.position,
          product_id = v_product_id,
          category_id = case when v_product_id is null then v_item.category_id end,
          description = btrim(v_item.name),
          line_total = v_item.line_total
      where i.id = v_old.id;
    end if;
  end loop;
end;
$$;

create function private.record_purchase(
  p_household_id uuid,
  p_request_id uuid,
  p_store_name text,
  p_purchased_on date,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_payment_method public.payment_method,
  p_items jsonb,
  p_allow_duplicate boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase_id uuid;
begin
  perform private.require_money_role(p_household_id, 'member');
  if p_request_id is null then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select p.id into v_purchase_id from public.purchases as p
  where p.household_id = p_household_id and p.request_id = p_request_id;
  if v_purchase_id is not null then
    return v_purchase_id;
  end if;

  perform private.consume_rate_limit('purchase.record', 200, interval '1 hour');
  v_purchase_id := private.start_purchase(
    p_household_id, 'manual', p_request_id, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total,
    p_payment_method, p_allow_duplicate
  );
  perform private.write_purchase_items(p_household_id, v_purchase_id, p_items);
  perform private.log_activity(
    p_household_id, 'purchase.recorded', 'purchase', v_purchase_id,
    jsonb_strip_nulls(jsonb_build_object('store_name', nullif(btrim(p_store_name), '')))
  );
  return v_purchase_id;
end;
$$;

create function private.lock_purchase(p_purchase_id uuid)
returns public.purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.purchases;
begin
  perform private.require_money_role(
    (select p.household_id from public.purchases as p where p.id = p_purchase_id), 'member'
  );
  select * into v_purchase from public.purchases as p where p.id = p_purchase_id for update;
  if v_purchase.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_purchase;
end;
$$;

create function private.update_purchase(
  p_purchase_id uuid,
  p_store_name text,
  p_purchased_on date,
  p_discount_total numeric,
  p_taxes jsonb,
  p_total numeric,
  p_payment_method public.payment_method,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.purchases := private.lock_purchase(p_purchase_id);
begin
  perform private.consume_rate_limit('purchase.record', 200, interval '1 hour');
  update public.purchases as p
  set store_name = nullif(btrim(p_store_name), ''),
      purchased_on = p_purchased_on,
      discount_total = coalesce(p_discount_total, 0),
      taxes = coalesce(p_taxes, '[]'),
      total = p_total,
      payment_method = p_payment_method
  where p.id = p_purchase_id;
  perform private.write_purchase_items(v_purchase.household_id, p_purchase_id, p_items);
  perform private.log_activity(
    v_purchase.household_id, 'purchase.updated', 'purchase', p_purchase_id,
    jsonb_strip_nulls(jsonb_build_object('store_name', nullif(btrim(p_store_name), '')))
  );
end;
$$;

-- The groceries stay. A receipt goes first, together with its photo, or it would point nowhere.
create function private.delete_purchase(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.purchases := private.lock_purchase(p_purchase_id);
begin
  if v_purchase.created_by is distinct from auth.uid() then
    perform private.require_role(v_purchase.household_id, 'administrator');
  end if;
  if exists (
    select 1 from public.receipts as r
    where r.household_id = v_purchase.household_id and r.purchase_id = p_purchase_id
  ) then
    raise exception 'receipt_remains' using errcode = 'P0001';
  end if;
  delete from public.purchases as p where p.id = p_purchase_id;
  perform private.log_activity(
    v_purchase.household_id, 'purchase.removed', 'purchase', p_purchase_id,
    jsonb_strip_nulls(jsonb_build_object('store_name', v_purchase.store_name))
  );
end;
$$;

-- Budgets ------------------------------------------------------------------------------------

-- From this month on, where the household lives. Earlier months keep the budget they had.
create function private.set_budget(p_household_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household public.households;
begin
  perform private.require_money_role(p_household_id, 'administrator');
  select * into v_household from public.households as h where h.id = p_household_id;
  insert into public.budgets as b (household_id, starts_on, amount, currency_code, created_by)
  values (
    p_household_id, date_trunc('month', now() at time zone v_household.timezone)::date, p_amount,
    v_household.currency_code, auth.uid()
  )
  on conflict (household_id, starts_on) do update
    set amount = excluded.amount, currency_code = excluded.currency_code, created_by = excluded.created_by;
  perform private.log_activity(p_household_id, 'budget.changed', 'budget', null);
end;
$$;

-- What the API calls --------------------------------------------------------------------------

create function public.confirm_receipt(
  p_receipt_id uuid,
  p_purchased_on date,
  p_total numeric,
  p_items jsonb,
  p_store_name text default null,
  p_discount_total numeric default 0,
  p_taxes jsonb default '[]',
  p_payment_method public.payment_method default null,
  p_allow_duplicate boolean default false
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.confirm_receipt(
    p_receipt_id, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total, p_payment_method, p_items,
    p_allow_duplicate
  );
$$;

create function public.finish_shopping(
  p_list_id uuid,
  p_request_id uuid,
  p_purchased_on date,
  p_items jsonb,
  p_store_name text default null,
  p_discount_total numeric default 0,
  p_taxes jsonb default '[]',
  p_total numeric default null,
  p_payment_method public.payment_method default null,
  p_allow_duplicate boolean default false
)
returns void language sql security invoker set search_path = ''
as $$
  select private.finish_shopping(
    p_list_id, p_request_id, p_purchased_on, p_items, p_store_name, p_discount_total, p_taxes, p_total,
    p_payment_method, p_allow_duplicate
  );
$$;

create function public.record_purchase(
  p_household_id uuid,
  p_request_id uuid,
  p_purchased_on date,
  p_total numeric,
  p_store_name text default null,
  p_discount_total numeric default 0,
  p_taxes jsonb default '[]',
  p_payment_method public.payment_method default null,
  p_items jsonb default '[]',
  p_allow_duplicate boolean default false
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.record_purchase(
    p_household_id, p_request_id, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total,
    p_payment_method, p_items, p_allow_duplicate
  );
$$;

create function public.update_purchase(
  p_purchase_id uuid,
  p_purchased_on date,
  p_total numeric,
  p_items jsonb,
  p_store_name text default null,
  p_discount_total numeric default 0,
  p_taxes jsonb default '[]',
  p_payment_method public.payment_method default null
)
returns void language sql security invoker set search_path = ''
as $$
  select private.update_purchase(
    p_purchase_id, p_store_name, p_purchased_on, p_discount_total, p_taxes, p_total, p_payment_method, p_items
  );
$$;

create function public.delete_purchase(p_purchase_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_purchase(p_purchase_id); $$;

create function public.set_budget(p_household_id uuid, p_amount numeric default null)
returns void language sql security invoker set search_path = ''
as $$ select private.set_budget(p_household_id, p_amount); $$;

grant execute on function
  private.confirm_receipt(uuid, text, date, numeric, jsonb, numeric, public.payment_method, jsonb, boolean),
  public.confirm_receipt(uuid, date, numeric, jsonb, text, numeric, jsonb, public.payment_method, boolean),
  private.finish_shopping(
    uuid, uuid, date, jsonb, text, numeric, jsonb, numeric, public.payment_method, boolean
  ),
  private.record_purchase(
    uuid, uuid, text, date, numeric, jsonb, numeric, public.payment_method, jsonb, boolean
  ),
  private.update_purchase(uuid, text, date, numeric, jsonb, numeric, public.payment_method, jsonb),
  private.delete_purchase(uuid),
  private.set_budget(uuid, numeric),
  public.finish_shopping(
    uuid, uuid, date, jsonb, text, numeric, jsonb, numeric, public.payment_method, boolean
  ),
  public.record_purchase(
    uuid, uuid, date, numeric, text, numeric, jsonb, public.payment_method, jsonb, boolean
  ),
  public.update_purchase(uuid, date, numeric, jsonb, text, numeric, jsonb, public.payment_method),
  public.delete_purchase(uuid),
  public.set_budget(uuid, numeric)
to authenticated;
