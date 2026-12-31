-- The functions that create households and manage the people in them.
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
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('11111111-0000-4000-8000-000000000005', 'guest@test.example', now(), '{"display_name": "Gus Guest"}'),
  ('11111111-0000-4000-8000-000000000006', 'unconfirmed@test.example', null, '{}');

create temporary table tokens (name text primary key, token text);
grant all on table tokens to authenticated;

select plan(52);

-- Sign-up.
select is((select display_name from public.profiles where id = '11111111-0000-4000-8000-000000000005'), 'Gus Guest', 'signing up creates a profile');
select is((select display_name from public.profiles where id = '11111111-0000-4000-8000-000000000006'), 'New member', 'a missing name never blocks sign-up or reveals the address');

-- Creating a household.
select pg_temp.act_as('11111111-0000-4000-8000-000000000005');
select isnt(public.create_household('  Cottage ', 'CA', 'CAD', 'en-CA', 'America/Halifax', 'metric', 0::smallint), null, 'anyone signed in can create a household');
select results_eq('select name from public.households', array['Cottage'], 'the name is trimmed and the creator can see it');
select results_eq('select role from public.household_members', array['owner'::public.household_role], 'the creator is its owner');
select results_eq('select measurement_system from public.household_preferences', array['metric'], 'preferences are created with it');
select results_eq('select action from public.activity_logs', array['household.created'], 'it is recorded');
select throws_ok($$select public.create_household('  ', 'CA', 'CAD', 'en-CA', 'UTC', 'metric', 0::smallint)$$, '23514', null, 'a blank name is refused');

-- Settings change together, under the caller's own rights.
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.update_household_settings('22222222-0000-4000-8000-000000000001', 'Changed', 'CA', 'CAD', 'en-CA', 'UTC', 'imperial', 2::smallint)$$, 'P0001', 'forbidden', 'a member cannot change settings');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select throws_ok($$select public.update_household_settings('22222222-0000-4000-8000-000000000001', 'Changed', 'CA', 'CAD', 'en-CA', 'UTC', 'furlongs', 2::smallint)$$, '23514', null, 'an invalid preference is refused');
select results_eq('select name from public.households', array['Home'], 'and leaves the name as it was');
select lives_ok($$select public.update_household_settings('22222222-0000-4000-8000-000000000001', 'Home', 'CA', 'CAD', 'en-CA', 'America/Winnipeg', 'imperial', 1::smallint)$$, 'an administrator changes settings');

-- Inviting.
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'a@test.example', 'viewer')$$, 'P0001', 'forbidden', 'a member cannot invite');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'a@test.example', 'viewer')$$, 'P0001', 'not_found', 'a stranger cannot invite or learn the household exists');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'a@test.example', 'administrator')$$, 'P0001', 'forbidden', 'an administrator cannot invite an administrator');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'Member@Test.example', 'viewer')$$, 'P0001', 'already_member', 'someone who already belongs cannot be invited');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'not an email', 'viewer')$$, '23514', null, 'an invalid address is refused');
insert into tokens select 'first', token from public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'Guest@Test.example', 'member');
insert into tokens select 'second', token from public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'guest@test.example', 'member');
select results_eq('select count(*)::int from public.household_invitations', array[1], 'inviting an address again replaces the old link');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'a@test.example', 'owner')$$, 'P0001', 'forbidden', 'nobody can be invited as an owner');

-- Accepting.
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select results_eq($$select household_name, status, email_matches from public.preview_household_invitation((select token from tokens where name = 'second'))$$, $$values ('Home', 'pending', false)$$, 'someone else holding the link sees that it is not theirs');
select throws_ok($$select public.accept_household_invitation((select token from tokens where name = 'second'))$$, 'P0001', 'invitation_email_mismatch', 'a forwarded link does not let someone else in');
select pg_temp.act_as('11111111-0000-4000-8000-000000000005');
select throws_ok($$select public.accept_household_invitation((select token from tokens where name = 'first'))$$, 'P0001', 'invitation_not_found', 'a replaced link no longer works');
select throws_ok($$select public.accept_household_invitation('nonsense')$$, 'P0001', 'invitation_not_found', 'a made-up link does not work');
select is_empty($$select * from public.preview_household_invitation('nonsense')$$, 'a made-up link previews nothing');
select is(public.accept_household_invitation((select token from tokens where name = 'second')), '22222222-0000-4000-8000-000000000001'::uuid, 'the invited person joins');
select is(public.accept_household_invitation((select token from tokens where name = 'second')), '22222222-0000-4000-8000-000000000001'::uuid, 'opening the link again is harmless');
select results_eq($$select role from public.household_members where household_id = '22222222-0000-4000-8000-000000000001' and user_id = '11111111-0000-4000-8000-000000000005'$$, array['member'::public.household_role], 'they get the role they were invited with');

