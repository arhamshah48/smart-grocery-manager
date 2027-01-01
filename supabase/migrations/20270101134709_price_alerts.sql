-- Things a household wants to hear about when they get cheaper.
--
-- There is no scheduled job. When someone opens the app and the last look was a day ago, the app
-- asks the price service again and saves what it says here. What changed is decided below.

create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null
    constraint price_alerts_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  attempted_at timestamptz,
  -- The cheapest offer at the last look. Empty when no store had one.
  checked_at timestamptz,
  city text,
  currency_code text constraint price_alerts_currency_code_check check (currency_code ~ '^[A-Z]{3}$'),
  store text constraint price_alerts_store_check check (char_length(store) between 1 and 200),
  product text constraint price_alerts_product_check check (char_length(product) between 1 and 500),
  price numeric(12, 2) constraint price_alerts_price_check check (price >= 0),
  pack_quantity numeric(12, 3) constraint price_alerts_pack_quantity_check check (pack_quantity > 0),
  pack_unit public.measurement_unit,
  is_pack_estimate boolean not null default false,
  -- What is compared: the price of 100 g or 100 mL, or the price itself when no size is known.
  value numeric(14, 4) constraint price_alerts_value_check check (value > 0),
  value_unit text constraint price_alerts_value_unit_check check (value_unit in ('g', 'ml', 'each')),
  -- What the next look is held against.
  reference numeric(14, 4),
  dropped_from numeric(14, 4),
  dropped_on date
);
create unique index price_alerts_name_idx on public.price_alerts (household_id, lower(name));
create index price_alerts_created_by_idx on public.price_alerts (created_by);

-- Store prices aren't the household's money, so everyone in it sees them.
alter table public.price_alerts enable row level security;
revoke all on table public.price_alerts from anon, authenticated;
grant select on table public.price_alerts to authenticated;
create policy "Members see their household's price alerts"
  on public.price_alerts for select
  to authenticated
  using (household_id in (select private.my_household_ids('viewer')));

-- The one place that says when to look again: daily or in a new city, and never twice in an hour.
create view public.watched_prices
with (security_invoker = true)
as
select
  a.*,
  (
    r.price_city is not null
    and (a.checked_at is null or a.checked_at < now() - interval '20 hours' or a.city is distinct from r.price_city)
    and (a.attempted_at is null or a.attempted_at < now() - interval '1 hour')
  ) as is_due
from public.price_alerts as a
join public.household_preferences as r on r.household_id = a.household_id;
revoke all on table public.watched_prices from anon, authenticated;
grant select on table public.watched_prices to authenticated;

