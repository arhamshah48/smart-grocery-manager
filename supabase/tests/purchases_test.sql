-- Purchases, budgets and reports: nothing counted twice, and every report adds up.
begin;
create extension if not exists pgtap with schema extensions;
-- Functions are private by default in this project, so let the tested roles call the assertions.
do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select d.objid::regprocedure
    from pg_depend as d
    join pg_extension as e on e.oid = d.refobjid
    where e.extname = 'pgtap' and d.classid = 'pg_proc'::regclass and d.deptype = 'e'
  loop
    execute format('grant execute on function %s to anon, authenticated', v_function);
  end loop;
end;
$$;

-- Runs the statements that follow as this user, exactly as the Data API would.
create function pg_temp.act_as(p_user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
grant execute on function pg_temp.act_as(uuid) to public;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('11111111-0000-4000-8000-000000000001', 'owner@test.example', now(), '{"display_name": "Olive Owner"}'),
  ('11111111-0000-4000-8000-000000000002', 'admin@test.example', now(), '{"display_name": "Ada Admin"}'),
  ('11111111-0000-4000-8000-000000000003', 'member@test.example', now(), '{"display_name": "Mo Member"}'),
  ('11111111-0000-4000-8000-000000000004', 'viewer@test.example', now(), '{"display_name": "Vic Viewer"}'),
  ('11111111-0000-4000-8000-000000000009', 'stranger@test.example', now(), '{"display_name": "Sky Stranger"}');
insert into public.households (id, name, country_code, currency_code, locale, timezone) values
  ('22222222-0000-4000-8000-000000000001', 'Home', 'CA', 'CAD', 'en-CA', 'America/Toronto'),
  ('22222222-0000-4000-8000-000000000009', 'Elsewhere', 'CA', 'CAD', 'en-CA', 'America/Vancouver');
insert into public.household_preferences (household_id, measurement_system, week_starts_on) values
  ('22222222-0000-4000-8000-000000000001', 'metric', 0),
  ('22222222-0000-4000-8000-000000000009', 'metric', 1);
insert into public.household_members (household_id, user_id, role) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'owner'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002', 'administrator'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'member'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 'viewer'),
  ('22222222-0000-4000-8000-000000000009', '11111111-0000-4000-8000-000000000009', 'owner');

-- Shorthand for the two households' places and categories, and for finding what was made.
create function pg_temp.place(p_key text, p_household text default '1') returns uuid language sql security definer as $$
  select id from public.storage_locations
  where key = p_key and household_id = ('22222222-0000-4000-8000-00000000000' || p_household)::uuid;
$$;
create function pg_temp.category(p_key text, p_household text default '1') returns uuid language sql security definer as $$
  select id from public.product_categories
  where key = p_key and household_id = ('22222222-0000-4000-8000-00000000000' || p_household)::uuid;
$$;
create function pg_temp.product(p_name text) returns uuid language sql security definer as $$
  select id from public.products
  where name = p_name and household_id = '22222222-0000-4000-8000-000000000001';
$$;
create function pg_temp.batch(p_movement uuid) returns uuid language sql security definer as $$
  select batch_id from public.inventory_movements where id = p_movement;
$$;
create function pg_temp.amount(p_batch uuid) returns numeric language sql security definer as $$
  select quantity from public.inventory_batches where id = p_batch;
$$;
create temporary table remembered (name text primary key, id uuid);
grant all on remembered to authenticated;
create function pg_temp.the(p_name text) returns uuid language sql as $$ select id from remembered where name = p_name $$;
grant execute on function
  pg_temp.place(text, text), pg_temp.category(text, text), pg_temp.product(text), pg_temp.batch(uuid), pg_temp.amount(uuid),
  pg_temp.the(text)
to public;


create function pg_temp.items(p_purchase uuid) returns text language sql security definer as $$
  select string_agg(description || ' ' || coalesce(line_total::text, '-'), ', ' order by position) from public.purchase_items where purchase_id = p_purchase;
$$;
create function pg_temp.line(p_name text) returns uuid language sql security definer as $$
  select id from public.purchase_items
  where description = p_name and household_id = '22222222-0000-4000-8000-000000000001' limit 1;
$$;
-- "category Dairy 6.49, tax 1.30": how one purchase is split.
create function pg_temp.parts(p_purchase uuid) returns text language sql as $$
  select string_agg(concat_ws(' ', e.kind, c.key, e.amount), ', ' order by e.kind, c.key, e.amount)
  from public.expenses as e left join public.product_categories as c on c.id = e.category_id
  where e.purchase_id = p_purchase;
$$;
create function pg_temp.receipt(p_items jsonb, p_total numeric, p_day date default '2026-12-28') returns uuid language plpgsql as $$
declare v_receipt uuid; v_reading uuid;
begin
  v_receipt := (public.add_receipt('22222222-0000-4000-8000-000000000001', encode(extensions.gen_random_bytes(32), 'hex'), 'image/jpeg', 1000)).id;
  v_reading := public.start_receipt_reading(v_receipt);
  perform public.save_receipt_reading(v_receipt, v_reading, '[]');
  return public.confirm_receipt(v_receipt, p_day, p_total, p_items);
end;
$$;
create function pg_temp.open_items() returns text language sql as $$
  select string_agg(name, ', ' order by name) from public.open_shopping_items;
$$;
grant execute on function
  pg_temp.items(uuid), pg_temp.line(text), pg_temp.parts(uuid), pg_temp.receipt(jsonb, numeric, date), pg_temp.open_items()
to public;

select plan(56);

-- Recording one
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select lives_ok($$select public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Milk', pg_temp.place('refrigerator'), 4, 'l', pg_temp.category('dairy'))$$, 'there is some milk');
insert into remembered values ('shop', public.record_purchase('22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '2026-12-20', 21.30,
  p_store_name => ' Maple Market ', p_discount_total => 2, p_taxes => '[{"label": "HST", "amount": 1.30}]', p_payment_method => 'debit',
  p_items => jsonb_build_array(
    jsonb_build_object('name', 'milk', 'line_total', 6.49),
    jsonb_build_object('name', 'Foil', 'category_id', pg_temp.category('household'), 'line_total', 9),
    jsonb_build_object('name', 'Something', 'line_total', 4.01),
    jsonb_build_object('name', 'Free sample'))));
select results_eq(
  $$select store_name, total, tax_total, discount_total, currency_code, source::text, payment_method::text from public.purchases$$,
  $$values ('Maple Market', 21.30::numeric, 1.30::numeric, 2.00::numeric, 'CAD', 'manual', 'debit')$$, 'a purchase can be typed in'
);
select is(pg_temp.items(pg_temp.the('shop')), 'milk 6.49, Foil 9.00, Something 4.01, Free sample -', 'with its lines');
select is((select product_id from public.purchase_items where description = 'milk'), pg_temp.product('Milk'), 'a product the household keeps is recognised');
select is(pg_temp.product('Foil'), null, 'nothing becomes a product because of it');
select is((select count(*)::int from public.inventory_movements), 1, 'and the inventory is left alone');
select is(
  public.record_purchase('22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '2026-12-20', 21.30), pg_temp.the('shop'), 'a retry gives the same purchase'
);
select throws_ok($$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-20', 21.30)$$, 'P0001', 'duplicate_purchase', 'the same day and total looks like the same purchase');
select lives_ok($$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-20', 21.30, p_allow_duplicate => true)$$, 'unless someone says it isn''t');
select throws_ok($$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-21', -5)$$, '23514', null, 'a total can''t be negative');
select throws_ok(
  $$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-21', 5, p_items => jsonb_build_array(jsonb_build_object('name', 'Cups', 'category_id', pg_temp.category('dairy', '9'))))$$,
  '23503', null, 'a category from another household is refused'
);
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-21', 5)$$, 'P0001', 'not_found', 'a stranger can''t record one here');
select throws_ok($$select public.update_purchase(pg_temp.the('shop'), '2026-12-21', 5, '[]')$$, 'P0001', 'not_found', 'or change one');
select throws_ok($$select public.delete_purchase(pg_temp.the('shop'))$$, 'P0001', 'not_found', 'or delete one');

-- What the money was for
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is(
  pg_temp.parts(pg_temp.the('shop')), 'category dairy 6.49, category household 9.00, unsorted 2.50, unsorted 4.01, tax 1.30, discount -2.00',
  'a purchase is split by category, and what the lines don''t explain is unsorted'
);
select lives_ok($$select public.update_product(pg_temp.product('Milk'), 'Milk', pg_temp.category('beverages'), 'l')$$, 'moving a product to another category');
select ok(pg_temp.parts(pg_temp.the('shop')) like '%category beverages 6.49%', 'moves the money too');
insert into remembered values ('taxed', public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-11-03', 10, p_store_name => 'MAPLE MARKET',
  p_taxes => '[{"label": "VAT", "amount": 1.67}]', p_items => '[{"name": "Milk", "line_total": 10}]'));
select is(pg_temp.parts(pg_temp.the('taxed')), 'category beverages 10.00', 'where prices include the tax, it isn''t added again');
insert into remembered values ('bare', public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-11-05', 40, p_store_name => 'Maple Market'));
select is(pg_temp.parts(pg_temp.the('bare')), 'unsorted 40.00', 'a total on its own is unsorted');

-- Changing one
select lives_ok(
  $$select public.update_purchase(pg_temp.the('shop'), '2026-12-19', 20, jsonb_build_array(
    jsonb_build_object('name', 'Candles', 'line_total', 4),
    jsonb_build_object('id', pg_temp.line('Foil'), 'name', 'Tin foil', 'category_id', pg_temp.category('household'), 'line_total', 9.50),
    jsonb_build_object('id', pg_temp.line('milk'), 'name', 'milk', 'line_total', 6.50)), p_store_name => 'Maple Market')$$, 'a purchase can be corrected'
);
select is(pg_temp.items(pg_temp.the('shop')), 'Candles 4.00, Tin foil 9.50, milk 6.50', 'its lines can be added, changed, reordered and removed');
select throws_ok(
  $$select public.update_purchase(pg_temp.the('bare'), '2026-12-19', 20, jsonb_build_array(jsonb_build_object('id', pg_temp.line('milk'), 'name', 'milk')))$$,
  'P0001', 'not_found', 'a line of another purchase can''t be taken over'
);

-- Groceries that came with a purchase
insert into remembered values ('rice', pg_temp.receipt(jsonb_build_array(jsonb_build_object('action', 'add', 'name', 'Rice', 'quantity', 1, 'unit', 'kg',
  'location_id', pg_temp.place('pantry'), 'line_total', 4)), 4));
select lives_ok(
  $$select public.update_purchase(pg_temp.the('rice'), '2026-12-28', 5, jsonb_build_array(jsonb_build_object('id', pg_temp.line('Rice'), 'name', 'Basmati', 'line_total', 5)))$$,
  'the price of something on a shelf can be corrected'
);
select is((select price from public.inventory_items where product_name = 'Rice'), 5.00, 'and the groceries follow');
select is((select product_id from public.purchase_items where description = 'Basmati'), pg_temp.product('Rice'), 'while staying the product they are');
select throws_ok($$select public.delete_purchase(pg_temp.the('rice'))$$, 'P0001', 'receipt_remains', 'a purchase isn''t deleted from under its receipt');
select lives_ok($$select public.delete_receipt((select id from public.receipts where purchase_id = pg_temp.the('rice')))$$, 'once the receipt is gone');
select lives_ok($$select public.delete_purchase(pg_temp.the('rice'))$$, 'the purchase can go');
select is((select quantity from public.inventory_items where product_name = 'Rice'), 1.000, 'and the groceries stay');
insert into remembered values ('mine', public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-01', 1));
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
insert into remembered values ('theirs', public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-02', 2));
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select lives_ok($$select public.delete_purchase(pg_temp.the('mine'))$$, 'someone can delete what they recorded');
select throws_ok($$select public.delete_purchase(pg_temp.the('theirs'))$$, 'P0001', 'forbidden', 'but not what others did');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select lives_ok($$select public.delete_purchase(pg_temp.the('theirs'))$$, 'an administrator can');

-- A receipt takes things off the shopping list
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is(public.add_shopping_items((select id from public.shopping_lists), jsonb_build_array(
  jsonb_build_object('id', '66666666-0000-4000-8000-000000000001', 'name', 'Milk'), jsonb_build_object('id', '66666666-0000-4000-8000-000000000002', 'name', 'Paper bag'),
  jsonb_build_object('id', '66666666-0000-4000-8000-000000000003', 'name', 'Tea'), jsonb_build_object('id', '66666666-0000-4000-8000-000000000004', 'name', 'Rice'))), 4, 'four things are on the list');
select lives_ok($$select public.set_shopping_item_bought('66666666-0000-4000-8000-000000000003', true)$$, 'one is in the basket');
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
grant execute on function pg_temp.today() to public;
select lives_ok($$select pg_temp.receipt('[{"action": "keep", "name": "Milk", "line_total": 1}, {"action": "keep", "name": "Tea", "line_total": 1}]', 2, pg_temp.today() - 7)$$, 'last week''s receipt');
select is(pg_temp.open_items(), 'Milk, Paper bag, Rice, Tea', 'says nothing about today''s list');
select lives_ok(
  $$select pg_temp.receipt('[{"action": "keep", "name": "milk", "line_total": 1}, {"action": "keep", "name": "PAPER BAG", "line_total": 1}, {"action": "keep", "name": "Tea", "line_total": 1}, {"action": "ignore", "name": "Rice"}]', 3, pg_temp.today())$$,
  'today''s receipt'
);
select is(pg_temp.open_items(), 'Rice', 'takes off what was bought, ticked or not');
select is((select count(*)::int from public.bought_before where name in ('Milk', 'Paper bag', 'Tea')), 3, 'and remembers it');
select is(
  (select product_id from public.purchase_items where description = 'milk' and purchase_id = (select id from public.purchases where total = 3)),
  pg_temp.product('Milk'), 'keeping only the price still knows the product, so the category is right'
);

-- Budgets
select throws_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 100)$$, 'P0001', 'forbidden', 'a member can''t set the budget');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 100)$$, 'P0001', 'not_found', 'nor can a stranger');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select lives_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 500)$$, 'an administrator can');
select lives_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 650.50)$$, 'and change it');
select results_eq(
  $$select starts_on, amount, currency_code from public.budgets$$, $$select date_trunc('month', pg_temp.today())::date, 650.50::numeric, 'CAD'$$, 'from this month on'
);
select throws_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 0)$$, '23514', null, 'a budget of nothing isn''t one');
select lives_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001')$$, 'but it can be taken away');
select is((select amount from public.budgets), null, 'from this month on');