-- Expired and unconfirmed.
reset role;
insert into public.household_invitations (household_id, email, role, token_hash, expires_at) values
  ('22222222-0000-4000-8000-000000000001', 'stranger@test.example', 'member', private.hash_invitation_token('expired'), now() - interval '1 minute'),
  ('22222222-0000-4000-8000-000000000001', 'unconfirmed@test.example', 'member', private.hash_invitation_token('unconfirmed'), now() + interval '1 day');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.accept_household_invitation('expired')$$, 'P0001', 'invitation_expired', 'an expired link does not work');
select pg_temp.act_as('11111111-0000-4000-8000-000000000006');
select throws_ok($$select public.accept_household_invitation('unconfirmed')$$, 'P0001', 'invitation_email_mismatch', 'an unconfirmed address cannot be used to join');

-- Changing roles.
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000003', 'owner')$$, 'P0001', 'forbidden', 'a member cannot promote themselves');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000003', 'viewer')$$, 'P0001', 'not_found', 'a stranger cannot change a role');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select throws_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000002', 'owner')$$, 'P0001', 'forbidden', 'an administrator cannot become an owner');
select throws_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000001', 'viewer')$$, 'P0001', 'forbidden', 'an administrator cannot demote an owner');
select throws_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000003', 'administrator')$$, 'P0001', 'forbidden', 'an administrator cannot create another');
select lives_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000004', 'member')$$, 'an administrator can promote a viewer');
select results_eq($$select role from public.household_members where id = '33333333-0000-4000-8000-000000000004'$$, array['member'::public.household_role], 'and the role changes');

-- A household keeps an owner.
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select throws_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000001', 'member')$$, 'P0001', 'last_owner', 'the only owner cannot step down');
select throws_ok($$select public.remove_household_member('33333333-0000-4000-8000-000000000001')$$, 'P0001', 'last_owner', 'the only owner cannot leave');

-- Losing a role cancels the links it allowed.
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
insert into tokens select 'by-admin', token from public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'stranger@test.example', 'member');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select lives_ok($$select public.change_household_member_role('33333333-0000-4000-8000-000000000002', 'member')$$, 'an owner can demote an administrator');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.accept_household_invitation((select token from tokens where name = 'by-admin'))$$, 'P0001', 'invitation_not_found', 'links sent by a demoted administrator stop working');

-- Removing people.
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.remove_household_member('33333333-0000-4000-8000-000000000004')$$, 'P0001', 'forbidden', 'a member cannot remove anyone');
select lives_ok($$select public.remove_household_member('33333333-0000-4000-8000-000000000003')$$, 'a member can leave');
select is_empty('select id from public.households', 'and loses access at once');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select lives_ok($$select public.remove_household_member('33333333-0000-4000-8000-000000000004')$$, 'an owner can remove a member');
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is_empty('select id from public.households', 'who loses access at once');

-- Revoking an invitation.
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
insert into tokens select 'revoked', token from public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'stranger@test.example', 'administrator');
select lives_ok($$select public.revoke_household_invitation((select id from public.household_invitations where email = 'stranger@test.example'))$$, 'an owner can cancel an invitation');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.accept_household_invitation((select token from tokens where name = 'revoked'))$$, 'P0001', 'invitation_not_found', 'a cancelled link does not work');

-- History.
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select results_eq(
  $$select distinct action from public.activity_logs order by action$$,
  array['household.updated', 'invitation.created', 'invitation.revoked', 'member.joined', 'member.left', 'member.removed', 'member.role_changed'],
  'every change was recorded'
);
select is_empty($$select id from public.activity_logs where details::text like '%@%'$$, 'history holds no email addresses');

-- Rate limiting, and calls without a user.
reset role;
update private.rate_limits set hits = 30 where bucket = 'invitation.create' and user_id = '11111111-0000-4000-8000-000000000001';
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select throws_ok($$select public.create_household_invitation('22222222-0000-4000-8000-000000000001', 'b@test.example', 'viewer')$$, 'P0001', 'rate_limited', 'inviting is rate limited');
reset role;
set local role anon;
select throws_ok($$select public.create_household('X', 'CA', 'CAD', 'en-CA', 'UTC', 'metric', 0::smallint)$$, '42501', null, 'signed-out visitors cannot create a household');
reset role;

-- Deleting an account must not be blocked by household data.
select lives_ok($$delete from auth.users where id = '11111111-0000-4000-8000-000000000005'$$, 'an account can be deleted');

select * from finish();
rollback;
