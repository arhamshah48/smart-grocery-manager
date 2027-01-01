-- Deleting an account: what goes, what stays, and who can't.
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
update auth.users set encrypted_password = extensions.crypt('correct horse', extensions.gen_salt('bf', 4))
where id::text like '11111111-0000-4000-8000-%';
insert into public.household_members (id, household_id, user_id, role) values
  ('33333333-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'owner'),
  ('33333333-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'member'),
  ('33333333-0000-4000-8000-000000000009', '22222222-0000-4000-8000-000000000009', '11111111-0000-4000-8000-000000000003', 'owner');
insert into public.activity_logs (household_id, actor_id, actor_name, action, entity_type, entity_id, details) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'Mo Member', 'member.joined', 'member', '33333333-0000-4000-8000-000000000003', '{"role": "member"}'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'Olive Owner', 'member.role_changed', 'member', '33333333-0000-4000-8000-000000000003', '{"member_name": "Mo Member"}');
insert into public.household_invitations (household_id, email, role, token_hash, expires_at) values
  ('22222222-0000-4000-8000-000000000001', 'member@test.example', 'member', extensions.digest('x', 'sha256'), now() + interval '1 day');
insert into storage.objects (bucket_id, name) values ('receipts', '22222222-0000-4000-8000-000000000009/one.jpg');

select plan(17);

set local role anon;
select throws_ok($$select public.delete_my_account('correct horse')$$, '42501', null, 'Signed out, there is nothing to delete');
reset role;

select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select ok(not public.check_my_password('wrong'), 'A wrong password is refused');
select ok(public.check_my_password('correct horse'), 'The right one is accepted');
select ok(not public.delete_my_account('wrong'), 'Nothing is deleted with a wrong password');
select throws_ok($$select public.delete_my_account('correct horse')$$, 'P0001', 'only_owner', 'The only owner can''t leave others behind');
reset role;
select is((select count(*) from auth.users where id::text like '11111111-0000-4000-8000-%')::int, 5, 'Everyone is still there');

select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.delete_my_account('correct horse')$$, 'P0001', 'files_remain', 'Files have to go before their household');
reset role;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'receipts';
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select ok(public.delete_my_account('correct horse'), 'Someone who isn''t needed can go');
select is((select count(*) from public.households)::int, 0, 'Their token reaches nothing afterwards');
reset role;

select is((select count(*) from auth.users where id = '11111111-0000-4000-8000-000000000003')::int, 0, 'The account is gone');
select is((select count(*) from public.profiles where id = '11111111-0000-4000-8000-000000000003')::int, 0, 'So is the profile');
select is((select array_agg(name) from public.households where id::text like '22222222-0000-4000-8000-%'), array['Home'], 'Their own household went, the shared one stays');
select is((select count(*) from public.activity_logs where actor_name = 'Mo Member' or details::text like '%Mo Member%')::int, 0, 'The history doesn''t name them');
select is((select count(*) from public.activity_logs where household_id = '22222222-0000-4000-8000-000000000001' and actor_name = 'Olive Owner')::int, 1, 'It still names everyone else');
select is((select count(*) from public.household_invitations where household_id = '22222222-0000-4000-8000-000000000001')::int, 0, 'Invitations to their address are gone');

select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select lives_ok($$select public.check_my_password('guess') from generate_series(1, 10)$$, 'Ten guesses are allowed');
select throws_ok($$select public.check_my_password('correct horse')$$, 'P0001', 'rate_limited', 'After that even the right one waits');
reset role;

select * from finish();
rollback;
