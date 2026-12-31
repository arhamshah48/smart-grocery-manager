-- Receipts: who can see them, how one becomes a purchase, and that nothing happens twice.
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


create function pg_temp.hash(p_letter text) returns text language sql as $$ select repeat(p_letter, 64) $$;
create function pg_temp.line(p_receipt uuid, p_position integer) returns uuid language sql security definer as $$
  select id from public.receipt_items where receipt_id = p_receipt and position = p_position;
$$;
create function pg_temp.receipt_status(p_receipt uuid) returns text language sql security definer as $$
  select status::text from public.receipts where id = p_receipt;
$$;
-- Adds a receipt and has it read, with these lines: milk, a bag, and something illegible.
create function pg_temp.read_receipt(p_letter text) returns uuid language plpgsql as $$
declare v_receipt uuid; v_reading uuid;
begin
  v_receipt := (public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash(p_letter), 'image/jpeg', 1000)).id;
  v_reading := public.start_receipt_reading(v_receipt);
  perform public.save_receipt_reading(v_receipt, v_reading, jsonb_build_array(
    jsonb_build_object('raw_text', 'MLK 2% 4L 6.49', 'name', 'Mlk 2%', 'quantity', 4, 'unit', 'l', 'line_total', 6.49, 'is_uncertain', false, 'is_charge', false),
    jsonb_build_object('raw_text', 'BAG 0.10', 'name', 'Bag', 'quantity', 1, 'unit', 'item', 'line_total', 0.1, 'is_uncertain', false, 'is_charge', true),
    jsonb_build_object('raw_text', '~~##', 'name', 'Unknown', 'quantity', 1, 'unit', 'item', 'line_total', null, 'is_uncertain', true, 'is_charge', false)
  ), 'Corner Grocer', '2026-12-28', 0, '[{"label": "HST", "amount": 0.01}]', 6.60);
  return v_receipt;
end;
$$;
-- The answers someone gives for those three lines.
create function pg_temp.answers(p_receipt uuid) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('action', 'add', 'item_id', pg_temp.line(p_receipt, 1), 'name', 'Milk', 'category_id', pg_temp.category('dairy'),
      'quantity', 4, 'unit', 'l', 'location_id', pg_temp.place('refrigerator'), 'date_type', 'best_before', 'use_by_date', '2027-01-09', 'line_total', 6.49),
    jsonb_build_object('action', 'keep', 'item_id', pg_temp.line(p_receipt, 2), 'name', 'Bag', 'line_total', 0.1),
    jsonb_build_object('action', 'ignore', 'item_id', pg_temp.line(p_receipt, 3))
  );
$$;
create function pg_temp.confirm(p_receipt uuid, p_items jsonb default null, p_anyway boolean default false, p_total numeric default 6.60)
returns uuid language sql as $$
  select public.confirm_receipt(p_receipt, '2026-12-28', p_total, coalesce(p_items, pg_temp.answers(p_receipt)),
    p_store_name => ' Corner Grocer ', p_taxes => '[{"label": "HST", "amount": 0.01}]', p_allow_duplicate => p_anyway);
$$;
grant execute on function
  pg_temp.hash(text), pg_temp.line(uuid, integer), pg_temp.receipt_status(uuid), pg_temp.read_receipt(text), pg_temp.answers(uuid),
  pg_temp.confirm(uuid, jsonb, boolean, numeric)
to public;

select plan(75);

-- Adding one
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
insert into remembered values ('receipt', (public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('a'), 'image/jpeg', 1000)).id);
select is(
  (select file_path from public.receipts where id = pg_temp.the('receipt')),
  '22222222-0000-4000-8000-000000000001/' || pg_temp.the('receipt') || '.jpg', 'a receipt decides where its file goes'
);
select is((public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('a'), 'image/jpeg', 1000)).id, pg_temp.the('receipt'), 'the same file is the same receipt');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', 'nonsense', 'image/jpeg', 1000)$$, '23514', null, 'a made-up fingerprint is refused');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('b'), 'text/html', 1000)$$, '23514', null, 'so is another kind of file');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('b'), 'image/jpeg', 6000000)$$, '23514', null, 'and one that is too big');

