-- Store prices: who turns them on, and how often they can be looked up.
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

select plan(13);

-- Turning them on
select is((select price_city from public.household_preferences where household_id = '22222222-0000-4000-8000-000000000001'), null, 'off until someone asks for them');
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
update public.household_preferences set price_city = 'Ottawa, ON';
select is((select price_city from public.household_preferences), null, 'a member can''t turn them on');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
update public.household_preferences set price_city = 'Vancouver, BC' where household_id = '22222222-0000-4000-8000-000000000001';
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select is((select price_city from public.household_preferences), null, 'nor can another household''s owner');
select lives_ok($$update public.household_preferences set price_city = 'Ottawa, ON'$$, 'an administrator can');
select is((select price_city from public.household_preferences), 'Ottawa, ON', 'and it is kept');
select throws_ok($$update public.household_preferences set price_city = '  '$$, '23514', null, 'a city has a name');
select throws_ok($$update public.household_preferences set price_city = repeat('a', 61)$$, '23514', null, 'of a sensible length');
select lives_ok($$update public.household_preferences set price_city = null$$, 'and they can be turned off again');

-- Looking them up
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select lives_ok($$select public.count_price_lookup('22222222-0000-4000-8000-000000000001')$$, 'a viewer can look up prices');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.count_price_lookup('22222222-0000-4000-8000-000000000001')$$, 'P0001', 'not_found', 'a stranger learns nothing');
reset role;
update private.rate_limits set hits = 300 where bucket = 'prices.lookup' and user_id = '11111111-0000-4000-8000-000000000004';
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select throws_ok($$select public.count_price_lookup('22222222-0000-4000-8000-000000000001')$$, 'P0001', 'rate_limited', 'lookups are limited, to be fair to a free service');
reset role;
select ok(not has_function_privilege('anon', 'public.count_price_lookup(uuid)', 'execute'), 'nobody without an account can');
select ok(not has_function_privilege('anon', 'private.count_price_lookup(uuid)', 'execute'), 'not by the back door either');

select * from finish();
rollback;
