-- Store prices on shopping lists. They come from another service, so a household has to ask for
-- them first, by choosing its city. Empty means off, and then no item name leaves the app.

alter table public.household_preferences
  add column price_city text
    constraint household_preferences_price_city_check check (char_length(btrim(price_city)) between 1 and 60);
comment on column public.household_preferences.price_city is
  'Where to look up store prices. Empty turns them off.';
-- The policy on this table already leaves changes to administrators.
grant update (price_city) on table public.household_preferences to authenticated;

-- Each look at a list can ask another service about every item on it.
create function private.count_price_lookup(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'viewer');
  perform private.consume_rate_limit('prices.lookup', 300, interval '1 hour');
end;
$$;

create function public.count_price_lookup(p_household_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.count_price_lookup(p_household_id); $$;

revoke execute on function private.count_price_lookup(uuid), public.count_price_lookup(uuid) from public, anon;
grant execute on function private.count_price_lookup(uuid), public.count_price_lookup(uuid) to authenticated;
