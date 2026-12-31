-- Foundation: secure defaults and shared helpers.
--
-- `private` holds everything the Data API must not expose. The API only serves
-- `public`, so nothing in `private` can be called over HTTP.

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Tables, sequences and functions start with no client access. Each migration
-- grants exactly what the app needs, next to the policies that govern it.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Fixed-window rate limiting, counted per user and action. Only functions in this
-- schema call it, so a client can neither skip it nor use up another user's quota.
create table private.rate_limits (
  bucket text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  window_started_at timestamptz not null default now(),
  hits integer not null default 1 check (hits > 0),
  primary key (bucket, user_id)
);
create index rate_limits_user_id_idx on private.rate_limits (user_id);
alter table private.rate_limits enable row level security;

create function private.consume_rate_limit(p_bucket text, p_limit integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits as r (bucket, user_id)
  values (p_bucket, auth.uid())
  on conflict (bucket, user_id) do update
    set hits = case when r.window_started_at <= now() - p_window then 1 else r.hits + 1 end,
        window_started_at = case when r.window_started_at <= now() - p_window then now() else r.window_started_at end
  returning hits into v_hits;

  if v_hits > p_limit then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end;
$$;

create function private.is_valid_timezone(p_timezone text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  -- Region/City names only. Abbreviations such as "EST" ignore daylight saving time.
  if p_timezone !~ '^[A-Za-z_]+(/[A-Za-z0-9_+\-]+)+$' and p_timezone <> 'UTC' then
    return false;
  end if;
  perform now() at time zone p_timezone;
  return true;
exception
  when invalid_parameter_value then
    return false;
end;
$$;
grant execute on function private.is_valid_timezone(text) to authenticated;
