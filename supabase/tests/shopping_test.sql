-- Shopping lists: writing them, ticking things off, and putting the shopping away once.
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


create function pg_temp.list(p_name text, p_household text default '1') returns uuid language sql security definer as $$
  select id from public.shopping_lists
  where name = p_name and household_id = ('22222222-0000-4000-8000-00000000000' || p_household)::uuid
  order by archived_at nulls first limit 1;
$$;
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.shopping_items
  where name = p_name and household_id = '22222222-0000-4000-8000-000000000001' order by finished_at nulls first limit 1;
$$;
-- Writes one thing on the first list.
create function pg_temp.write(p_name text, p_list text default 'Groceries') returns integer language sql as $$
  select public.add_shopping_items(pg_temp.list(p_list), jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'name', p_name)));
$$;
create function pg_temp.answer(p_action text, p_name text, p_price numeric default null) returns jsonb language sql as $$
  select jsonb_build_object('action', p_action, 'item_id', pg_temp.item(p_name), 'name', p_name, 'quantity', 2, 'unit', 'item',
    'location_id', pg_temp.place('pantry'), 'date_type', 'best_before', 'line_total', p_price);
$$;
grant execute on function
  pg_temp.list(text, text), pg_temp.item(text), pg_temp.write(text, text), pg_temp.answer(text, text, numeric)
to public;

select plan(71);

-- Lists
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select results_eq($$select name, to_buy_count from public.open_shopping_lists$$, $$values ('Groceries', 0)$$, 'a household starts with one empty list');
select lives_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', ' Costco ')$$, 'a member can add another');
select throws_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', 'COSTCO')$$, '23505', null, 'but not two with the same name');
select throws_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', '  ')$$, '23514', null, 'or without one');
select lives_ok($$select public.rename_shopping_list(pg_temp.list('Costco'), 'Warehouse')$$, 'and rename it');
select throws_ok($$select public.rename_shopping_list(pg_temp.list('Warehouse'), 'groceries')$$, '23505', null, 'though not to a name that is taken');
select throws_ok($$insert into public.shopping_lists (household_id, name) values ('22222222-0000-4000-8000-000000000001', 'Sneaky')$$, '42501', null, 'lists can''t be written directly');

-- Writing things down
select is(pg_temp.write('milk'), 1, 'something can go on a list with only a name');
select is(pg_temp.write('MILK'), 0, 'the same thing is on it once');
select is(pg_temp.write('Milk', 'Warehouse'), 1, 'but can be on another list too');
select is(
  public.add_shopping_items(pg_temp.list('Groceries'), jsonb_build_array(
    jsonb_build_object('id', '33333333-0000-4000-8000-000000000001', 'name', '  Red   lentils ', 'quantity', 1, 'unit', 'kg', 'note', ' the small ones '),
    jsonb_build_object('id', '33333333-0000-4000-8000-000000000002', 'name', 'Foil', 'category_id', pg_temp.category('household')))),
  2, 'several can go on together'
);
select results_eq(
  $$select name, quantity, unit::text, note, category_name from public.open_shopping_items where id = '33333333-0000-4000-8000-000000000001'$$,
  $$values ('Red lentils', 1.000::numeric, 'kg', 'the small ones', 'Other')$$, 'tidied up, and under Other when nobody said where'
);
select is(
  public.add_shopping_items(pg_temp.list('Groceries'), '[{"id": "33333333-0000-4000-8000-000000000002", "name": "Foil"}]'),
  1, 'repeating a request says it worked'
);
select is((select count(*)::int from public.open_shopping_items where name = 'Foil'), 1, 'without adding it again');
select throws_ok($$select public.add_shopping_items(pg_temp.list('Groceries'), '[]')$$, 'P0001', 'invalid', 'nothing is not something');
select throws_ok(
  $$select public.add_shopping_items(pg_temp.list('Groceries'), jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'name', 'Cups', 'category_id', pg_temp.category('dairy', '9'))))$$,
  '23503', null, 'a category from another household is refused'
);
select throws_ok(
  $$select public.add_shopping_items(pg_temp.list('Groceries'), '[{"id": "33333333-0000-4000-8000-000000000003", "name": "Cups", "quantity": 2}]')$$,
  '23514', null, 'an amount needs a unit'
);
select throws_ok(
  $$select public.add_shopping_items(pg_temp.list('Groceries'), (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'name', 'Thing ' || n)) from generate_series(1, 101) as n))$$,
  'P0001', 'invalid', 'a hundred at a time is the most'
);

