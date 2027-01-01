-- Price alerts: who may have them, when to look again, and what counts as a drop.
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

update public.household_preferences set price_city = 'Ottawa, ON'
where household_id = '22222222-0000-4000-8000-000000000001';

select plan(36);

create function pg_temp.person(p_number integer) returns uuid language sql as $$
  select ('11111111-0000-4000-8000-00000000000' || p_number)::uuid;
$$;
create function pg_temp.add(p_name text) returns uuid language sql as $$
  select public.add_price_alert('22222222-0000-4000-8000-000000000001', p_name);
$$;
create function pg_temp.alert(p_name text default 'Olive oil') returns public.price_alerts language sql as $$
  select a from public.price_alerts as a where a.name = p_name;
$$;
create function pg_temp.look(p_value numeric, p_unit text default 'ml', p_city text default 'Ottawa, ON')
returns boolean language sql as $$
  select public.save_price_check((pg_temp.alert()).id, p_city, case when p_value is not null then jsonb_build_object(
    'currency_code', 'CAD', 'store', 'Walmart', 'product', 'Olive Oil', 'price', p_value * 10,
    'pack_quantity', 1, 'pack_unit', 'l', 'is_pack_estimate', false, 'value', p_value, 'value_unit', p_unit) end);
$$;
create function pg_temp.due() returns bigint language sql as $$
  select count(*) from public.start_price_check('22222222-0000-4000-8000-000000000001');
$$;
-- As if the last look was that long ago.
create function pg_temp.wait(p_time interval) returns void language sql security definer as $$
  update public.price_alerts set attempted_at = attempted_at - p_time, checked_at = checked_at - p_time;
$$;
grant execute on all functions in schema pg_temp to public;

-- Who may have them
select pg_temp.act_as(pg_temp.person(4));
select throws_ok($$select pg_temp.add('Olive oil')$$, 'P0001', 'forbidden', 'a viewer can''t add an alert');
select throws_ok($$select pg_temp.due()$$, 'P0001', 'forbidden', 'or start a look at the prices');
select pg_temp.act_as(pg_temp.person(9));
select throws_ok($$select pg_temp.add('Olive oil')$$, 'P0001', null, 'nor can a stranger');
select throws_ok($$select public.add_price_alert('22222222-0000-4000-8000-000000000009', 'Olive oil')$$, 'P0001', 'prices_off', 'store prices have to be on');
select pg_temp.act_as(pg_temp.person(3));
select lives_ok($$select pg_temp.add(' Olive oil ')$$, 'a member can');
select is(pg_temp.add('OLIVE OIL'), (pg_temp.alert()).id, 'and the same thing twice is one alert');
select throws_ok($$select pg_temp.add('  ')$$, '23514', null, 'it needs a name');
select throws_ok($$insert into public.price_alerts (household_id, name) values ('22222222-0000-4000-8000-000000000001', 'Past the limit')$$, '42501', null, 'there is no way around the function');
select throws_ok($$update public.price_alerts set dropped_from = 99$$, '42501', null, 'nor to make up a drop');

-- When to look
select is(pg_temp.due(), 1::bigint, 'a new one is looked up');
select is(pg_temp.due(), 0::bigint, 'and only once at a time');
select pg_temp.wait('61 minutes');
select is(pg_temp.due(), 1::bigint, 'without an answer it is tried again after an hour');

-- What a drop is
select is(pg_temp.look(1.00), false, 'the first price is no drop');
select pg_temp.wait('2 hours');
select is(pg_temp.due(), 0::bigint, 'a price is good for a day');
select pg_temp.wait('1 day');
select is(pg_temp.due(), 1::bigint, 'and then looked up again');
select is(pg_temp.look(0.97), false, 'a few cents isn''t worth saying');
select is(pg_temp.look(0.94), true, 'small steps add up');
select is((pg_temp.alert()).dropped_from, 1.0000, 'and are told from where they started');
select isnt((pg_temp.alert()).dropped_on, null, 'with the day');
select is(pg_temp.look(0.94), false, 'the same price isn''t news again');
select is((pg_temp.alert()).dropped_from, 1.0000, 'and stays cheaper');
select is(pg_temp.look(0.80), true, 'another drop is');
select is((pg_temp.alert()).dropped_from, 0.9400, 'from the price before it');
select is(pg_temp.look(0.92), false, 'going up is no drop');
select is((pg_temp.alert()).dropped_from, null, 'and ends the last one');
select is(pg_temp.look(0.85), true, 'the next is held against the higher price');
select is(pg_temp.look(null), false, 'a store can run out');
select is((pg_temp.alert()).store, null, 'and then there is no price');
select is(pg_temp.look(0.10, 'each'), false, 'a price measured another way can''t be compared');
select pg_temp.look(1.00);
select is(pg_temp.look(0.50, 'ml', 'Toronto, ON'), false, 'nor one from another city');
select throws_ok($$select pg_temp.look(-1)$$, '23514', null, 'nonsense is refused');

-- Who sees and removes them
select pg_temp.act_as(pg_temp.person(4));
select is((select count(*) from public.price_alerts), 1::bigint, 'a viewer sees it');
select throws_ok(format('select public.remove_price_alert(%L)', (pg_temp.alert()).id), 'P0001', 'forbidden', 'and can''t remove it');
select set_config('test.alert', (pg_temp.alert()).id::text, true);
select pg_temp.act_as(pg_temp.person(9));
select is((select count(*) from public.price_alerts) + (select count(*) from public.watched_prices), 0::bigint, 'a stranger sees nothing');
select throws_ok($$select public.save_price_check(current_setting('test.alert')::uuid, 'Ottawa, ON')$$, 'P0001', null, 'and can''t write a price');
select pg_temp.act_as(pg_temp.person(3));
select public.remove_price_alert((pg_temp.alert()).id);
select is((select count(*) from public.price_alerts), 0::bigint, 'a member removes it');

select * from finish();
rollback;
