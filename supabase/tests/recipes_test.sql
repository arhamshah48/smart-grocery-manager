-- Recipes and food rules: who reads them, who changes them, and what can't get in.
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


create function pg_temp.recipe(p_changes jsonb default '{}') returns jsonb language sql as $$
  select '{"title": "Test chickpeas", "summary": "Warm.", "cuisine": "Indian", "meal_types": ["dinner"],
    "difficulty": "easy", "prep_minutes": 5, "cook_minutes": 10, "servings": 2, "vessel": "bowl",
    "steps": ["Warm them.", "Eat them."],
    "ingredients": [{"name": "Chickpeas", "quantity": 400, "unit": "g"}, {"name": "Salt", "is_optional": true}]
  }'::jsonb || p_changes;
$$;
grant execute on function pg_temp.recipe(jsonb) to public;

select plan(50);

-- The app's own recipes
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select cmp_ok((select count(*) from public.recipes where source = 'curated'), '>=', 30::bigint, 'everyone who is signed in reads the app''s recipes');
select is_empty($$select r.id from public.recipes as r where not exists (select 1 from public.recipe_ingredients as i where i.recipe_id = r.id)$$, 'and each has ingredients');
select throws_ok($$delete from public.recipes$$, '42501', null, 'nobody deletes them directly');
select throws_ok($$update public.recipes set title = 'Mine'$$, '42501', null, 'or changes them');
select throws_ok($$select public.delete_recipe('c0000000-0000-4000-8000-000000000001')$$, 'P0001', 'not_found', 'or deletes one through the function');

-- Keeping one from the assistant
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select lives_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', pg_temp.recipe('{"source": "curated", "household_id": null}'))$$, 'a member keeps a recipe');
select results_eq($$select source, household_id, created_by from public.recipes where id = '33333333-0000-4000-8000-000000000001'$$,
  $$values ('ai'::public.recipe_source, '22222222-0000-4000-8000-000000000001'::uuid, '11111111-0000-4000-8000-000000000003'::uuid)$$, 'it always says that AI wrote it, whatever was sent');
select results_eq($$select position, name, quantity, is_optional from public.recipe_ingredients where recipe_id = '33333333-0000-4000-8000-000000000001' order by position$$,
  $$values (1::smallint, 'Chickpeas', 400.000::numeric(10, 3), false), (2::smallint, 'Salt', null, true)$$, 'its ingredients keep their order');
select lives_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001', pg_temp.recipe())$$, 'sending it again is fine');
select is((select count(*) from public.recipe_ingredients where recipe_id = '33333333-0000-4000-8000-000000000001'), 2::bigint, 'and adds nothing');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe('{"ingredients": []}'))$$, 'P0001', 'invalid', 'a recipe needs ingredients');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe('{"steps": []}'))$$, '23514', null, 'and steps');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe('{"steps": [" "]}'))$$, '23514', null, 'that say something');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe('{"servings": 0}'))$$, '23514', null, 'for someone');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe('{"ingredients": [{"name": "Rice", "quantity": 0, "unit": "g"}]}'))$$, '23514', null, 'an amount is never zero');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe('{"ingredients": [{"name": "Rice", "quantity": 5}]}'))$$, '23514', null, 'and never without its unit');

select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is((select count(*) from public.recipes where household_id is not null), 1::bigint, 'a viewer reads the household''s recipes');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe())$$, 'P0001', 'forbidden', 'but can''t add one');
select throws_ok($$select public.delete_recipe('33333333-0000-4000-8000-000000000001')$$, 'P0001', 'forbidden', 'or delete one');