-- A product the household keeps
select lives_ok($$select public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Paneer', pg_temp.place('refrigerator'), 400, 'g', pg_temp.category('dairy'))$$, 'there is some paneer');
select is(pg_temp.write('paneer'), 1, 'it can go on the list');
select results_eq(
  $$select name, category_id, product_id from public.open_shopping_items where product_id is not null$$,
  $$select 'Paneer', pg_temp.category('dairy'), pg_temp.product('Paneer')$$, 'and is recognised, so its category is right'
);
select lives_ok($$select public.update_product(pg_temp.product('Paneer'), 'Malai paneer', pg_temp.category('frozen'), 'g')$$, 'when the product is renamed and moved');
select results_eq(
  $$select name, category_id from public.open_shopping_items where product_id is not null$$,
  $$select 'Malai paneer', pg_temp.category('frozen')$$, 'the list follows'
);

-- Editing
select lives_ok($$select public.update_shopping_item(pg_temp.item('Foil'), 'Tin foil', 2, 'item', 'wide', pg_temp.category('household'))$$, 'an item can be changed');
select results_eq($$select name, quantity, note from public.open_shopping_items where id = '33333333-0000-4000-8000-000000000002'$$, $$values ('Tin foil', 2.000::numeric, 'wide')$$, 'and says so');
select throws_ok($$select public.update_shopping_item(pg_temp.item('Tin foil'), 'milk')$$, '23505', null, 'but not into something already there');
select lives_ok($$select public.remove_shopping_item(pg_temp.item('Red lentils'))$$, 'and taken off');
select is((select count(*)::int from public.open_shopping_items where name = 'Red lentils'), 0, 'for good');

-- Ticking
select lives_ok($$select public.set_shopping_item_bought(pg_temp.item('Tin foil'), true)$$, 'something goes in the basket');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select lives_ok($$select public.set_shopping_item_bought(pg_temp.item('Tin foil'), true)$$, 'someone else ticks it too');
select is((select purchased_by_name from public.open_shopping_items where name = 'Tin foil'), 'Mo Member', 'whoever was first bought it');
select results_eq($$select to_buy_count, in_basket_count from public.open_shopping_lists where name = 'Groceries'$$, $$values (2, 1)$$, 'the list counts both');
select lives_ok($$select public.set_shopping_item_bought(pg_temp.item('Tin foil'), false)$$, 'a tick can be taken back');
select is((select purchased_at from public.open_shopping_items where name = 'Tin foil'), null, 'completely');

-- Who can
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is((select count(*)::int from public.open_shopping_items), 4, 'a viewer can read the lists');
select throws_ok($$select pg_temp.write('Cake')$$, 'P0001', 'forbidden', 'but not add to them');
select throws_ok($$select public.set_shopping_item_bought(pg_temp.item('milk'), true)$$, 'P0001', 'forbidden', 'or tick');
select throws_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', 'Mine')$$, 'P0001', 'forbidden', 'or start one');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is((select count(*)::int from public.shopping_items) + (select count(*)::int from public.bought_before), 0, 'a stranger sees nothing');
select throws_ok($$select pg_temp.write('Cake')$$, 'P0001', 'not_found', 'can''t add');
select throws_ok($$select public.remove_shopping_item(pg_temp.item('milk'))$$, 'P0001', 'not_found', 'can''t remove');
select throws_ok($$select public.finish_shopping(pg_temp.list('Groceries'), gen_random_uuid(), current_date, '[{}]')$$, 'P0001', 'not_found', 'and can''t put anything away');

-- Putting it away
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is(pg_temp.write(n), 1, 'more for the list: ' || n) from unnest(array['Apples', 'Soap', 'Plums']) as n;
select public.set_shopping_item_bought(pg_temp.item(n), true) from unnest(array['Apples', 'Soap', 'Plums']) as n;
select throws_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), gen_random_uuid(), current_date, jsonb_build_array(pg_temp.answer('add', 'milk')))$$,
  'P0001', 'already_put_away', 'something that isn''t ticked can''t be put away'
);
select throws_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), gen_random_uuid(), current_date, '[{"action": "keep", "name": "Gum"}]')$$,
  'P0001', 'invalid', 'something from the list has to be in it'
);
select lives_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), '44444444-0000-4000-8000-000000000001', '2026-12-28',
    jsonb_build_array(pg_temp.answer('add', 'Apples', 5.25), pg_temp.answer('keep', 'Soap', 3), pg_temp.answer('ignore', 'Plums'),
      jsonb_build_object('action', 'add', 'name', 'Chocolate', 'quantity', 1, 'unit', 'item', 'location_id', pg_temp.place('pantry'))),
    p_store_name => 'Fruit Barn', p_total => 8.25)$$, 'the basket can be put away, with what it cost'
);
select results_eq(
  $$select product_name, quantity, purchased_on::text, price from public.inventory_items where product_name in ('Apples', 'Soap', 'Plums', 'Chocolate') order by product_name$$,
  $$values ('Apples', 2.000::numeric, '2026-12-28', 5.25::numeric), ('Chocolate', 1.000::numeric, '2026-12-28', null)$$, 'only what was chosen is in the inventory, and something that wasn''t on the list'
);
select results_eq(
  $$select x.source::text, x.store_name, x.total, count(i.id)::int from public.purchases as x join public.purchase_items as i on i.purchase_id = x.id group by x.id$$,
  $$values ('shopping_list', 'Fruit Barn', 8.25::numeric, 3)$$, 'there is one purchase, with what was bought'
);
select is((select purchased_at from public.open_shopping_items where name = 'Plums'), null, 'what wasn''t bought is back on the list');
select is((select count(*)::int from public.open_shopping_items where name in ('Apples', 'Soap')), 0, 'the rest is off it');
select lives_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), '44444444-0000-4000-8000-000000000001', '2026-12-28', jsonb_build_array(pg_temp.answer('add', 'Apples', 5.25)), p_total => 8.25)$$,
  'a retry is fine'
);
select throws_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), gen_random_uuid(), '2026-12-28', jsonb_build_array(pg_temp.answer('add', 'Apples')))$$,
  'P0001', 'already_put_away', 'putting it away a second time isn''t'
);
select is((select count(*)::int from public.inventory_batches as b where b.product_id = pg_temp.product('Apples')), 1, 'so the apples are there once');
select is(
  (select details from public.activity_logs where action = 'shopping.finished'),
  '{"list_name": "Groceries", "item_count": 3, "added_count": 2}'::jsonb, 'the household is told, without any amounts of money'
);
select is((select count(*)::int from public.activity_logs where action = 'shopping.updated' and actor_id = '11111111-0000-4000-8000-000000000003' and entity_id = pg_temp.list('Groceries')), 1, 'and writing the list was one entry, not one for each item');