-- Its file
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('receipts', '22222222-0000-4000-8000-000000000001/other.jpg')$$,
  '42501', null, 'a file cannot go where no receipt is waiting'
);
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) select 'receipts', file_path from public.receipts where id = pg_temp.the('receipt')$$,
  '42501', null, 'or be put there by someone else'
);
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) select 'receipts', file_path from public.receipts where id = pg_temp.the('receipt')$$,
  'whoever added the receipt can store its file'
);
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 1, 'and see it');
select throws_ok(
  $$select public.delete_receipt(pg_temp.the('receipt'))$$, 'P0001', 'files_remain', 'a receipt cannot go while its file is there'
);
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is_empty($$select * from storage.objects where bucket_id = 'receipts'$$, 'viewers do not see the file');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty($$select * from storage.objects where bucket_id = 'receipts'$$, 'nor do other households');
reset role;
set local role anon;
select is_empty($$select * from storage.objects where bucket_id = 'receipts'$$, 'nor does anyone signed out');
reset role;
select throws_ok(
  $$delete from public.households where id = '22222222-0000-4000-8000-000000000001'$$, 'P0001', 'files_remain', 'even deleting the household waits for the files'
);

-- Reading it
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select pg_temp.confirm(pg_temp.the('receipt'), '[{"action": "ignore"}]')$$, 'P0001', 'receipt_not_waiting', 'it cannot be confirmed before it was read');
insert into remembered values ('reading', public.start_receipt_reading(pg_temp.the('receipt')));
select is(pg_temp.receipt_status(pg_temp.the('receipt')), 'processing', 'one attempt at a time reads it');
select throws_ok($$select public.start_receipt_reading(pg_temp.the('receipt'))$$, 'P0001', 'receipt_not_waiting', 'a second one has to wait');
select throws_ok(
  $$select public.save_receipt_reading(pg_temp.the('receipt'), gen_random_uuid(), '[]')$$, 'P0001', 'receipt_not_waiting', 'nobody else can answer for it'
);
reset role;
update public.receipts set reading_started_at = now() - interval '3 minutes' where id = pg_temp.the('receipt');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
insert into remembered values ('second reading', public.start_receipt_reading(pg_temp.the('receipt')));
select isnt(pg_temp.the('second reading'), pg_temp.the('reading'), 'an attempt that died is replaced');
select throws_ok(
  $$select public.save_receipt_reading(pg_temp.the('receipt'), pg_temp.the('reading'), '[]')$$, 'P0001', 'receipt_not_waiting', 'and can no longer answer'
);
select throws_ok(
  $$select public.fail_receipt_reading(pg_temp.the('receipt'), pg_temp.the('second reading'), 'because')$$, '23514', null, 'the reason for a failure is one of a few'
);
select lives_ok($$select public.fail_receipt_reading(pg_temp.the('receipt'), pg_temp.the('second reading'), 'unreadable')$$, 'reading can fail');
select is(pg_temp.receipt_status(pg_temp.the('receipt')), 'failed', 'which is kept');
select lives_ok($$select public.start_receipt_reading(pg_temp.the('receipt'))$$, 'and tried again');
select is((select failure_reason from public.receipts where id = pg_temp.the('receipt')), null, 'from a clean start');

select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
insert into remembered values ('shop', pg_temp.read_receipt('c'));
select is(pg_temp.receipt_status(pg_temp.the('shop')), 'review_required', 'once read, it waits for someone');
select is((select count(*)::int from public.receipt_items where receipt_id = pg_temp.the('shop') and decision = 'pending'), 3, 'with nothing decided');
select is_empty('select * from public.inventory_batches', 'and nothing in the inventory');
select is_empty('select * from public.purchases', 'or among the purchases');
select throws_ok($$select public.start_receipt_reading(pg_temp.the('shop'))$$, 'P0001', 'receipt_not_waiting', 'it is not read again');

