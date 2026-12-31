-- Demo accounts for local development. `supabase db reset` loads this file.
-- Never load it into a hosted project: these passwords are public.
--
--   avery@example.com   owner of "Maple Street"     demo-password
--   priya@example.com   member of "Maple Street"    demo-password
--   sam@example.com     viewer of "Maple Street"    demo-password

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('demo-password', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', jsonb_build_object('display_name', u.display_name), now(), now(),
  '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'avery@example.com', 'Avery Chen'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'priya@example.com', 'Priya Nair'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'sam@example.com', 'Sam Tremblay')
) as u (id, email, display_name);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
from auth.users as u
where u.email in ('avery@example.com', 'priya@example.com', 'sam@example.com');

insert into public.households (id, name, country_code, currency_code, locale, timezone, created_by)
values (
  'b0000000-0000-4000-8000-000000000001', 'Maple Street', 'CA', 'CAD', 'en-CA', 'America/Toronto',
  'a0000000-0000-4000-8000-000000000001'
);
insert into public.household_preferences (household_id, measurement_system, week_starts_on)
values ('b0000000-0000-4000-8000-000000000001', 'metric', 0);

insert into public.household_members (household_id, user_id, role)
values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'owner'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'member'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'viewer');

insert into public.activity_logs (household_id, actor_id, actor_name, action, entity_type, details, created_at)
values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Avery Chen', 'household.created', 'household', '{}', now() - interval '3 days'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Priya Nair', 'member.joined', 'member', '{"role": "member"}', now() - interval '2 days'),
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'Sam Tremblay', 'member.joined', 'member', '{"role": "viewer"}', now() - interval '5 hours');

-- Demo groceries, added through the same functions the app uses. Dates are relative to today,
-- so there is always something fresh, something to use soon and something past its date.
do $$
declare
  v_household constant uuid := 'b0000000-0000-4000-8000-000000000001';
  v_today constant date := (now() at time zone 'America/Toronto')::date;
  v_row record;
begin
  for v_row in
    select *, row_number() over () as position from (values
      ('avery', 'Milk', 'dairy', 'refrigerator', 2, 'l', 'best_before', 9, 0, 'Natrel', 5.49),
      ('priya', 'Milk', 'dairy', 'refrigerator', 0.5, 'l', 'best_before', 1, -6, 'Natrel', 5.49),
      ('priya', 'Paneer', 'dairy', 'refrigerator', 400, 'g', 'best_before', 3, -2, null, 7.99),
      ('avery', 'Greek yogurt', 'dairy', 'refrigerator', 750, 'g', 'best_before', -1, -15, 'Liberté', 6.29),
      ('avery', 'Eggs', 'dairy', 'refrigerator', 12, 'item', 'best_before', 19, -2, null, 4.79),
      ('priya', 'Spinach', 'vegetables', 'refrigerator', 312, 'g', 'best_before', 0, -5, null, 4.99),
      ('priya', 'Carrots', 'vegetables', 'refrigerator', 2, 'lb', 'none', null, -4, null, 2.49),
      ('avery', 'Infant formula', 'other', 'pantry', 900, 'g', 'expiry', 160, -20, null, 44.99),
      ('avery', 'Chicken thighs', 'meat_seafood', 'freezer', 1.2, 'kg', 'best_before', 58, -10, null, 14.20),
      ('priya', 'Green peas', 'frozen', 'freezer', 750, 'g', 'best_before', 320, -30, null, 3.99),
      ('priya', 'Basmati rice', 'grains', 'pantry', 4, 'kg', 'best_before', 430, -30, null, 18.99),
      ('avery', 'Chickpeas', 'canned', 'pantry', 3, 'item', 'best_before', 730, -12, null, 1.79),
      ('avery', 'Sourdough bread', 'bakery', 'cabinet', 1, 'item', 'best_before', 2, -2, null, 5.99),
      ('priya', 'Cumin seeds', 'spices', 'cabinet', 200, 'g', 'none', null, null, null, null),
      ('avery', 'Olive oil', 'spices', 'cabinet', 1, 'l', 'best_before', 260, -40, null, 13.99)
    ) as g (person, product, category, location, quantity, unit, date_type, days, bought, brand, price)
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
    from auth.users as u where u.email = v_row.person || '@example.com';

    perform public.add_inventory_batch(
      p_household_id => v_household,
      p_request_id => gen_random_uuid(),
      p_product_name => v_row.product,
      p_category_id =>
        (select id from public.product_categories where household_id = v_household and key = v_row.category),
      p_location_id =>
        (select id from public.storage_locations where household_id = v_household and key = v_row.location),
      p_quantity => v_row.quantity,
      p_unit => v_row.unit::public.measurement_unit,
      p_date_type => v_row.date_type::public.batch_date_type,
      p_use_by_date => v_today + v_row.days,
      p_purchased_on => v_today + v_row.bought,
      p_brand => v_row.brand,
      p_price => v_row.price
    );
    -- Spread out, so the history doesn't look like everything happened at once.
    update public.activity_logs set created_at = now() - v_row.position * interval '50 minutes'
    where household_id = v_household and created_at = now();
    update public.inventory_movements set created_at = now() - v_row.position * interval '50 minutes'
    where household_id = v_household and created_at = now();
  end loop;

  perform private.consume_inventory_batch(
    (select b.id from public.inventory_batches as b join public.products as p on p.id = b.product_id
     where p.household_id = v_household and p.name = 'Olive oil'),
    gen_random_uuid(), 750, 'ml'
  );
  perform private.update_product(p.id, p.name, p.category_id, 'ml', 500)
  from public.products as p where p.household_id = v_household and p.name = 'Olive oil';
  perform set_config('request.jwt.claims', '', true);
end;
$$;