select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty($$select 1 from public.recipes where household_id is not null$$, 'another household doesn''t see it');
select is_empty($$select 1 from public.recipe_ingredients where recipe_id = '33333333-0000-4000-8000-000000000001'$$, 'or its ingredients');
select throws_ok($$select public.delete_recipe('33333333-0000-4000-8000-000000000001')$$, 'P0001', 'not_found', 'or learns that it exists');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000009', '33333333-0000-4000-8000-000000000001', pg_temp.recipe())$$, 'P0001', 'not_found', 'even by using its ID');
select throws_ok($$select public.save_recipe('22222222-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.recipe())$$, 'P0001', 'not_found', 'nobody adds a recipe to someone else''s household');

select pg_temp.act_as('11111111-0000-4000-8000-000000000002');
select lives_ok($$select public.delete_recipe('33333333-0000-4000-8000-000000000001')$$, 'a member deletes what the household kept');

-- Food rules
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
-- Vegetarian or Pure Jain, asked before anything else
select lives_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', 'vegetarian', '{salt,oil}')$$, 'a member chooses what the household eats');
select results_eq($$select diets, staples from public.food_rules$$, $$values ('{vegetarian}'::text[], '{salt,oil}'::text[])$$, 'and it is kept, with the usual staples');
select lives_ok($$select public.save_food_rules('22222222-0000-4000-8000-000000000001', p_diets => '{vegetarian,vegan}', p_allergies => '{milk}', p_staples => '{salt}')$$, 'the rest is filled in later');
select lives_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', 'jain', '{sugar}')$$, 'the choice can change');
select results_eq($$select diets, allergies, staples from public.food_rules$$, $$values ('{jain,vegan}'::text[], '{milk}'::text[], '{salt}'::text[])$$, 'and nothing else does, least of all an allergy');
select throws_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', 'pescatarian')$$, 'P0001', 'invalid', 'nothing else can be chosen');
select throws_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', null)$$, 'P0001', 'invalid', 'and it can''t be empty');
select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select throws_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', 'vegetarian')$$, 'P0001', 'forbidden', 'a viewer can''t choose');
select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select throws_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', 'vegetarian')$$, 'P0001', 'not_found', 'and nobody can for another household');
select is_empty($$select 1 from public.food_rules$$, 'or see what it chose');
set local role anon;
select throws_ok($$select public.choose_kitchen('22222222-0000-4000-8000-000000000001', 'vegetarian')$$, '42501', null, 'nobody can without signing in');
select pg_temp.act_as('11111111-0000-4000-8000-000000000003');
select is((select diets from public.food_rules), '{jain,vegan}'::text[], 'none of that changed anything');
select is_empty($$
  select r.title from public.recipes as r join public.recipe_ingredients as i on i.recipe_id = r.id
  where r.household_id is null and i.name ~* '\m(chicken|beef|pork|meat|lamb|fish|salmon|tuna|shrimp|eggs?)\M'
$$, 'the app''s own recipes have no meat, fish or eggs');
select is((select count(*) from public.recipes as r where r.household_id is null and not exists (select 1 from public.recipe_ingredients as i where i.recipe_id = r.id)), 0::bigint, 'and each has its ingredients');

select lives_ok($$select public.save_food_rules('22222222-0000-4000-8000-000000000001', p_diets => '{jain}', p_allergies => '{peanut}', p_notes => '  ')$$, 'a member says what the household eats');
select results_eq($$select diets, allergies, notes from public.food_rules$$, $$values ('{jain}'::text[], '{peanut}'::text[], null::text)$$, 'and it is kept');
select results_eq($$select distinct details from public.activity_logs where action = 'food_rules.changed'$$, $$values ('{}'::jsonb)$$, 'the history doesn''t say what anyone is allergic to');
select throws_ok($$select public.save_food_rules('22222222-0000-4000-8000-000000000001', p_avoided => '{""}')$$, '23514', null, 'an empty word is refused');
select throws_ok($$update public.food_rules set allergies = '{}'$$, '42501', null, 'the rules can''t be changed directly');

select pg_temp.act_as('11111111-0000-4000-8000-000000000004');
select is((select count(*) from public.food_rules), 1::bigint, 'a viewer reads them');
select throws_ok($$select public.save_food_rules('22222222-0000-4000-8000-000000000001')$$, 'P0001', 'forbidden', 'and can''t change them');

select pg_temp.act_as('11111111-0000-4000-8000-000000000009');
select is_empty($$select 1 from public.food_rules$$, 'another household doesn''t see them');
select throws_ok($$select public.save_food_rules('22222222-0000-4000-8000-000000000001')$$, 'P0001', 'not_found', 'or change them');
select throws_ok($$select public.count_question('22222222-0000-4000-8000-000000000001')$$, 'P0001', 'not_found', 'questions are only counted for someone in the household');
do $$ begin for i in 1..30 loop perform public.count_question('22222222-0000-4000-8000-000000000009'); end loop; end $$;
select throws_ok($$select public.count_question('22222222-0000-4000-8000-000000000009')$$, 'P0001', 'rate_limited', 'and there is a limit to them');

select * from finish();
rollback;
