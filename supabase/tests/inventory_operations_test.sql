-- What adding, using, throwing out, moving, correcting and undoing do to amounts and history.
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
-- Adds something as whoever is signed in, and gives back the batch.
create function pg_temp.add(
  p_name text, p_quantity numeric, p_unit public.measurement_unit, p_place text default 'pantry', p_date date default null
) returns uuid language sql as $$
  select pg_temp.batch(public.add_inventory_batch(
    '22222222-0000-4000-8000-000000000001', gen_random_uuid(), p_name, pg_temp.place(p_place), p_quantity, p_unit,
    p_date_type => case when p_date is null then 'none' else 'best_before' end::public.batch_date_type, p_use_by_date => p_date
  ));
$$;
create temporary table remembered (name text primary key, id uuid);
grant all on remembered to authenticated;
create function pg_temp.the(p_name text) returns uuid language sql as $$ select id from remembered where name = p_name $$;
grant execute on function
  pg_temp.place(text, text), pg_temp.category(text, text), pg_temp.product(text), pg_temp.batch(uuid), pg_temp.amount(uuid),
  pg_temp.add(text, numeric, public.measurement_unit, text, date), pg_temp.the(text)
to public;


select plan(65);
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');

-- Adding
insert into remembered values ('old milk', pg_temp.add('Milk', 1, 'l', 'refrigerator', (now() at time zone 'America/Toronto')::date + 1));
insert into remembered values ('new milk', pg_temp.add('  mILK ', 2000, 'ml', 'refrigerator', (now() at time zone 'America/Toronto')::date + 9));
select is((select count(*)::int from public.products), 1, 'the same name is the same product');
select is((select name from public.products), 'Milk', 'with the name it was first given');
select is((select quantity from public.product_stock), 3.000, 'a litre and 2000 millilitres make 3 litres');
select is((select batch_count from public.product_stock), 2, 'as two separate batches');
select is((select category_name from public.product_stock), 'Other', 'no category means Other');
select throws_ok($$select pg_temp.add('Milk', 1, 'kg')$$, 'P0001', 'unit_mismatch', 'a product cannot be both weight and volume');
select throws_ok($$select pg_temp.add('Bread', 0, 'item')$$, 'P0001', 'invalid', 'nothing is not an amount');
select throws_ok($$select pg_temp.add('Bread', -1, 'item')$$, 'P0001', 'invalid', 'nor is less than nothing');
select throws_ok($$select pg_temp.add('Bread', 0.0001, 'kg')$$, 'P0001', 'quantity_too_small', 'nor what rounds to nothing');
select throws_ok($$select pg_temp.add('   ', 1, 'item')$$, '23514', null, 'a product needs a name');
select throws_ok(
  $$select public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Bread', pg_temp.place('pantry'), 1, 'item', p_date_type => 'expiry')$$,
  '23514', null, 'saying there is an expiry date means giving it'
);
select is((select count(*)::int from public.products), 1, 'a refused addition leaves nothing behind');
select lives_ok(
  $$insert into remembered select 'priced', pg_temp.batch(public.add_inventory_batch(
    '22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Coffee', pg_temp.place('pantry'), 340, 'g', p_price => 17.99, p_brand => ' Kicking Horse ', p_notes => '  '
  ))$$, 'price, brand and notes are optional extras'
);
select results_eq(
  $$select price, currency_code, brand, notes from public.inventory_batches where id = pg_temp.the('priced')$$,
  $$values (17.99::numeric, 'CAD', 'Kicking Horse', null::text)$$, 'the price gets the household''s currency, and blanks are dropped'
);

-- Freshness
select results_eq(
  $$select days_left, freshness::text from public.inventory_items where product_name = 'Milk' order by days_left$$,
  $$values (1, 'urgent'), (9, 'fresh')$$, 'freshness counts days where the household lives'
);
select lives_ok(
  $$select public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'F' || kind || days, pg_temp.place('pantry'), 1, 'item',
      p_date_type => kind::public.batch_date_type, p_use_by_date => (now() at time zone 'America/Toronto')::date + days)
    from (values ('expiry', -1), ('best_before', -1), ('expiry', 0), ('expiry', 2), ('expiry', 3), ('expiry', 7), ('expiry', 8)) as v (kind, days)$$,
  'one of each kind of date'
);
select results_eq(
  $$select product_name, freshness::text from public.inventory_items where product_name like 'F%' order by days_left, product_name desc$$,
  $$values ('Fexpiry-1', 'expired'), ('Fbest_before-1', 'past_best_before'), ('Fexpiry0', 'today'), ('Fexpiry2', 'urgent'),
           ('Fexpiry3', 'soon'), ('Fexpiry7', 'soon'), ('Fexpiry8', 'fresh')$$,
  'a past best-before date is never called expired, and the limits are inclusive'
);
reset role;
update public.households set timezone = 'Pacific/Kiritimati' where id = '22222222-0000-4000-8000-000000000001';
select is(
  (select days_left from public.inventory_items where product_name = 'Fexpiry8'),
  8 - ((now() at time zone 'Pacific/Kiritimati')::date - (now() at time zone 'America/Toronto')::date),
  'moving the household to another time zone moves its today'
);
update public.households set timezone = 'America/Toronto' where id = '22222222-0000-4000-8000-000000000001';
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');

