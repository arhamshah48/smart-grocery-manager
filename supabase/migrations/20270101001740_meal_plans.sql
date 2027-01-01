-- Planning meals, keeping favourites, and taking what was cooked out of the kitchen.

create table public.favourite_recipes (
  household_id uuid not null references public.households (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (household_id, recipe_id)
);
create index favourite_recipes_recipe_idx on public.favourite_recipes (recipe_id);

-- Something to eat on a day. Without a recipe it is only a name, such as "Leftovers".
create table public.meal_plans (
  id uuid primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  planned_on date not null,
  meal_type public.meal_type not null,
  -- The title stays when the recipe is deleted.
  recipe_id uuid references public.recipes (id) on delete set null,
  title text not null
    constraint meal_plans_title_check check (title = btrim(title) and char_length(title) between 1 and 100),
  servings smallint not null
    constraint meal_plans_servings_check check (servings between 1 and 24),
  cooked_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_plans_household_id_key unique (household_id, id)
);
create index meal_plans_day_idx on public.meal_plans (household_id, planned_on);
create index meal_plans_recipe_idx on public.meal_plans (recipe_id);
create index meal_plans_created_by_idx on public.meal_plans (created_by);
create trigger meal_plans_set_updated_at
  before update on public.meal_plans
  for each row execute function private.set_updated_at();

-- What cooking a meal took out of the kitchen, so it can be put back after a mistake.
create table public.meal_uses (
  household_id uuid not null,
  meal_id uuid not null,
  movement_id uuid not null,
  primary key (household_id, meal_id, movement_id),
  constraint meal_uses_meal_fkey
    foreign key (household_id, meal_id) references public.meal_plans (household_id, id) on delete cascade,
  constraint meal_uses_movement_fkey
    foreign key (household_id, movement_id) references public.inventory_movements (household_id, id) on delete cascade,
  constraint meal_uses_movement_key unique (household_id, movement_id)
);

alter table public.favourite_recipes enable row level security;
alter table public.meal_plans enable row level security;
alter table public.meal_uses enable row level security;
revoke all on table public.favourite_recipes, public.meal_plans, public.meal_uses from anon, authenticated;
grant select on table public.favourite_recipes, public.meal_plans, public.meal_uses to authenticated;

create policy "Members see their household's favourites"
  on public.favourite_recipes for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));
create policy "Members see their household's meals"
  on public.meal_plans for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));
create policy "Members see what their household's meals used"
  on public.meal_uses for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

-- Helpers ------------------------------------------------------------------------------------

create function private.lock_meal(p_meal_id uuid)
returns public.meal_plans
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plans;
begin
  select * into v_meal from public.meal_plans as m where m.id = p_meal_id for update;
  -- Says "not_found" when there is no such meal, and when it is someone else's.
  perform private.require_role(v_meal.household_id, 'member');
  return v_meal;
end;
$$;

