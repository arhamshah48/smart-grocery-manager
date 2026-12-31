-- Who can read and change groceries, and that nobody can reach another household's.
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


select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
insert into remembered values ('milk', pg_temp.add('Milk', 2, 'l', 'refrigerator', current_date + 3));
reset role;

select plan(47);

-- Signed out
set local role anon;
select throws_ok('select * from public.products', '42501', null, 'anon cannot read products');
select throws_ok('select * from public.inventory_items', '42501', null, 'anon cannot read the inventory');
select throws_ok('select * from public.product_stock', '42501', null, 'anon cannot read stock');
select throws_ok(
  $$select public.consume_inventory_batch(gen_random_uuid(), gen_random_uuid(), 1, 'item')$$,
  '42501', null, 'anon cannot use groceries'
);
reset role;

-- Every household starts with its own categories and places
select is((select count(*)::int from public.product_categories where household_id = '22222222-0000-4000-8000-000000000001'), 13, 'a new household gets 13 categories');
select is((select count(*)::int from public.storage_locations where household_id = '22222222-0000-4000-8000-000000000001'), 5, 'and 5 places');
select is_empty(
  $$select * from public.activity_logs
    where household_id = '22222222-0000-4000-8000-000000000001' and action in ('category.added', 'location.added')$$,
  'which are not reported as news'
);

-- A viewer reads but changes nothing
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is((select count(*)::int from public.inventory_items), 1, 'a viewer sees the inventory');
select is((select count(*)::int from public.inventory_movements), 1, 'a viewer sees the history');
select throws_ok($$select pg_temp.add('Bread', 1, 'item')$$, 'P0001', 'forbidden', 'a viewer cannot add');
select throws_ok(
  $$select public.consume_inventory_batch(pg_temp.the('milk'), gen_random_uuid(), 1, 'l')$$, 'P0001', 'forbidden', 'a viewer cannot use'
);
select throws_ok(
  $$select public.discard_inventory_batch(pg_temp.the('milk'), gen_random_uuid(), 1, 'l', 'other')$$, 'P0001', 'forbidden', 'a viewer cannot throw out'
);
select throws_ok(
  $$select public.adjust_inventory_batch(pg_temp.the('milk'), gen_random_uuid(), 1, 'l')$$, 'P0001', 'forbidden', 'a viewer cannot correct'
);
select throws_ok(
  $$select public.remove_inventory_batch(pg_temp.the('milk'), gen_random_uuid())$$, 'P0001', 'forbidden', 'a viewer cannot remove'
);
select throws_ok(
  $$select public.transfer_inventory_batch(pg_temp.the('milk'), gen_random_uuid(), pg_temp.place('freezer'), 1, 'l')$$,
  'P0001', 'forbidden', 'a viewer cannot move'
);
select throws_ok(
  $$select public.undo_inventory_movement((select id from public.inventory_movements), gen_random_uuid())$$, 'P0001', 'forbidden', 'a viewer cannot undo'
);
select throws_ok(
  $$select public.update_inventory_batch(pg_temp.the('milk'), 'none')$$, 'P0001', 'forbidden', 'a viewer cannot edit details'
);
select throws_ok(
  $$select public.update_product(pg_temp.product('Milk'), 'Oat milk', pg_temp.category('dairy'), 'l')$$, 'P0001', 'forbidden', 'a viewer cannot edit a product'
);
select throws_ok($$select public.remove_product(pg_temp.product('Milk'))$$, 'P0001', 'forbidden', 'a viewer cannot remove a product');