-- Using
insert into remembered values ('use', public.consume_inventory_batch(pg_temp.the('old milk'), gen_random_uuid(), 250, 'ml'));
select is(pg_temp.amount(pg_temp.the('old milk')), 0.750, 'using 250 ml of a litre leaves 0.75');
select results_eq(
  $$select kind::text, quantity_change, quantity_after, position, actor_name from public.inventory_movements where id = pg_temp.the('use')$$,
  $$values ('consumed', -0.250::numeric, 0.750::numeric, 2, 'Mo Member')$$, 'and says so in the history'
);
select throws_ok(
  $$select public.consume_inventory_batch(pg_temp.the('old milk'), gen_random_uuid(), 751, 'ml')$$, 'P0001', 'not_enough', 'more than there is cannot be used'
);
select throws_ok(
  $$select public.consume_inventory_batch(pg_temp.the('old milk'), gen_random_uuid(), 100, 'g')$$, 'P0001', 'unit_mismatch', 'nor a weight of a volume'
);
select throws_ok(
  $$select public.consume_inventory_batch(pg_temp.the('old milk'), null, 1, 'ml')$$, 'P0001', 'invalid', 'every change needs a request ID'
);

-- Repeating a request
insert into remembered values
  ('request', '99999999-0000-4000-8000-000000000001'),
  ('first', public.consume_inventory_batch(pg_temp.the('new milk'), '99999999-0000-4000-8000-000000000001', 500, 'ml'));
select is(
  public.consume_inventory_batch(pg_temp.the('new milk'), pg_temp.the('request'), 500, 'ml'), pg_temp.the('first'), 'the same request gets the same answer'
);
select is(pg_temp.amount(pg_temp.the('new milk')), 1500.000, 'and counts once');
select is(
  public.add_inventory_batch('22222222-0000-4000-8000-000000000001', pg_temp.the('request'), 'Bread', pg_temp.place('pantry'), 1, 'item'),
  pg_temp.the('first'), 'whichever function it is sent to'
);