-- Reports
select is_empty(
  $$select x.id from public.purchases as x left join public.expenses as e on e.purchase_id = x.id group by x.id having coalesce(sum(e.amount), 0) <> x.total$$,
  'for every purchase, the parts add up to the total'
);
select results_eq(
  $$select amount, purchase_count from public.monthly_spending where month = '2026-11-01'$$, $$values (50.00::numeric, 2)$$, 'a month adds up its purchases'
);
select is_empty(
  $$select month from public.monthly_spending as m where amount <> (select sum(c.amount) from public.monthly_category_spending as c where c.month = m.month)
    or amount <> (select sum(s.amount) from public.monthly_store_spending as s where s.month = m.month)$$,
  'and so do its categories and its stores'
);
select results_eq(
  $$select lower(store_name), amount, purchase_count from public.monthly_store_spending where month = '2026-11-01'$$,
  $$values ('maple market', 50.00::numeric, 2)$$, 'a store is one store, however it is written'
);
insert into remembered select 'before', gen_random_uuid();
select is((select count(*)::int from public.purchases), (select count(distinct purchase_id)::int from public.expenses), 'every purchase is counted');
select lives_ok($$select public.consume_inventory_batch((select id from public.inventory_items where product_name = 'Milk'), gen_random_uuid(), 1, 'l')$$, 'using some milk');
select results_eq(
  $$select sum(amount) from public.monthly_spending$$, $$select sum(total) from public.purchases$$, 'is not an expense'
);
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is((select count(*)::int from public.expenses) + (select count(*)::int from public.monthly_spending), 0, 'none of it shows to another household');

select * from finish();
rollback;