-- The app's own recipes and the household's. Anyone else's might as well not exist.
create function private.require_recipe(p_household_id uuid, p_recipe_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  select r.title into v_title
  from public.recipes as r
  where r.id = p_recipe_id and (r.household_id is null or r.household_id = p_household_id);
  if v_title is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_title;
end;
$$;

-- Nobody plans a dinner ten years from now. A typing mistake in the year is more likely.
create function private.require_meal_day(p_day date)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_day is null or abs(p_day - current_date) > 366 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
end;
$$;

-- Once an hour for each person, because a week is planned one meal at a time.
create function private.log_meal_planning(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.activity_logs as a
    where a.household_id = p_household_id
      and a.created_at > now() - interval '1 hour'
      and a.action = 'meals.planned'
      and a.actor_id = auth.uid()
  ) then
    return;
  end if;
  perform private.log_activity(p_household_id, 'meals.planned', 'meal_plan', null);
end;
$$;

-- Planning -----------------------------------------------------------------------------------

-- IDs come from the caller, so sending the same meals again adds nothing.
create function private.add_meals(p_household_id uuid, p_meals jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal record;
  v_count integer := 0;
begin
  perform private.require_role(p_household_id, 'member');
  if jsonb_typeof(p_meals) is distinct from 'array' or jsonb_array_length(p_meals) not between 1 and 30 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('meals.add', 120, interval '1 hour');

  for v_meal in
    select * from jsonb_to_recordset(p_meals) as t (
      id uuid, planned_on date, meal_type public.meal_type, recipe_id uuid, title text, servings smallint
    )
  loop
    perform private.require_meal_day(v_meal.planned_on);
    insert into public.meal_plans (
      id, household_id, planned_on, meal_type, recipe_id, title, servings, created_by
    )
    values (
      v_meal.id, p_household_id, v_meal.planned_on, v_meal.meal_type, v_meal.recipe_id,
      case when v_meal.recipe_id is null then btrim(v_meal.title)
        else private.require_recipe(p_household_id, v_meal.recipe_id) end,
      v_meal.servings, auth.uid()
    )
    on conflict (id) do nothing;
    if found then
      v_count := v_count + 1;
    elsif not exists (
      select 1 from public.meal_plans as m where m.id = v_meal.id and m.household_id = p_household_id
    ) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
  end loop;
  if v_count > 0 then
    perform private.log_meal_planning(p_household_id);
  end if;
  return v_count;
end;
$$;

create function private.update_meal(
  p_meal_id uuid,
  p_planned_on date,
  p_meal_type public.meal_type,
  p_recipe_id uuid,
  p_title text,
  p_servings integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plans := private.lock_meal(p_meal_id);
begin
  if v_meal.cooked_at is not null then
    raise exception 'already_cooked' using errcode = 'P0001';
  end if;
  perform private.require_meal_day(p_planned_on);
  update public.meal_plans as m
  set planned_on = p_planned_on,
      meal_type = p_meal_type,
      recipe_id = p_recipe_id,
      title = case when p_recipe_id is null then btrim(p_title)
        else private.require_recipe(v_meal.household_id, p_recipe_id) end,
      servings = p_servings
  where m.id = p_meal_id;
  perform private.log_meal_planning(v_meal.household_id);
end;
$$;

-- What a cooked meal used stays used.
create function private.remove_meal(p_meal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plans := private.lock_meal(p_meal_id);
begin
  delete from public.meal_plans as m where m.id = v_meal.id;
  perform private.log_meal_planning(v_meal.household_id);
end;
$$;

create function private.set_favourite_recipe(p_household_id uuid, p_recipe_id uuid, p_is_favourite boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'member');
  if p_is_favourite then
    perform private.require_recipe(p_household_id, p_recipe_id);
    insert into public.favourite_recipes (household_id, recipe_id)
    values (p_household_id, p_recipe_id)
    on conflict do nothing;
  else
    delete from public.favourite_recipes as f
    where f.household_id = p_household_id and f.recipe_id = p_recipe_id;
  end if;
end;
$$;

-- Cooking -----------------------------------------------------------------------------------

-- Takes an amount of a product out of the kitchen, from whatever has to be used first. Nothing
-- past its expiry date is counted. Returns the movements it made.
create function private.use_product(
  p_household_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_unit public.measurement_unit
)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.inventory_batches;
  v_needed numeric;
  -- In grams, millilitres or items.
  v_left numeric := p_quantity * private.unit_factor(p_unit);
  v_today date;
begin
  if p_quantity is null or p_quantity <= 0 or p_unit is null then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  select (now() at time zone h.timezone)::date into v_today from public.households as h where h.id = p_household_id;
  for v_batch in
    select * from public.inventory_batches as b
    where b.household_id = p_household_id and b.product_id = p_product_id and b.quantity > 0
      and private.unit_dimension(b.unit) = private.unit_dimension(p_unit)
      and not (b.date_type = 'expiry' and b.use_by_date < v_today)
    order by b.use_by_date nulls last, b.created_at, b.id
    for update
  loop
    v_needed := least(round(v_left / private.unit_factor(v_batch.unit), 3), v_batch.quantity);
    exit when v_needed <= 0;
    return next private.record_movement(v_batch, 'consumed', -v_needed, null);
    v_left := v_left - v_needed * private.unit_factor(v_batch.unit);
  end loop;
  -- Kilograms and litres are kept to three decimals, so half a gram can be lost to rounding.
  if v_left > (case when p_unit = 'item' then 0.0005 else 0.6 end) then
    raise exception 'not_enough' using errcode = 'P0001';
  end if;
end;
$$;

-- Everything in `p_uses` comes out together, or nothing does. Cooking a cooked meal again does
-- nothing, so a repeated tap doesn't use things twice.
create function private.cook_meal(p_meal_id uuid, p_uses jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plans := private.lock_meal(p_meal_id);
begin
  if v_meal.cooked_at is not null then
    return;
  end if;
  if jsonb_typeof(p_uses) is distinct from 'array' or jsonb_array_length(p_uses) > 40 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('inventory.change', 1000, interval '1 hour');

  insert into public.meal_uses (household_id, meal_id, movement_id)
  select v_meal.household_id, v_meal.id, m.movement_id
  -- In the order of the products, so two people cooking at once can't wait for each other.
  from (
    select * from jsonb_to_recordset(p_uses) as t (
      product_id uuid, quantity numeric, unit public.measurement_unit
    )
    order by t.product_id
  ) as u
  cross join lateral private.use_product(v_meal.household_id, u.product_id, u.quantity, u.unit) as m (movement_id);

  update public.meal_plans as m set cooked_at = now() where m.id = v_meal.id;
  perform private.log_activity(
    v_meal.household_id, 'meal.cooked', 'meal_plan', v_meal.id, jsonb_build_object('name', v_meal.title)
  );
end;
$$;

-- Puts back what it used. If any of it has changed since, nothing is put back.
create function private.undo_cooking(p_meal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plans := private.lock_meal(p_meal_id);
  v_movement_id uuid;
begin
  if v_meal.cooked_at is null then
    return;
  end if;
  for v_movement_id in
    select u.movement_id
    from public.meal_uses as u
    join public.inventory_movements as m on m.household_id = u.household_id and m.id = u.movement_id
    where u.household_id = v_meal.household_id and u.meal_id = v_meal.id
    -- The latest first, in case one batch was used for two things.
    order by m.batch_id, m.position desc
  loop
    perform private.undo_inventory_movement(v_movement_id, gen_random_uuid());
  end loop;
  delete from public.meal_uses as u where u.household_id = v_meal.household_id and u.meal_id = v_meal.id;
  update public.meal_plans as m set cooked_at = null where m.id = v_meal.id;
  perform private.log_activity(
    v_meal.household_id, 'meal.uncooked', 'meal_plan', v_meal.id, jsonb_build_object('name', v_meal.title)
  );
end;
$$;

-- What the API calls ---------------------------------------------------------------------------

create function public.add_meals(p_household_id uuid, p_meals jsonb)
returns integer language sql security invoker set search_path = ''
as $$ select private.add_meals(p_household_id, p_meals); $$;

create function public.update_meal(
  p_meal_id uuid,
  p_planned_on date,
  p_meal_type public.meal_type,
  p_servings integer,
  p_recipe_id uuid default null,
  p_title text default null
)
returns void language sql security invoker set search_path = ''
as $$ select private.update_meal(p_meal_id, p_planned_on, p_meal_type, p_recipe_id, p_title, p_servings); $$;

create function public.remove_meal(p_meal_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_meal(p_meal_id); $$;

create function public.cook_meal(p_meal_id uuid, p_uses jsonb)
returns void language sql security invoker set search_path = ''
as $$ select private.cook_meal(p_meal_id, p_uses); $$;

create function public.undo_cooking(p_meal_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.undo_cooking(p_meal_id); $$;

create function public.set_favourite_recipe(p_household_id uuid, p_recipe_id uuid, p_is_favourite boolean)
returns void language sql security invoker set search_path = ''
as $$ select private.set_favourite_recipe(p_household_id, p_recipe_id, p_is_favourite); $$;

grant execute on function
  private.add_meals(uuid, jsonb),
  private.update_meal(uuid, date, public.meal_type, uuid, text, integer),
  private.remove_meal(uuid),
  private.cook_meal(uuid, jsonb),
  private.undo_cooking(uuid),
  private.set_favourite_recipe(uuid, uuid, boolean),
  public.add_meals(uuid, jsonb),
  public.update_meal(uuid, date, public.meal_type, integer, uuid, text),
  public.remove_meal(uuid),
  public.cook_meal(uuid, jsonb),
  public.undo_cooking(uuid),
  public.set_favourite_recipe(uuid, uuid, boolean)
to authenticated;
