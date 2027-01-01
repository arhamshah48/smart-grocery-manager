-- Recipes, and what each household eats and doesn't.
--
-- Nothing here says which allergens a recipe contains. That is worked out from its ingredients
-- every time it is read, so a recipe can't claim to be safe, and correcting one fact about an
-- ingredient corrects every recipe that uses it.

-- Cups and spoons belong to recipes. Nothing in the kitchen is counted in them.
create type public.recipe_unit as enum (
  'item', 'g', 'kg', 'oz', 'lb', 'ml', 'l', 'fl_oz', 'tsp', 'tbsp', 'cup'
);
create type public.recipe_source as enum ('curated', 'ai');
create type public.recipe_difficulty as enum ('easy', 'medium', 'hard');
create type public.meal_type as enum ('breakfast', 'lunch', 'dinner', 'snack');

-- A list of short, non-empty texts. Used in the check constraints below.
create function private.is_text_list(p_list text[], p_max_items integer, p_max_length integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_list) <= p_max_items
    and not exists (
      select 1 from unnest(p_list) as t (entry)
      where t.entry is null or t.entry <> btrim(t.entry) or char_length(t.entry) not between 1 and p_max_length
    );
$$;
grant execute on function private.is_text_list(text[], integer, integer) to authenticated;

-- The app's own recipes have no household, and everyone who is signed in can read them. The
-- rest belong to one household. They can only come from the assistant, and always say so.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  title text not null
    constraint recipes_title_check check (title = btrim(title) and char_length(title) between 1 and 100),
  summary text not null
    constraint recipes_summary_check check (char_length(summary) between 1 and 300),
  cuisine text not null
    constraint recipes_cuisine_check check (cuisine = btrim(cuisine) and char_length(cuisine) between 1 and 40),
  meal_types public.meal_type[] not null
    constraint recipes_meal_types_check check (cardinality(meal_types) between 1 and 4),
  difficulty public.recipe_difficulty not null,
  prep_minutes smallint not null
    constraint recipes_prep_minutes_check check (prep_minutes between 0 and 1440),
  cook_minutes smallint not null
    constraint recipes_cook_minutes_check check (cook_minutes between 0 and 1440),
  servings smallint not null
    constraint recipes_servings_check check (servings between 1 and 24),
  vessel text not null default 'bowl'
    constraint recipes_vessel_check check (vessel in ('bowl', 'plate', 'pan', 'glass')),
  steps text[] not null
    constraint recipes_steps_check check (cardinality(steps) >= 1 and private.is_text_list(steps, 20, 600)),
  source public.recipe_source not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint recipes_source_check check ((source = 'curated') = (household_id is null))
);
create index recipes_household_idx on public.recipes (household_id, created_at desc);
create index recipes_created_by_idx on public.recipes (created_by);

-- An empty quantity means "to taste". It never means zero. `other_quantity` is the same amount
-- said another way by whoever wrote the recipe, such as 300 g or 2 items. Weight, volume and
-- items are never converted into each other.
create table public.recipe_ingredients (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position smallint not null
    constraint recipe_ingredients_position_check check (position between 1 and 40),
  name text not null
    constraint recipe_ingredients_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  quantity numeric(10, 3),
  unit public.recipe_unit,
  other_quantity numeric(10, 3),
  other_unit public.recipe_unit,
  preparation text
    constraint recipe_ingredients_preparation_check check (char_length(preparation) between 1 and 100),
  is_optional boolean not null default false,
  primary key (recipe_id, position),
  constraint recipe_ingredients_quantity_check check (quantity > 0 and (quantity is null) = (unit is null)),
  constraint recipe_ingredients_other_check check (
    other_quantity > 0 and (other_quantity is null) = (other_unit is null)
    and (other_quantity is null or quantity is not null)
  )
);

-- One set of rules for the whole household, because one pot feeds everyone in it, and because
-- a child's allergy matters whether or not the child has an account. `diets` and `allergies`
-- hold the keys from src/constants/ingredients.ts, where what they mean is written down.
create table public.food_rules (
  household_id uuid primary key references public.households (id) on delete cascade,
  diets text[] not null default '{}'
    constraint food_rules_diets_check check (private.is_text_list(diets, 20, 40)),
  allergies text[] not null default '{}'
    constraint food_rules_allergies_check check (private.is_text_list(allergies, 40, 40)),
  avoided text[] not null default '{}'
    constraint food_rules_avoided_check check (private.is_text_list(avoided, 40, 60)),
  disliked text[] not null default '{}'
    constraint food_rules_disliked_check check (private.is_text_list(disliked, 40, 60)),
  cuisines text[] not null default '{}'
    constraint food_rules_cuisines_check check (private.is_text_list(cuisines, 40, 40)),
  staples text[] not null default '{}'
    constraint food_rules_staples_check check (private.is_text_list(staples, 40, 40)),
  notes text
    constraint food_rules_notes_check check (char_length(notes) between 1 and 500),
  updated_at timestamptz not null default now()
);
create trigger food_rules_set_updated_at
  before update on public.food_rules
  for each row execute function private.set_updated_at();

-- Access --------------------------------------------------------------------------------------

alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.food_rules enable row level security;
revoke all on table public.recipes, public.recipe_ingredients, public.food_rules from anon, authenticated;

-- Reading only. The functions below make the changes.
grant select on table public.recipes, public.recipe_ingredients, public.food_rules to authenticated;

create policy "Everyone reads the app's recipes, and members their household's"
  on public.recipes for select
  to authenticated
  using (household_id is null or household_id in (select private.my_household_ids('viewer')));

create policy "Ingredients are read with their recipe"
  on public.recipe_ingredients for select
  to authenticated
  using (recipe_id in (select r.id from public.recipes as r));

