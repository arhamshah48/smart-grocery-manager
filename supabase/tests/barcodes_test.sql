-- Barcodes: what they remember, for whom, and that a wrong number never gets in.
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


-- Scans something as whoever is signed in.
create function pg_temp.scan(
  p_name text, p_barcode text, p_quantity numeric, p_unit public.measurement_unit, p_pack numeric default null,
  p_brand text default null, p_request uuid default gen_random_uuid()
) returns uuid language sql as $$
  select public.add_inventory_batch(
    '22222222-0000-4000-8000-000000000001', p_request, p_name, pg_temp.place('pantry'), p_quantity, p_unit, p_brand => p_brand,
    p_barcode => p_barcode, p_barcode_source => 'open_food_facts', p_pack_quantity => p_pack
  );
$$;
grant execute on function pg_temp.scan(text, text, numeric, public.measurement_unit, numeric, text, uuid) to public;

select plan(27);

-- The last digit
select ok(private.is_valid_barcode('4006381333931'), 'EAN-13 is accepted');
select ok(private.is_valid_barcode('96385074'), 'EAN-8 is accepted');
select ok(not private.is_valid_barcode('4006381333932'), 'a wrong last digit is not');
select ok(not private.is_valid_barcode('036000291452'), 'nor is a UPC that was not turned into an EAN-13');
select ok(not private.is_valid_barcode('40063813339a1'), 'nor letters');
select is(private.is_valid_barcode(null), false, 'nor nothing');

-- Remembering
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is_empty(
  $$select * from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$, 'an unknown barcode finds nothing'
);
select lives_ok($$select pg_temp.scan('Seaweed', '4006381333931', 0.1, 'kg', 0.05, 'Nori Co')$$, 'two packages are scanned and added');
select results_eq(
  $$select product_name, brand, pack_quantity, pack_unit::text from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$,
  $$values ('Seaweed', 'Nori Co', 0.050::numeric, 'kg')$$, 'next time it knows the product, the brand and the size of one package'
);
select is(pg_temp.amount((select id from public.inventory_batches where product_id = pg_temp.product('Seaweed'))), 0.100, 'while the inventory has both');
select lives_ok($$select pg_temp.scan('Nori sheets', '4006381333931', 0.05, 'kg')$$, 'someone picks a better name for it');
select results_eq(
  $$select product_name, brand, pack_quantity from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$,
  $$values ('Nori sheets', null::text, 0.050::numeric)$$, 'and the newest answer is the one remembered'
);
select is((select count(*)::int from public.product_barcodes), 1, 'without a second entry');
insert into remembered values ('request', gen_random_uuid());
select is(
  pg_temp.scan('Beans', '96385074', 1, 'item', p_request => pg_temp.the('request')),
  pg_temp.scan('Beans', '96385074', 1, 'item', p_request => pg_temp.the('request')),
  'sending the same request twice adds it once'
);
select throws_ok($$select pg_temp.scan('Oops', '4006381333932', 1, 'item')$$, '23514', null, 'a wrong number is refused');
select is(pg_temp.product('Oops'), null, 'along with everything that came with it');
select throws_ok(
  $$select * from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333932')$$, 'P0001', 'invalid', 'and cannot be looked up'
);
select throws_ok(
  $$insert into public.product_barcodes (household_id, product_id, barcode, pack_quantity, pack_unit, source)
    values ('22222222-0000-4000-8000-000000000001', pg_temp.product('Beans'), '5901234123457', 1, 'item', 'manual')$$,
  '42501', null, 'nobody writes to the table directly'
);

-- Other people
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is((select count(*)::int from public.product_barcodes), 2, 'viewers see their household''s barcodes');
select throws_ok($$select * from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$, 'P0001', 'forbidden', 'but cannot use lookups, which cost something');
select throws_ok($$select pg_temp.scan('Seaweed', '4006381333931', 1, 'item')$$, 'P0001', 'forbidden', 'or add by barcode');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty('select * from public.product_barcodes', 'another household sees none of them');
select throws_ok($$select * from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$, 'P0001', 'not_found', 'and is told there is no such household');
select is_empty(
  $$select * from public.find_barcode('22222222-0000-4000-8000-000000000009', '4006381333931')$$, 'its own lookups do not reveal what others have'
);
reset role;
set local role anon;
select throws_ok('select * from public.product_barcodes', '42501', null, 'anon cannot read barcodes');
select throws_ok($$select * from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$, '42501', null, 'or look them up');
reset role;

-- The limit on lookups
update private.rate_limits set hits = 300
where bucket = 'barcode.lookup' and user_id = '11111111-0000-4000-8000-000000000003';
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select throws_ok(
  $$select * from public.find_barcode('22222222-0000-4000-8000-000000000001', '4006381333931')$$, 'P0001', 'rate_limited', 'lookups are limited, to be fair to a free service'
);

reset role;
select * from finish();
rollback;
