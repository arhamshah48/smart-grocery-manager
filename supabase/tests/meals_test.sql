-- Meal plans, favourites, cooking, notifications and who hears about changes.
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


create function pg_temp.place() returns uuid language sql security definer as $$
  select id from public.storage_locations where household_id = '22222222-0000-4000-8000-000000000001' order by sort_order limit 1;
$$;
create function pg_temp.product(p_name text) returns uuid language sql security definer as $$
  select id from public.products where name = p_name and household_id = '22222222-0000-4000-8000-000000000001';
$$;
create function pg_temp.total(p_name text) returns text language sql security definer as $$
  select string_agg(b.quantity::text || b.unit, ' ' order by b.use_by_date nulls last)
  from public.inventory_batches as b where b.product_id = pg_temp.product(p_name);
$$;
-- A meal with the number given, today.
create function pg_temp.meal(p_number integer) returns uuid language sql as $$
  select ('44444444-0000-4000-8000-' || lpad(p_number::text, 12, '0'))::uuid;
$$;
create function pg_temp.meal_json(p_number integer, p_changes jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', pg_temp.meal(p_number), 'planned_on', current_date,
    'meal_type', 'dinner', 'title', ' Leftovers ', 'servings', 2) || p_changes);
$$;
create function pg_temp.stock(p_name text, p_quantity numeric, p_unit text, p_date date, p_type text default 'best_before')
returns void language sql security definer as $$
  select public.add_inventory_batch(
    p_household_id => '22222222-0000-4000-8000-000000000001', p_request_id => gen_random_uuid(),
    p_product_name => p_name, p_location_id => pg_temp.place(), p_quantity => p_quantity,
    p_unit => p_unit::public.measurement_unit, p_date_type => p_type::public.batch_date_type, p_use_by_date => p_date
  );
$$;
create function pg_temp.messages(p_topic text) returns bigint language sql security definer as $$
  select count(*) from realtime.messages where topic = p_topic;
$$;
-- What someone hears who listens to a topic, as the live service would decide it.
create function pg_temp.hears(p_topic text) returns boolean language plpgsql as $$
begin
  perform set_config('realtime.topic', p_topic, true);
  return exists (select 1 from realtime.messages where topic = p_topic);
end;
$$;
grant execute on function
  pg_temp.place(), pg_temp.product(text), pg_temp.total(text), pg_temp.meal(integer), pg_temp.meal_json(integer, jsonb),
  pg_temp.stock(text, numeric, text, date, text), pg_temp.messages(text), pg_temp.hears(text)
to public;

select plan(47);

-- Planning
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is(public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(1)), 1, 'a member plans a meal');
select is(public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(1)), 0, 'sending it again adds nothing');
select results_eq($$select title, created_by from public.meal_plans$$, $$values ('Leftovers', '11111111-0000-4000-8000-000000000003'::uuid)$$, 'it keeps its name and who planned it');
select is(public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(2, '{"recipe_id": "c0000000-0000-4000-8000-000000000001", "title": "Something else"}')), 1, 'a meal can be one of the app''s recipes');
select is((select title from public.meal_plans where id = pg_temp.meal(2)), 'Palak paneer', 'and then has the recipe''s name');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(3, '{"title": " "}'))$$, '23514', null, 'a meal needs a name');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(3, '{"servings": 0}'))$$, '23514', null, 'and someone to eat it');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(3, '{"planned_on": "2099-01-01"}'))$$, 'P0001', 'invalid', 'on a day that isn''t a typing mistake');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(3, '{"recipe_id": "33333333-0000-4000-8000-000000000001"}'))$$, 'P0001', 'not_found', 'a recipe has to exist');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', '[]')$$, 'P0001', 'invalid', 'an empty plan is refused');
select lives_ok($$select public.update_meal(pg_temp.meal(1), current_date + 1, 'lunch', 4, p_title => 'Soup')$$, 'a meal can be changed');
select results_eq($$select title, planned_on, meal_type::text, servings from public.meal_plans where id = pg_temp.meal(1)$$, $$values ('Soup', current_date + 1, 'lunch', 4::smallint)$$, 'in every way');
select is((select count(*) from public.activity_logs where action = 'meals.planned'), 1::bigint, 'an hour of planning is one line in the history');
select throws_ok($$insert into public.meal_plans (id, household_id, planned_on, meal_type, title, servings) values (gen_random_uuid(), '22222222-0000-4000-8000-000000000001', current_date, 'lunch', 'Sneaky', 1)$$, '42501', null, 'meals can''t be written directly');

select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is((select count(*) from public.meal_plans), 2::bigint, 'a viewer sees the plan');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(4))$$, 'P0001', 'forbidden', 'but can''t add to it');
select throws_ok($$select public.remove_meal(pg_temp.meal(1))$$, 'P0001', 'forbidden', 'or take from it');
select throws_ok($$select public.cook_meal(pg_temp.meal(1), '[]')$$, 'P0001', 'forbidden', 'or cook it');

