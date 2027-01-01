-- Splitting a bill: who may do it, who sees it, and what is refused.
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

select plan(24);

create function pg_temp.split(p_request text, p_people uuid[], p_total numeric default 30, p_household uuid default '22222222-0000-4000-8000-000000000001')
returns uuid language sql as $$
  select public.create_bill_split(p_household, p_request::uuid, '2026-12-30', p_total, p_people, 'Corner Shop');
$$;
grant execute on function pg_temp.split(text, uuid[], numeric, uuid) to public;
create function pg_temp.person(p_number integer) returns uuid language sql as $$
  select ('11111111-0000-4000-8000-00000000000' || p_number)::uuid;
$$;
grant execute on function pg_temp.person(integer) to public;

-- Who may split
select pg_temp.act_as(pg_temp.person(4));
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000001', array[pg_temp.person(1), pg_temp.person(4)])$$, 'P0001', 'forbidden', 'a viewer can''t split a bill');
select throws_ok($$select public.count_bill_reading('22222222-0000-4000-8000-000000000001')$$, 'P0001', 'forbidden', 'or have one read');
select pg_temp.act_as(pg_temp.person(9));
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000001', array[pg_temp.person(1), pg_temp.person(2)])$$, 'P0001', null, 'nor can a stranger');
select pg_temp.act_as(pg_temp.person(3));
select lives_ok($$select public.count_bill_reading('22222222-0000-4000-8000-000000000001')$$, 'a member can have a bill read');
select lives_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000001', array[pg_temp.person(3), pg_temp.person(4)])$$, 'and split one');
select is(
  pg_temp.split('33333333-0000-4000-8000-000000000001', array[pg_temp.person(3), pg_temp.person(4)]),
  (select id from public.bill_splits), 'asking again gives the same split');
select is((select currency_code from public.bill_splits), 'CAD', 'in the household''s money');
select is((select array_agg(user_id order by position) from public.bill_split_people), array[pg_temp.person(3), pg_temp.person(4)], 'in the order given');

-- What is refused
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000002', array[pg_temp.person(3)])$$, 'P0001', 'invalid', 'one person is no split');
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000002', array[pg_temp.person(3), pg_temp.person(3)])$$, 'P0001', 'invalid', 'nor is the same person twice');
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000002', array[pg_temp.person(3), pg_temp.person(9)])$$, 'P0001', 'invalid', 'only people in the household');
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000002', null)$$, 'P0001', 'invalid', 'and somebody');
select throws_ok($$select pg_temp.split('33333333-0000-4000-8000-000000000002', array[pg_temp.person(3), pg_temp.person(4)], 0)$$, '23514', null, 'a total is more than nothing');
select throws_ok($$insert into public.bill_splits (household_id, request_id, billed_on, total, currency_code) values ('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-30', 5, 'CAD')$$, '42501', null, 'nobody writes to the table directly');

-- Who sees it
select pg_temp.act_as(pg_temp.person(9));
select is_empty($$select 1 from public.bill_splits union all select 1 from public.bill_split_people$$, 'another household sees nothing');
select pg_temp.act_as(pg_temp.person(4));
select is((select count(*) from public.bill_splits), 1::bigint, 'a viewer who shares the bill sees it, though money is hidden from them');
select is((select count(*) from public.bill_split_people), 2::bigint, 'and who else does');
select pg_temp.act_as(pg_temp.person(1));
select pg_temp.split('33333333-0000-4000-8000-000000000003', array[pg_temp.person(1), pg_temp.person(2)]);
select is((select count(*) from public.bill_splits), 2::bigint, 'whoever sees money sees them all');
select pg_temp.act_as(pg_temp.person(4));
select is((select count(*) from public.bill_splits), 1::bigint, 'the viewer doesn''t see one they have no part in');

-- Deleting
select throws_ok($$select public.delete_bill_split((select id from public.bill_splits))$$, 'P0001', 'forbidden', 'sharing a bill isn''t enough to delete it');
select pg_temp.act_as(pg_temp.person(9));
select throws_ok(format('select public.delete_bill_split(%L)', gen_random_uuid()), 'P0001', 'not_found', 'nothing to delete');
select pg_temp.act_as(pg_temp.person(3));
select throws_ok($$select public.delete_bill_split((select s.id from public.bill_splits as s join public.bill_split_people as p on p.split_id = s.id where p.user_id = pg_temp.person(1)))$$, 'P0001', 'forbidden', 'a member can''t delete someone else''s');
select lives_ok($$select public.delete_bill_split((select s.id from public.bill_splits as s join public.bill_split_people as p on p.split_id = s.id where p.user_id = pg_temp.person(3)))$$, 'but can delete their own');

-- Leaving the household ends it, also for someone who shares the bill
reset role;
delete from public.household_members where user_id = pg_temp.person(2);
select pg_temp.act_as(pg_temp.person(2));
select is_empty($$select 1 from public.bill_splits$$, 'someone who left sees none');

select * from finish();
rollback;