-- Confirming it
select throws_ok(
  $$select pg_temp.confirm(pg_temp.the('shop'), pg_temp.answers(pg_temp.the('shop')) - 2)$$, 'P0001', 'receipt_lines_undecided', 'every line needs an answer'
);
select throws_ok(
  $$select pg_temp.confirm(pg_temp.the('shop'), jsonb_set(pg_temp.answers(pg_temp.the('shop')), '{2,action}', '""'))$$, 'P0001', 'invalid', 'a real one'
);
select throws_ok(
  $$select pg_temp.confirm(pg_temp.the('shop'), jsonb_set(pg_temp.answers(pg_temp.the('shop')), '{0,location_id}', to_jsonb(pg_temp.place('pantry', '9'))))$$,
  'P0001', 'location_not_found', 'with a place in this household'
);
select throws_ok(
  $$select pg_temp.confirm(pg_temp.the('shop'), jsonb_set(pg_temp.answers(pg_temp.the('shop')), '{0,category_id}', to_jsonb(pg_temp.category('dairy', '9'))))$$,
  '23503', null, 'and a category in it'
);
select throws_ok(
  $$select pg_temp.confirm(pg_temp.the('shop'), jsonb_set(pg_temp.answers(pg_temp.the('shop')), '{0,quantity}', '-4'))$$, null, null, 'and an amount above zero'
);
select is_empty('select * from public.purchases', 'a refused answer leaves nothing behind');
select is_empty('select * from public.products', 'not even a product');

insert into remembered values ('purchase', pg_temp.confirm(pg_temp.the('shop')));
select results_eq(
  $$select store_name, purchased_on::text, tax_total, total, currency_code from public.purchases$$,
  $$values ('Corner Grocer', '2026-12-28', 0.01::numeric, 6.60::numeric, 'CAD')$$, 'a confirmed receipt is a purchase'
);
select results_eq(
  $$select description, quantity, line_total, product_id is not null from public.purchase_items order by position$$,
  $$values ('Milk', 4.000::numeric, 6.49::numeric, true), ('Bag', null::numeric, 0.10::numeric, false)$$, 'with the lines that were items'
);
select results_eq(
  $$select quantity, unit::text, use_by_date::text, purchased_on::text, price, location_id from public.inventory_items$$,
  $$select 4.000::numeric, 'l', '2027-01-09', '2026-12-28', 6.49::numeric, pg_temp.place('refrigerator')$$, 'and only what was chosen is in the inventory'
);
select results_eq(
  $$select decision::text, product_id is not null from public.receipt_items where receipt_id = pg_temp.the('shop') order by position$$,
  $$values ('accepted', true), ('accepted', false), ('ignored', false)$$, 'every line keeps its answer'
);
select is(pg_temp.receipt_status(pg_temp.the('shop')), 'completed', 'the receipt is done');
select is(pg_temp.confirm(pg_temp.the('shop')), pg_temp.the('purchase'), 'a second tap gives the same purchase');
select is((select count(*)::int from public.inventory_batches), 1, 'without adding the groceries again');
select is(
  (select details from public.activity_logs where action = 'receipt.saved'),
  '{"store_name": "Corner Grocer", "item_count": 1}'::jsonb, 'the household is told, without any amounts of money'
);

-- Another photo of the same receipt
insert into remembered values ('again', pg_temp.read_receipt('d'));
select throws_ok($$select pg_temp.confirm(pg_temp.the('again'))$$, 'P0001', 'duplicate_purchase', 'the same date and total is noticed');
select is((select count(*)::int from public.inventory_batches), 1, 'before anything is added');
select lives_ok($$select pg_temp.confirm(pg_temp.the('again'), p_total => 6.61)$$, 'a different total is a different purchase');
insert into remembered values ('third', pg_temp.read_receipt('e'));
select lives_ok($$select pg_temp.confirm(pg_temp.the('third'), p_anyway => true)$$, 'and so is the same one when someone says so');
select is((select count(*)::int from public.purchases), 3, 'so there are three');