create function private.add_price_alert(p_household_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
  v_id uuid;
begin
  perform private.require_role(p_household_id, 'member');
  -- One at a time, so that the limit holds.
  perform pg_advisory_xact_lock(hashtextextended('price_alert:' || p_household_id::text, 0));
  select a.id into v_id from public.price_alerts as a
  where a.household_id = p_household_id and lower(a.name) = lower(v_name);
  if v_id is not null then
    return v_id;
  end if;
  if (select r.price_city from public.household_preferences as r where r.household_id = p_household_id) is null then
    raise exception 'prices_off' using errcode = 'P0001';
  end if;
  if (select count(*) from public.price_alerts as a where a.household_id = p_household_id) >= 30 then
    raise exception 'too_many_price_alerts' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('price_alert.add', 60, interval '1 hour');
  insert into public.price_alerts (household_id, name, created_by)
  values (p_household_id, v_name, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create function private.remove_price_alert(p_alert_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(
    (select a.household_id from public.price_alerts as a where a.id = p_alert_id), 'member'
  );
  delete from public.price_alerts as a where a.id = p_alert_id;
end;
$$;

-- Claims what is due, so that two open tabs don't both ask.
create function private.start_price_check(p_household_id uuid)
returns table (alert_id uuid, alert_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'member');
  perform pg_advisory_xact_lock(hashtextextended('price_alert:' || p_household_id::text, 0));
  return query
    update public.price_alerts as a
    set attempted_at = now()
    where a.id in (select w.id from public.watched_prices as w where w.household_id = p_household_id and w.is_due)
    returning a.id, a.name;
end;
$$;

-- Keeps the cheapest offer, and decides whether that is a drop. Under 5% isn't worth saying. The
-- reference only follows a price up, or down once it was said, so a price that creeps down a
-- little each week is mentioned when it adds up. A drop is over once less than 5% of it is left.
-- Returns whether there is something new to say.
create function private.save_price_check(
  p_alert_id uuid,
  p_city text,
  p_offer jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alert public.price_alerts;
  v_offer record;
  v_has_dropped boolean := false;
begin
  perform private.require_role(
    (select a.household_id from public.price_alerts as a where a.id = p_alert_id), 'member'
  );
  select * into v_alert from public.price_alerts as a where a.id = p_alert_id for update;
  if v_alert.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select * into v_offer from jsonb_to_record(coalesce(p_offer, '{}')) as o (
    currency_code text, store text, product text, price numeric, pack_quantity numeric,
    pack_unit public.measurement_unit, is_pack_estimate boolean, value numeric, value_unit text
  );

  if v_offer.value is null then
    -- Nobody sells it now. What it cost before still counts when it comes back.
    v_alert.dropped_from := null;
    v_alert.dropped_on := null;
  elsif v_alert.reference is null
    or v_alert.city is distinct from p_city
    or (v_alert.value_unit, v_alert.currency_code) is distinct from (v_offer.value_unit, v_offer.currency_code)
  then
    -- Nothing to hold it against: the first look, another city, or another way of measuring.
    v_alert.reference := v_offer.value;
    v_alert.dropped_from := null;
    v_alert.dropped_on := null;
  elsif v_offer.value <= v_alert.reference * 0.95 then
    v_has_dropped := true;
    v_alert.dropped_from := v_alert.reference;
    v_alert.dropped_on := (
      select (now() at time zone h.timezone)::date from public.households as h where h.id = v_alert.household_id
    );
    v_alert.reference := v_offer.value;
  elsif v_alert.dropped_from is null or v_offer.value > v_alert.dropped_from * 0.95 then
    v_alert.reference := greatest(v_alert.reference, v_offer.value);
    v_alert.dropped_from := null;
    v_alert.dropped_on := null;
  end if;

  update public.price_alerts as a
  set checked_at = now(),
      city = p_city,
      currency_code = coalesce(v_offer.currency_code, a.currency_code),
      store = v_offer.store,
      product = v_offer.product,
      price = v_offer.price,
      pack_quantity = v_offer.pack_quantity,
      pack_unit = v_offer.pack_unit,
      is_pack_estimate = coalesce(v_offer.is_pack_estimate, false),
      value = v_offer.value,
      value_unit = coalesce(v_offer.value_unit, a.value_unit),
      reference = v_alert.reference,
      dropped_from = v_alert.dropped_from,
      dropped_on = v_alert.dropped_on
  where a.id = p_alert_id;
  return v_has_dropped;
end;
$$;

create function public.add_price_alert(p_household_id uuid, p_name text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.add_price_alert(p_household_id, p_name); $$;
create function public.remove_price_alert(p_alert_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.remove_price_alert(p_alert_id); $$;
create function public.start_price_check(p_household_id uuid)
returns table (alert_id uuid, alert_name text) language sql security invoker set search_path = ''
as $$ select * from private.start_price_check(p_household_id); $$;
create function public.save_price_check(p_alert_id uuid, p_city text, p_offer jsonb default null)
returns boolean language sql security invoker set search_path = ''
as $$ select private.save_price_check(p_alert_id, p_city, p_offer); $$;

revoke execute on function
  private.add_price_alert(uuid, text), public.add_price_alert(uuid, text),
  private.remove_price_alert(uuid), public.remove_price_alert(uuid),
  private.start_price_check(uuid), public.start_price_check(uuid),
  private.save_price_check(uuid, text, jsonb), public.save_price_check(uuid, text, jsonb)
from public, anon;
grant execute on function
  private.add_price_alert(uuid, text), public.add_price_alert(uuid, text),
  private.remove_price_alert(uuid), public.remove_price_alert(uuid),
  private.start_price_check(uuid), public.start_price_check(uuid),
  private.save_price_check(uuid, text, jsonb), public.save_price_check(uuid, text, jsonb)
to authenticated;

-- Not for a look at the prices, which changes many rows. Whoever caused that look refreshes.
create trigger price_alerts_announce_insert after insert on public.price_alerts referencing new table as changed
  for each statement execute function private.announce_change('shopping');
create trigger price_alerts_announce_delete after delete on public.price_alerts referencing old table as changed
  for each statement execute function private.announce_change('shopping');