select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty($$select 1 from public.meal_plans$$, 'another household doesn''t see it');
select throws_ok($$select public.update_meal(pg_temp.meal(1), current_date, 'lunch', 1, p_title => 'Mine')$$, 'P0001', 'not_found', 'or change it');
select throws_ok($$select public.remove_meal(pg_temp.meal(1))$$, 'P0001', 'not_found', 'or remove it');
select throws_ok($$select public.cook_meal(pg_temp.meal(1), '[]')$$, 'P0001', 'not_found', 'or cook it');
select throws_ok($$select public.undo_cooking(pg_temp.meal(1))$$, 'P0001', 'not_found', 'or undo it');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000009', pg_temp.meal_json(1))$$, 'P0001', 'not_found', 'even by using its ID');
select throws_ok($$select public.add_meals('22222222-0000-4000-8000-000000000001', pg_temp.meal_json(5))$$, 'P0001', 'not_found', 'nobody plans another household''s meals');

-- Favourites
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select lives_ok($$select public.set_favourite_recipe('22222222-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', true) from generate_series(1, 2)$$, 'a recipe becomes a favourite, once');
select is((select count(*) from public.favourite_recipes), 1::bigint, 'and is kept');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty($$select 1 from public.favourite_recipes$$, 'another household doesn''t see that');
select throws_ok($$select public.set_favourite_recipe('22222222-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', false)$$, 'P0001', 'not_found', 'or change it');

-- Cooking
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select pg_temp.stock('Spinach', 1, 'kg', current_date + 9), pg_temp.stock('Spinach', 200, 'g', current_date + 1),
  pg_temp.stock('Spinach', 500, 'g', current_date - 5, 'expiry'), pg_temp.stock('Eggs', 6, 'item', current_date + 9);
select throws_ok(
  $$select public.cook_meal(pg_temp.meal(2), jsonb_build_array(
    jsonb_build_object('product_id', pg_temp.product('Spinach'), 'quantity', 300, 'unit', 'g'),
    jsonb_build_object('product_id', pg_temp.product('Eggs'), 'quantity', 7, 'unit', 'item')))$$,
  'P0001', 'not_enough', 'more than there is can''t be used');
select is(pg_temp.total('Spinach'), '500.000g 200.000g 1.000kg', 'and then nothing is');
select throws_ok($$select public.cook_meal(pg_temp.meal(2), jsonb_build_array(jsonb_build_object('product_id', pg_temp.product('Eggs'), 'quantity', 100, 'unit', 'g')))$$, 'P0001', 'not_enough', 'items aren''t weighed');
select lives_ok(
  $$select public.cook_meal(pg_temp.meal(2), jsonb_build_array(
    jsonb_build_object('product_id', pg_temp.product('Spinach'), 'quantity', 300, 'unit', 'g'),
    jsonb_build_object('product_id', pg_temp.product('Eggs'), 'quantity', 2, 'unit', 'item'))) from generate_series(1, 2)$$,
  'a meal is cooked, once');
select is(pg_temp.total('Spinach'), '500.000g 0.000g 0.900kg', 'what has to be used first goes first, and nothing that has expired');
select is(pg_temp.total('Eggs'), '4.000item', 'and the eggs are counted');
select throws_ok($$select public.update_meal(pg_temp.meal(2), current_date, 'lunch', 1, p_title => 'Later')$$, 'P0001', 'already_cooked', 'a cooked meal stays as it was');
select lives_ok($$select public.undo_cooking(pg_temp.meal(2)) from generate_series(1, 2)$$, 'a mistake can be undone');
select is(pg_temp.total('Spinach') || ' ' || pg_temp.total('Eggs'), '500.000g 200.000g 1.000kg 6.000item', 'and everything is back');
select lives_ok($$select public.cook_meal(pg_temp.meal(2), jsonb_build_array(jsonb_build_object('product_id', pg_temp.product('Eggs'), 'quantity', 2, 'unit', 'item')))$$, 'it can be cooked again');
select public.consume_inventory_batch(b.id, gen_random_uuid(), 1, 'item') from public.inventory_batches as b where b.product_id = pg_temp.product('Eggs');
select throws_ok($$select public.undo_cooking(pg_temp.meal(2))$$, 'P0001', 'cannot_undo', 'but not undone once something else changed');

-- Notifications
select lives_ok($$select public.mark_notifications_read('22222222-0000-4000-8000-000000000001', '{a,a,b}')$$, 'someone has seen two notifications');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select is_empty($$select 1 from public.notification_reads$$, 'which says nothing about anyone else');

-- Live updates
select cmp_ok(pg_temp.messages('household:22222222-0000-4000-8000-000000000001'), '>', 0::bigint, 'changes are announced');
select ok(pg_temp.hears('household:22222222-0000-4000-8000-000000000001'), 'and members hear them');
select throws_ok($$select realtime.send('{}', 'changed', 'household:22222222-0000-4000-8000-000000000001', true); insert into realtime.messages (topic, extension) values ('household:22222222-0000-4000-8000-000000000001', 'broadcast')$$, '42501', null, 'nobody can announce one themselves');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select ok(not pg_temp.hears('household:22222222-0000-4000-8000-000000000001'), 'another household doesn''t');
select is_empty($$select 1 from realtime.messages where topic like 'household:22222222-0000-4000-8000-000000000001%'$$, 'whatever it listens to');

select * from finish();
rollback;
