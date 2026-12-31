-- Money: who sees it, who decides that, and that changing it closes every way in.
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


-- Counts what the current user can see of everything that shows money.
create function pg_temp.money_seen() returns text language sql as $$
  select concat_ws(' ',
    (select count(*) from public.purchases), (select count(*) from public.purchase_items),
    (select count(*) from public.receipts), (select count(*) from public.receipt_items),
    (select count(*) from public.budgets), (select count(*) from public.expenses),
    (select count(*) from public.monthly_spending), (select count(*) from public.monthly_category_spending),
    (select count(*) from public.monthly_store_spending), (select count(*) from public.inventory_batch_prices),
    (select count(price) from public.inventory_items));
$$;
grant execute on function pg_temp.money_seen() to public;

select plan(39);

-- One of everything: a purchase, a receipt waiting for its file, a budget and a priced carton.
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
insert into remembered values
  ('purchase', public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-28', 12.50,
    p_store_name => 'Corner Grocer', p_items => '[{"name": "Soap", "line_total": 12.50}]')),
  ('receipt', (public.add_receipt('22222222-0000-4000-8000-000000000001', repeat('a', 64), 'image/jpeg', 1000)).id),
  ('milk', pg_temp.batch(public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Milk', pg_temp.place('refrigerator'), 4, 'l', p_price => 6.49)));
select lives_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 600)$$, 'an owner sets a budget');

-- Unless an owner says otherwise
select is((select money_min_role::text from public.household_preferences), 'member', 'members see money at first');
select is(pg_temp.money_seen(), '1 1 1 0 1 1 1 1 1 1 1', 'the owner sees all of it');
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is(pg_temp.money_seen(), '1 1 1 0 1 1 1 1 1 1 1', 'so does a member');
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is(pg_temp.money_seen(), '0 0 0 0 0 0 0 0 0 0 0', 'a viewer sees none of it');
select is((select quantity from public.inventory_items), 4.000, 'but still sees how much milk there is');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is(pg_temp.money_seen(), '0 0 0 0 0 0 0 0 0 0 0', 'another household sees nothing');

-- Who decides
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select throws_ok($$select public.set_money_visibility('22222222-0000-4000-8000-000000000001', 'viewer')$$, 'P0001', 'forbidden', 'an administrator can''t change who sees money');
select throws_ok($$update public.household_preferences set money_min_role = 'viewer'$$, '42501', null, 'not even by writing to the table');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.set_money_visibility('22222222-0000-4000-8000-000000000001', 'viewer')$$, 'P0001', 'not_found', 'a stranger learns nothing');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select lives_ok($$select public.set_money_visibility('22222222-0000-4000-8000-000000000001', 'administrator')$$, 'an owner can keep money to administrators');

-- Everything follows at once
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select is(pg_temp.money_seen(), '1 1 1 0 1 1 1 1 1 1 1', 'an administrator still sees it');
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is(pg_temp.money_seen(), '0 0 0 0 0 0 0 0 0 0 0', 'a member no longer does');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', repeat('b', 64), 'image/jpeg', 1000)$$, 'P0001', 'money_hidden', 'can''t add a receipt');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', repeat('a', 64), 'image/jpeg', 1000)$$, 'P0001', 'money_hidden', 'or get one back by its file');
select throws_ok($$select public.start_receipt_reading(pg_temp.the('receipt'))$$, 'P0001', 'money_hidden', 'or read one');
select throws_ok($$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-28', 5)$$, 'P0001', 'money_hidden', 'or record a purchase');
select throws_ok($$select public.update_purchase(pg_temp.the('purchase'), '2026-12-28', 5, '[]')$$, 'P0001', 'money_hidden', 'or change one');
select throws_ok($$select public.delete_purchase(pg_temp.the('purchase'))$$, 'P0001', 'money_hidden', 'or delete one');
select throws_ok(
  $$select public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Eggs', pg_temp.place('refrigerator'), 12, 'item', p_price => 4.79)$$,
  'P0001', 'money_hidden', 'or put a price on groceries'
);
select lives_ok(
  $$select public.add_inventory_batch('22222222-0000-4000-8000-000000000001', gen_random_uuid(), 'Eggs', pg_temp.place('refrigerator'), 12, 'item')$$,
  'but can still add groceries'
);
select lives_ok($$select public.update_inventory_batch(pg_temp.the('milk'), 'best_before', '2027-01-09', p_brand => 'Natrel')$$, 'and correct their details');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select is((select price from public.inventory_items where product_name = 'Milk'), 6.49, 'which doesn''t wipe a price they can''t see');
select is((select brand from public.inventory_items where product_name = 'Milk'), 'Natrel', 'the rest is saved');
select lives_ok($$select public.update_inventory_batch(pg_temp.the('milk'), 'best_before', '2027-01-09')$$, 'someone who sees the price');
select is((select price from public.inventory_items where product_name = 'Milk'), null, 'can take it off');

-- The other way
select lives_ok($$select public.set_money_visibility('22222222-0000-4000-8000-000000000001', 'viewer')$$, 'an owner can show money to everyone');
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is(pg_temp.money_seen(), '1 1 0 0 1 1 1 1 1 0 0', 'then viewers see it, except receipts, which can show part of a card number');
select throws_ok($$select public.record_purchase('22222222-0000-4000-8000-000000000001', gen_random_uuid(), '2026-12-28', 5)$$, 'P0001', 'forbidden', 'and still can''t change anything');
select throws_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 5)$$, 'P0001', 'forbidden', 'not even the budget');
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select lives_ok($$select public.set_money_visibility('22222222-0000-4000-8000-000000000001', 'owner')$$, 'an owner can keep it to owners');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select is(pg_temp.money_seen(), '0 0 0 0 0 0 0 0 0 0 0', 'then administrators see none');
select throws_ok($$select public.set_budget('22222222-0000-4000-8000-000000000001', 5)$$, 'P0001', 'money_hidden', 'and can''t set a budget');
select is_empty($$select 1 from public.activity_logs where details::text ~ '12\.5|6\.49|600'$$, 'the history everyone can read has no amounts of money');
select is_empty($$select 1 from public.activity_logs where action ~ '^(purchase|budget)'$$, 'nor any purchases, for someone who can''t see money');
select isnt_empty($$select 1 from public.activity_logs$$, 'but they do see the rest');

-- Nothing can be written directly
select pg_temp.act_as('11111111-0000-4000-8000-000000000001');
select throws_ok($$insert into public.inventory_batch_prices (batch_id, household_id, price, currency_code) values (pg_temp.the('milk'), '22222222-0000-4000-8000-000000000001', 1, 'CAD')$$, '42501', null, 'prices can''t be written directly');
select throws_ok($$insert into public.budgets (household_id, starts_on, amount, currency_code) values ('22222222-0000-4000-8000-000000000001', '2026-12-01', 1, 'CAD')$$, '42501', null, 'nor can budgets');
select throws_ok($$update public.purchases set total = 1$$, '42501', null, 'nor can purchases');

select * from finish();
rollback;