-- Bought before
select results_eq(
  $$select name, times_bought, trip_id from public.bought_before order by name$$,
  $$values ('Apples', 1, '44444444-0000-4000-8000-000000000001'::uuid), ('Soap', 1, '44444444-0000-4000-8000-000000000001'::uuid)$$, 'the list remembers what was bought'
);
select is(pg_temp.write('apples'), 1, 'it can go on again');
select is((select count(*)::int from public.bought_before where name = 'Apples'), 0, 'and is then no longer suggested');

-- Without money
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select lives_ok($$select public.set_money_visibility('22222222-0000-4000-8000-000000000001', 'administrator')$$, 'the owner keeps money to administrators');
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select public.set_shopping_item_bought(pg_temp.item('Apples'), true);
select throws_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), gen_random_uuid(), '2026-12-29', jsonb_build_array(pg_temp.answer('add', 'Apples')), p_total => 5)$$,
  'P0001', 'money_hidden', 'then a member can''t say what it cost'
);
select lives_ok(
  $$select public.finish_shopping(pg_temp.list('Groceries'), gen_random_uuid(), '2026-12-29', jsonb_build_array(pg_temp.answer('add', 'Apples')))$$,
  'but can put it away'
);
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select is((select count(*)::int from public.purchases), 1, 'which records no purchase');

-- Removing a list
select lives_ok($$select public.remove_shopping_list(pg_temp.list('Groceries'))$$, 'a list can be removed');
select is((select string_agg(name, ', ') from public.open_shopping_items), 'Milk', 'with what was still on it');
select is((select count(*)::int from public.bought_before where name = 'Soap'), 1, 'while what was bought is remembered');
select throws_ok($$select pg_temp.write('Tea')$$, 'P0001', 'not_found', 'nothing more can go on it');
select lives_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', 'Groceries')$$, 'its name can be used again');
select lives_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', 'List ' || n) from generate_series(1, 18) as n$$, 'up to twenty lists');
select throws_ok($$select public.create_shopping_list('22222222-0000-4000-8000-000000000001', 'One more')$$, 'P0001', 'too_many_lists', 'is enough');

select * from finish();
rollback;
