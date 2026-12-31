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

  -- What was paid in the last half year, and what is still to buy. "Milk 5.49 dairy" is one line.
  for v_row in
    select * from (values
      ('avery', 1, 'Maple Market', 'debit', 0.65, 0, '{Greek yogurt 6.29 dairy,Sourdough bread 5.99 bakery,Bananas 1.87 fruits,Dish soap 4.99 household}'::text[], 0),
      ('priya', 5, 'Patel Brothers', 'credit', 0, 0, '{Paneer 7.99 dairy,Spinach 4.99 vegetables,Basmati rice 18.99 grains,Cumin seeds 3.49 spices}', 0),
      ('avery', 10, 'Costco', 'credit', 4.42, 6, '{Chicken thighs 28.40 meat_seafood,Olive oil 21.99 spices,Eggs 9.49 dairy,Paper towels 23.99 household}', 31.15),
      ('priya', 16, 'Maple Market', 'debit', 0, 0, '{Milk 5.49 dairy,Carrots 2.49 vegetables,Apples 6.20 fruits,Orange juice 4.99 beverages}', 12.40),
      ('avery', 24, 'Maple Market', 'debit', 1.04, 0, '{Milk 5.49 dairy,Pizza 7.99 frozen,Crackers 3.99 snacks}', 22.75),
      ('avery', 38, 'Costco', 'credit', 6.10, 0, '{Chicken thighs 31.20 meat_seafood,Salmon 38.50 meat_seafood,Coffee 19.99 beverages}', 64.30),
      ('priya', 47, 'Patel Brothers', 'cash', 0, 0, '{Basmati rice 18.99 grains,Chickpeas 5.37 canned,Mangoes 12.00 fruits}', 41.85),
      ('priya', 55, 'Maple Market', 'debit', 0.88, 2.50, '{Milk 5.49 dairy,Tomatoes 4.75 vegetables,Bread 4.29 bakery}', 58.20),
      ('avery', 71, 'Costco', 'credit', 5.33, 0, '{Eggs 9.49 dairy,Ground beef 26.80 meat_seafood}', 118.60),
      ('priya', 84, 'Maple Market', 'debit', 0, 0, '{Milk 5.49 dairy,Pasta 3.98 grains}', 96.15),
      ('avery', 102, 'Maple Market', 'debit', 2.14, 0, '{Cheddar 11.99 dairy,Peppers 5.49 vegetables}', 87.90),
      ('priya', 118, 'Patel Brothers', 'cash', 0, 0, '{Lentils 8.99 grains,Ghee 16.49 dairy}', 74.25),
      ('avery', 133, 'Costco', 'credit', 7.80, 0, '{Chicken thighs 27.75 meat_seafood,Rice cooker 49.99 household}', 141.05)
    ) as p (person, days_ago, store, paid_with, tax, money_off, lines, rest)
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
    from auth.users as u where u.email = v_row.person || '@example.com';

    perform public.record_purchase(
      p_household_id => v_household,
      p_request_id => gen_random_uuid(),
      p_purchased_on => v_today - v_row.days_ago,
      p_total => t.amount + v_row.tax - v_row.money_off + v_row.rest,
      p_store_name => v_row.store,
      p_discount_total => v_row.money_off,
      p_taxes => case when v_row.tax > 0
        then jsonb_build_array(jsonb_build_object('label', 'HST', 'amount', v_row.tax)) else '[]' end,
      p_payment_method => v_row.paid_with::public.payment_method,
      p_items => t.items
    )
    from (
      select sum(l.part[2]::numeric) as amount,
        jsonb_agg(jsonb_build_object('name', l.part[1], 'line_total', l.part[2]::numeric, 'category_id', c.id)) as items
      from unnest(v_row.lines) as line,
        lateral regexp_match(line, '^(.+) ([0-9.]+) ([a-z_]+)$') as l (part)
        left join public.product_categories as c on c.household_id = v_household and c.key = l.part[3]
    ) as t;
    update public.activity_logs set created_at = now() - v_row.days_ago * interval '1 day'
    where household_id = v_household and created_at = now();
  end loop;
  insert into public.budgets (household_id, starts_on, amount, currency_code)
  values (v_household, (date_trunc('month', v_today) - interval '4 months')::date, 300, 'CAD');

  perform public.add_shopping_items(
    (select id from public.shopping_lists where household_id = v_household and name = 'Groceries'),
    (
      select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'category_id', c.id) || i.item)
      from (values
        ('dairy', '{"name": "Milk", "quantity": 4, "unit": "l"}'::jsonb),
        ('fruits', '{"name": "Bananas"}'),
        ('vegetables', '{"name": "Spinach"}'),
        ('vegetables', '{"name": "Tomatoes", "quantity": 6, "unit": "item"}'),
        ('bakery', '{"name": "Sourdough bread"}'),
        ('frozen', '{"name": "Ice cream", "note": "Vanilla, for Saturday"}')
      ) as i (category, item)
        join public.product_categories as c on c.household_id = v_household and c.key = i.category
    )
  );
  perform public.set_shopping_item_bought(i.id, true)
  from public.shopping_items as i
  where i.household_id = v_household and i.name = 'Spinach' and i.finished_at is null;
  update public.activity_logs set created_at = now() - interval '3 hours'
  where household_id = v_household and action = 'shopping.updated';
  perform set_config('request.jwt.claims', '', true);
end;
$$;