-- Undoing
insert into remembered values ('undo', public.undo_inventory_movement(pg_temp.the('use'), gen_random_uuid()));
select is(pg_temp.amount(pg_temp.the('old milk')), 1.000, 'undoing puts it back');
select is(
  (select sum(quantity_change) from public.inventory_movements where batch_id = pg_temp.the('old milk') and kind = 'consumed'),
  0.000, 'and what was put back does not count as used'
);
select throws_ok($$select public.undo_inventory_movement(pg_temp.the('use'), gen_random_uuid())$$, 'P0001', 'cannot_undo', 'only once');
select throws_ok($$select public.undo_inventory_movement(pg_temp.the('undo'), gen_random_uuid())$$, 'P0001', 'cannot_undo', 'an undo is final');
insert into remembered values ('second use', public.consume_inventory_batch(pg_temp.the('new milk'), gen_random_uuid(), 500, 'ml'));
select throws_ok($$select public.undo_inventory_movement(pg_temp.the('first'), gen_random_uuid())$$, 'P0001', 'cannot_undo', 'only the latest change');
insert into remembered values ('typo', public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Mlik', pg_temp.place('pantry'), 1, 'l'));
select lives_ok($$select public.undo_inventory_movement(pg_temp.the('typo'), gen_random_uuid())$$, 'adding can be undone');
select is_empty($$select * from public.product_stock where name = 'Mlik'$$, 'which takes a product that was only a typo off the list');

-- Throwing out
insert into remembered values ('bin', public.discard_inventory_batch(pg_temp.the('new milk'), gen_random_uuid(), 1, 'l', 'spoiled'));
select is(pg_temp.amount(pg_temp.the('new milk')), 0.000, 'throwing out the rest leaves none');
select is((select reason from public.inventory_movements where id = pg_temp.the('bin')), 'spoiled', 'and keeps the reason');
select is_empty($$select * from public.inventory_items where id = pg_temp.the('new milk')$$, 'an empty batch is not in stock');
select throws_ok(
  $$select public.discard_inventory_batch(pg_temp.the('old milk'), gen_random_uuid(), 1, 'l', 'nonsense')$$, '23514', null, 'the reason has to be one we know'
);

-- Moving
insert into remembered values ('bread', pg_temp.add('Bread', 10, 'item', 'pantry', current_date + 2));
insert into remembered values ('move', public.transfer_inventory_batch(pg_temp.the('bread'), gen_random_uuid(), pg_temp.place('cabinet'), 10, 'item'));
select is(
  (select location_id from public.inventory_batches where id = pg_temp.the('bread')), pg_temp.place('cabinet'), 'moving everything changes its place'
);
select lives_ok($$select public.undo_inventory_movement(pg_temp.the('move'), gen_random_uuid())$$, 'which can be undone');
select is((select location_name from public.inventory_items where id = pg_temp.the('bread')), 'Pantry', 'and goes back where it was');
insert into remembered values ('freeze', public.transfer_inventory_batch(pg_temp.the('bread'), gen_random_uuid(), pg_temp.place('freezer'), 6, 'item'));
select results_eq(
  $$select location_name, quantity, use_by_date from public.inventory_items where product_name = 'Bread' order by quantity$$,
  $$values ('Pantry', 4.000::numeric, current_date + 2), ('Freezer', 6.000::numeric, current_date + 2)$$, 'moving part splits it, with the same date'
);
select throws_ok($$select public.undo_inventory_movement(pg_temp.the('freeze'), gen_random_uuid())$$, 'P0001', 'cannot_undo', 'a split is moved back by hand');
select throws_ok(
  $$select public.transfer_inventory_batch(pg_temp.the('bread'), gen_random_uuid(), pg_temp.place('freezer'), 5, 'item')$$, 'P0001', 'not_enough', 'more than there is cannot be moved'
);
select throws_ok(
  $$select public.transfer_inventory_batch(pg_temp.the('bread'), gen_random_uuid(), pg_temp.place('pantry'), 1, 'item')$$, 'P0001', 'invalid', 'nor to where it already is'
);
select throws_ok(
  $$select public.transfer_inventory_batch(pg_temp.the('bread'), gen_random_uuid(), pg_temp.place('pantry', '9'), 1, 'item')$$,
  'P0001', 'location_not_found', 'nor into another household'
);

-- Correcting and removing
select lives_ok($$select public.adjust_inventory_batch(pg_temp.the('priced'), gen_random_uuid(), 0.3, 'kg')$$, 'an amount can be corrected in another unit');
select is(pg_temp.amount(pg_temp.the('priced')), 300.000, 'and stays in its own');
select throws_ok(
  $$select public.adjust_inventory_batch(pg_temp.the('priced'), gen_random_uuid(), 300, 'g')$$, 'P0001', 'quantity_unchanged', 'correcting to the same amount is refused'
);
insert into remembered values ('mistake', public.remove_inventory_batch(pg_temp.the('priced'), gen_random_uuid()));
select is_empty($$select * from public.product_stock where name = 'Coffee'$$, 'removing the only batch takes the product off the list');
select lives_ok($$select public.undo_inventory_movement(pg_temp.the('mistake'), gen_random_uuid())$$, 'which can be undone');
select is((select quantity from public.product_stock where name = 'Coffee'), 300.000, 'and brings the product back');

-- Products
select throws_ok($$select public.remove_product(pg_temp.product('Coffee'))$$, 'P0001', 'product_in_stock', 'a product with some left cannot be removed');
select lives_ok($$select public.update_product(pg_temp.product('Coffee'), 'Coffee beans', pg_temp.category('beverages'), 'kg', 0.5)$$, 'a product can be edited');
select results_eq(
  $$select name, quantity, category_name, is_low from public.product_stock where name = 'Coffee beans'$$,
  $$values ('Coffee beans', 0.300::numeric, 'Beverages', true)$$, 'its total follows the new unit, and it is running low'
);
select throws_ok(
  $$select public.update_product(pg_temp.product('Coffee beans'), 'Coffee beans', pg_temp.category('beverages'), 'l')$$,
  'P0001', 'unit_mismatch', 'its unit cannot turn weight into volume'
);
select throws_ok(
  $$select public.update_product(pg_temp.product('Coffee beans'), 'milk', pg_temp.category('beverages'), 'kg')$$, '23505', null, 'two products cannot share a name'
);
select lives_ok($$select public.consume_inventory_batch(pg_temp.the('priced'), gen_random_uuid(), 300, 'g')$$, 'the last of it is used');
select ok((select is_low from public.product_stock where name = 'Coffee beans'), 'none left is still running low');
select lives_ok($$select public.remove_product(pg_temp.product('Coffee beans'))$$, 'now it can be removed');
select isnt(pg_temp.add('coffee BEANS', 1, 'kg'), null, 'and added again');
select is((select low_stock_quantity from public.product_stock where name = 'Coffee beans'), 0.500, 'as the same product as before');

-- Categories and places
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select public.remove_product_category(pg_temp.category('beverages'));
select is((select category_name from public.product_stock where name = 'Coffee beans'), 'Other', 'removing a category moves its products to Other');
select throws_ok($$select public.remove_product_category(pg_temp.category('other'))$$, 'P0001', 'required_default', 'which itself has to stay');
select throws_ok($$select public.remove_storage_location(pg_temp.place('freezer'))$$, 'P0001', 'location_in_use', 'a place with something in it cannot be removed');

-- Always
reset role;
select is_empty(
  $$select b.id from public.inventory_batches as b
    join public.inventory_movements as m on m.batch_id = b.id
    group by b.id, b.quantity
    having sum(m.quantity_change) <> b.quantity
      or (array_agg(m.quantity_after order by m.position desc))[1] <> b.quantity$$,
  'for every batch, the changes add up to the amount'
);

select * from finish();
rollback;