-- Using up what came from a receipt
select lives_ok(
  $$select public.consume_inventory_batch((select id from public.inventory_batches order by created_at, id limit 1), gen_random_uuid(), 4, 'l')$$,
  'groceries from a receipt are used like any others'
);
select is((select count(*)::int from public.purchases), 3, 'which is not another purchase');

-- A receipt for another line item cannot be answered through this one
insert into remembered values ('mine', pg_temp.read_receipt('f'));
select lives_ok(
  $$select pg_temp.confirm(pg_temp.the('mine'), pg_temp.answers(pg_temp.the('mine')) || jsonb_build_array(
    jsonb_build_object('action', 'ignore', 'item_id', pg_temp.line(pg_temp.the('shop'), 1))), true, 9.99)$$, 'an answer for another receipt''s line'
);
select is(
  (select decision::text from public.receipt_items where id = pg_temp.line(pg_temp.the('shop'), 1)), 'accepted', 'changes nothing there'
);

-- Deleting
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
insert into remembered values ('admins', (public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('0'), 'application/pdf', 1000)).id);
select ok((select file_path like '%.pdf' from public.receipts where id = pg_temp.the('admins')), 'a PDF keeps its kind');
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.delete_receipt(pg_temp.the('admins'))$$, 'P0001', 'forbidden', 'members cannot delete what someone else added');
select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select lives_ok($$select public.delete_receipt(pg_temp.the('shop'))$$, 'an administrator can');
select isnt_empty($$select * from public.purchases where id = pg_temp.the('purchase')$$, 'and the purchase stays');
select is((select count(*)::int from public.inventory_batches where purchase_item_id is not null), 4, 'as do the groceries');
insert into remembered values ('reborn', pg_temp.read_receipt('c'));
select throws_ok($$select pg_temp.confirm(pg_temp.the('reborn'))$$, 'P0001', 'duplicate_purchase', 'so adding the photo again is still noticed');

-- Who sees them
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is_empty('select * from public.receipts', 'viewers do not see receipts');
select is_empty('select * from public.receipt_items', 'or their lines');
select is_empty('select * from public.purchases', 'or purchases');
select is_empty('select * from public.purchase_items', 'or what was on them');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('1'), 'image/jpeg', 1000)$$, 'P0001', 'forbidden', 'and cannot add one');
select throws_ok($$select pg_temp.confirm(pg_temp.the('reborn'), '[{"action": "ignore"}]')$$, 'P0001', 'forbidden', 'or confirm one');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty('select * from public.receipts', 'another household sees none of them');
select is_empty('select * from public.purchases', 'and no purchases');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('1'), 'image/jpeg', 1000)$$, 'P0001', 'not_found', 'cannot add to it');
select throws_ok($$select public.start_receipt_reading(pg_temp.the('receipt'))$$, 'P0001', 'not_found', 'cannot have one read');
select throws_ok($$select public.delete_receipt(pg_temp.the('reborn'))$$, 'P0001', 'not_found', 'and cannot delete one');
select throws_ok(
  $$insert into public.purchases (household_id, source, purchased_on, total, currency_code) values ('22222222-0000-4000-8000-000000000009', 'manual', current_date, 1, 'CAD')$$,
  '42501', null, 'nobody writes a purchase directly'
);
reset role;
set local role anon;
select throws_ok('select * from public.receipts', '42501', null, 'anon cannot read receipts');
select throws_ok($$select public.confirm_receipt(gen_random_uuid(), current_date, 1, '[]')$$, '42501', null, 'or confirm one');
reset role;

-- The limit on adding
update private.rate_limits set hits = 40 where bucket = 'receipt.add' and user_id = '11111111-0000-4000-8000-000000000003';
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok($$select public.add_receipt('22222222-0000-4000-8000-000000000001', pg_temp.hash('2'), 'image/jpeg', 1000)$$, 'P0001', 'rate_limited', 'uploads are limited');

reset role;
select * from finish();
rollback;
