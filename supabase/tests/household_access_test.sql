-- Who can read and change each household table directly through the API.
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
insert into public.household_members (id, household_id, user_id, role) values
  ('33333333-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'owner'),
  ('33333333-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002', 'administrator'),
  ('33333333-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'member'),
  ('33333333-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 'viewer'),
  ('33333333-0000-4000-8000-000000000009', '22222222-0000-4000-8000-000000000009', '11111111-0000-4000-8000-000000000009', 'owner');
insert into public.household_invitations (id, household_id, email, role, token_hash, invited_by, expires_at) values
  ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', 'guest@test.example', 'member', '\x01', '11111111-0000-4000-8000-000000000001', now() + interval '1 day');
insert into public.activity_logs (household_id, actor_name, action, entity_type) values
  ('22222222-0000-4000-8000-000000000001', 'Olive Owner', 'household.created', 'household');

select plan(44);

-- Signed out: stopped before any policy runs.
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select * from public.households', '42501', null, 'anon cannot read households');
select throws_ok('select * from public.household_members', '42501', null, 'anon cannot read members');
select throws_ok('select * from public.household_invitations', '42501', null, 'anon cannot read invitations');
select throws_ok('select * from public.activity_logs', '42501', null, 'anon cannot read activity');
reset role;

-- A stranger who knows every ID in the household.
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select results_eq('select name from public.households', array['Elsewhere'], 'a stranger sees only their own household');
select is_empty($$select * from public.households where id = '22222222-0000-4000-8000-000000000001'$$, 'knowing a household ID reveals nothing');
select is_empty($$select * from public.household_preferences where household_id = '22222222-0000-4000-8000-000000000001'$$, 'a stranger reads no preferences');
select is_empty($$select * from public.household_members where household_id = '22222222-0000-4000-8000-000000000001'$$, 'a stranger reads no members');
select is_empty($$select id from public.household_invitations$$, 'a stranger reads no invitations');
select is_empty($$select * from public.activity_logs where household_id = '22222222-0000-4000-8000-000000000001'$$, 'a stranger reads no activity');
select results_eq('select display_name from public.profiles', array['Sky Stranger'], 'a stranger sees only their own profile');
select is_empty($$update public.households set name = 'Taken' where id = '22222222-0000-4000-8000-000000000001' returning id$$, 'a stranger cannot rename the household');
select is_empty($$update public.household_preferences set week_starts_on = 3 where household_id = '22222222-0000-4000-8000-000000000001' returning household_id$$, 'a stranger cannot change preferences');
select is_empty($$delete from public.households where id = '22222222-0000-4000-8000-000000000001' returning id$$, 'a stranger cannot delete the household');
select is_empty($$update public.profiles set display_name = 'Taken' where id = '11111111-0000-4000-8000-000000000001' returning id$$, 'a stranger cannot rename someone else');

-- Viewer: reads, never writes.
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select results_eq('select name from public.households', array['Home'], 'a viewer sees the household');
select results_eq('select count(*)::int from public.household_members', array[4], 'a viewer sees who belongs to it');
select results_eq('select count(*)::int from public.profiles', array[4], 'a viewer sees housemates and nobody else');
select results_eq('select count(*)::int from public.activity_logs', array[1], 'a viewer sees activity');
select is_empty('select id from public.household_invitations', 'a viewer cannot see invitations');
select is_empty($$update public.households set name = 'Changed' returning id$$, 'a viewer cannot rename the household');
select is_empty($$update public.household_preferences set week_starts_on = 3 returning household_id$$, 'a viewer cannot change preferences');
select is_empty('delete from public.households returning id', 'a viewer cannot delete the household');

-- Member: no household administration.
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is_empty($$update public.households set name = 'Changed' returning id$$, 'a member cannot rename the household');
select is_empty('select id from public.household_invitations', 'a member cannot see invitations');
select is_empty('delete from public.households returning id', 'a member cannot delete the household');

-- Administrator: settings yes, deletion no.
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select results_eq($$update public.households set name = 'Our home' returning name$$, array['Our home'], 'an administrator renames the household');
select results_eq($$update public.household_preferences set week_starts_on = 1 returning week_starts_on$$, array[1::smallint], 'an administrator changes preferences');
select results_eq('select email from public.household_invitations', array['guest@test.example'], 'an administrator sees invitations');
select is_empty('delete from public.households returning id', 'an administrator cannot delete the household');

-- Nobody writes membership, invitations or history directly, not even an owner.
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select throws_ok($$insert into public.households (name, country_code, currency_code, locale, timezone) values ('X', 'CA', 'CAD', 'en-CA', 'UTC')$$, '42501', null, 'households are not inserted directly');
select throws_ok($$insert into public.household_members (household_id, user_id, role) values ('22222222-0000-4000-8000-000000000009', '11111111-0000-4000-8000-000000000001', 'owner')$$, '42501', null, 'nobody can add themselves to a household');
select throws_ok($$update public.household_members set role = 'owner'$$, '42501', null, 'roles are not updated directly');
select throws_ok('delete from public.household_members', '42501', null, 'members are not deleted directly');
select throws_ok($$insert into public.activity_logs (household_id, actor_name, action, entity_type) values ('22222222-0000-4000-8000-000000000001', 'Someone', 'a.b', 'x')$$, '42501', null, 'activity cannot be forged');
select throws_ok('delete from public.activity_logs', '42501', null, 'activity cannot be erased');
select throws_ok('select token_hash from public.household_invitations', '42501', null, 'invitation secrets cannot be read');
select throws_ok($$update public.households set id = gen_random_uuid()$$, '42501', null, 'a household ID cannot change');

-- Profiles.
select results_eq($$update public.profiles set display_name = 'Olive O' where id = '11111111-0000-4000-8000-000000000001' returning display_name$$, array['Olive O'], 'people rename themselves');
select is_empty($$update public.profiles set display_name = 'Taken' where id = '11111111-0000-4000-8000-000000000003' returning id$$, 'an owner cannot rename a housemate');

-- Invalid values are refused by the database too.
select throws_ok($$update public.households set timezone = 'Mars/Olympus'$$, '23514', null, 'an unknown time zone is refused');

select results_eq('delete from public.households returning id', array['22222222-0000-4000-8000-000000000001'::uuid], 'an owner deletes the household');
reset role;
select results_eq('select name from public.households where id::text like ''22222222%''', array['Elsewhere'], 'the denied changes left the other household intact');

select * from finish();
rollback;