-- A member changes groceries, but only through the functions, and not the household's lists
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select lives_ok($$select public.consume_inventory_batch(pg_temp.the('milk'), gen_random_uuid(), 0.5, 'l')$$, 'a member uses some');
select throws_ok($$update public.inventory_batches set quantity = 99$$, '42501', null, 'nobody edits an amount directly');
select throws_ok($$delete from public.inventory_batches$$, '42501', null, 'nobody deletes a batch');
select throws_ok($$update public.products set name = 'x'$$, '42501', null, 'nobody edits a product directly');
select throws_ok($$delete from public.inventory_movements$$, '42501', null, 'nobody deletes history');
select throws_ok($$update public.inventory_movements set actor_name = 'x'$$, '42501', null, 'nobody rewrites history');
select throws_ok(
  $$select private.record_movement(b, 'adjusted', 5, gen_random_uuid()) from public.inventory_batches as b$$, '42501', null,
  'the unchecked helper cannot be called'
);
select throws_ok(
  $$insert into public.product_categories (household_id, name) values ('22222222-0000-4000-8000-000000000001', 'Pets')$$,
  '42501', null, 'a member cannot add a category'
);
select throws_ok($$select public.remove_product_category(pg_temp.category('snacks'))$$, 'P0001', 'forbidden', 'a member cannot remove a category');
select throws_ok($$select public.remove_storage_location(pg_temp.place('cabinet'))$$, 'P0001', 'forbidden', 'a member cannot remove a place');
update public.household_preferences set soon_days = 30;
select is((select max(soon_days)::int from public.household_preferences), 7, 'a member cannot change the date warnings');

-- An administrator changes the lists
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select lives_ok(
  $$insert into public.product_categories (household_id, name) values ('22222222-0000-4000-8000-000000000001', 'Pets')$$, 'an administrator adds a category'
);
select throws_ok(
  $$insert into public.product_categories (household_id, name) values ('22222222-0000-4000-8000-000000000001', 'pets')$$,
  '23505', null, 'but not the same one twice'
);
select throws_ok(
  $$insert into public.product_categories (household_id, name) values ('22222222-0000-4000-8000-000000000009', 'Theirs')$$,
  '42501', null, 'nor in another household'
);
select throws_ok(
  $$insert into public.storage_locations (household_id, name, key) values ('22222222-0000-4000-8000-000000000001', 'Fake', 'x')$$,
  '42501', null, 'the key of a built-in place cannot be claimed'
);
select lives_ok($$update public.household_preferences set urgent_days = 3, soon_days = 10$$, 'an administrator changes the date warnings');
select throws_ok($$update public.household_preferences set urgent_days = 10$$, '23514', null, 'urgent has to be sooner than soon');

-- Someone from another household, using real IDs
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty('select * from public.products', 'a stranger sees no products');
select is_empty('select * from public.inventory_items', 'no inventory');
select is_empty('select * from public.product_stock', 'no stock');
select is_empty('select * from public.inventory_movements', 'and no history');
select is((select count(*)::int from public.storage_locations), 5, 'only their own places');
select throws_ok($$select pg_temp.add('Bread', 1, 'item')$$, 'P0001', 'not_found', 'a stranger cannot add');
select throws_ok(
  $$select public.consume_inventory_batch(pg_temp.the('milk'), gen_random_uuid(), 1, 'l')$$, 'P0001', 'not_found', 'a stranger cannot use, and is not told it exists'
);
select throws_ok(
  $$select public.add_inventory_batch('22222222-0000-4000-8000-000000000009', gen_random_uuid(), 'Bread', pg_temp.place('pantry', '1'), 1, 'item')$$,
  'P0001', 'location_not_found', 'a stranger cannot store things in this household'
);
select throws_ok(
  $$select public.add_inventory_batch('22222222-0000-4000-8000-000000000009', gen_random_uuid(), 'Bread', pg_temp.place('pantry', '9'), 1, 'item', pg_temp.category('bakery', '1'))$$,
  '23503', null, 'nor use its categories'
);
select throws_ok($$select public.remove_storage_location(pg_temp.place('cabinet', '1'))$$, 'P0001', 'not_found', 'nor remove its places');
reset role;
select is(pg_temp.amount(pg_temp.the('milk')), 1.5, 'after all that, only the member''s use counted');

select * from finish();
rollback;