create policy "Members see their household's food rules"
  on public.food_rules for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

-- Changes ---------------------------------------------------------------------------------------

create function private.save_food_rules(
  p_household_id uuid,
  p_diets text[],
  p_allergies text[],
  p_avoided text[],
  p_disliked text[],
  p_cuisines text[],
  p_staples text[],
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'member');
  insert into public.food_rules as f (
    household_id, diets, allergies, avoided, disliked, cuisines, staples, notes
  )
  values (
    p_household_id, p_diets, p_allergies, p_avoided, p_disliked, p_cuisines, p_staples, nullif(btrim(p_notes), '')
  )
  on conflict (household_id) do update set
    diets = excluded.diets,
    allergies = excluded.allergies,
    avoided = excluded.avoided,
    disliked = excluded.disliked,
    cuisines = excluded.cuisines,
    staples = excluded.staples,
    notes = excluded.notes;
  -- Says that they changed and not how. Someone's allergy isn't for the history.
  perform private.log_activity(p_household_id, 'food_rules.changed', 'food_rules', null);
end;
$$;

-- Keeps a recipe the assistant wrote. The ID comes from the caller, so trying again after a
-- lost answer doesn't keep it twice.
create function private.save_recipe(p_household_id uuid, p_recipe_id uuid, p_recipe jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  perform private.require_role(p_household_id, 'member');
  if jsonb_typeof(p_recipe -> 'ingredients') is distinct from 'array'
    or jsonb_array_length(p_recipe -> 'ingredients') not between 1 and 40
  then
    raise exception 'invalid' using errcode = 'P0001';
  end if;

  select r.household_id into v_household_id from public.recipes as r where r.id = p_recipe_id;
  if found then
    if v_household_id is distinct from p_household_id then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    return p_recipe_id;
  end if;

  -- One at a time for each household, so the limit holds.
  perform 1 from public.households as h where h.id = p_household_id for update;
  if (select count(*) from public.recipes as r where r.household_id = p_household_id) >= 200 then
    raise exception 'too_many_recipes' using errcode = 'P0001';
  end if;

  insert into public.recipes (
    id, household_id, title, summary, cuisine, meal_types, difficulty, prep_minutes, cook_minutes, servings,
    vessel, steps, source, created_by
  )
  select
    p_recipe_id, p_household_id, r.title, r.summary, r.cuisine, r.meal_types, r.difficulty, r.prep_minutes,
    r.cook_minutes, r.servings, r.vessel, r.steps, 'ai', auth.uid()
  from jsonb_to_record(p_recipe) as r (
    title text, summary text, cuisine text, meal_types public.meal_type[], difficulty public.recipe_difficulty,
    prep_minutes smallint, cook_minutes smallint, servings smallint, vessel text, steps text[]
  );
  insert into public.recipe_ingredients (
    recipe_id, position, name, quantity, unit, other_quantity, other_unit, preparation, is_optional
  )
  select
    p_recipe_id, i.position, i.name, i.quantity, i.unit, i.other_quantity, i.other_unit, i.preparation,
    coalesce(i.is_optional, false)
  from rows from (
    jsonb_to_recordset(p_recipe -> 'ingredients') as (
      name text, quantity numeric, unit public.recipe_unit, other_quantity numeric,
      other_unit public.recipe_unit, preparation text, is_optional boolean
    )
  ) with ordinality as i (
    name, quantity, unit, other_quantity, other_unit, preparation, is_optional, position
  );
  perform private.log_activity(
    p_household_id, 'recipe.saved', 'recipe', p_recipe_id, jsonb_build_object('name', p_recipe ->> 'title')
  );
  return p_recipe_id;
end;
$$;

create function private.delete_recipe(p_recipe_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipe public.recipes;
begin
  select * into v_recipe from public.recipes as r where r.id = p_recipe_id and r.household_id is not null;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform private.require_role(v_recipe.household_id, 'member');
  delete from public.recipes as r where r.id = p_recipe_id;
  perform private.log_activity(
    v_recipe.household_id, 'recipe.deleted', 'recipe', p_recipe_id, jsonb_build_object('name', v_recipe.title)
  );
end;
$$;

-- Counts a question to the assistant. Each one costs whoever runs the app money.
create function private.count_question(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'viewer');
  perform private.consume_rate_limit('assistant_hour', 30, interval '1 hour');
  perform private.consume_rate_limit('assistant_day', 100, interval '1 day');
end;
$$;

-- What the API calls ---------------------------------------------------------------------------

create function public.save_food_rules(
  p_household_id uuid,
  p_diets text[] default '{}',
  p_allergies text[] default '{}',
  p_avoided text[] default '{}',
  p_disliked text[] default '{}',
  p_cuisines text[] default '{}',
  p_staples text[] default '{}',
  p_notes text default null
)
returns void language sql security invoker set search_path = ''
as $$
  select private.save_food_rules(
    p_household_id, p_diets, p_allergies, p_avoided, p_disliked, p_cuisines, p_staples, p_notes
  );
$$;

create function public.save_recipe(p_household_id uuid, p_recipe_id uuid, p_recipe jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select private.save_recipe(p_household_id, p_recipe_id, p_recipe); $$;

create function public.delete_recipe(p_recipe_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_recipe(p_recipe_id); $$;

create function public.count_question(p_household_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.count_question(p_household_id); $$;

grant execute on function
  private.save_food_rules(uuid, text[], text[], text[], text[], text[], text[], text),
  private.save_recipe(uuid, uuid, jsonb),
  private.delete_recipe(uuid),
  private.count_question(uuid),
  public.save_food_rules(uuid, text[], text[], text[], text[], text[], text[], text),
  public.save_recipe(uuid, uuid, jsonb),
  public.delete_recipe(uuid),
  public.count_question(uuid)
to authenticated;
