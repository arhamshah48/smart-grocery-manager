-- Telling open pages that something changed, and remembering which notifications were seen.

-- Notifications themselves aren't stored. They are worked out from what is in the kitchen, so one
-- about a carton goes away when the carton does. `key` names one of them, such as
-- "batch:<id>:soon". It says nothing that its owner couldn't see anyway.
create table public.notification_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  key text not null
    constraint notification_reads_key_check check (char_length(key) between 1 and 120),
  read_at timestamptz not null default now(),
  primary key (user_id, household_id, key)
);
create index notification_reads_household_idx on public.notification_reads (household_id);

alter table public.notification_reads enable row level security;
revoke all on table public.notification_reads from anon, authenticated;
grant select on table public.notification_reads to authenticated;
create policy "People see what they have read"
  on public.notification_reads for select
  to authenticated
  using (user_id = (select auth.uid()));

create function private.mark_notifications_read(p_household_id uuid, p_keys text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(p_household_id, 'viewer');
  if p_keys is null or cardinality(p_keys) > 200 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform private.consume_rate_limit('notifications.read', 300, interval '1 hour');
  insert into public.notification_reads (user_id, household_id, key)
  select distinct auth.uid(), p_household_id, t.key from unnest(p_keys) as t (key)
  on conflict (user_id, household_id, key) do update set read_at = now();
  delete from public.notification_reads as r
  where r.user_id = auth.uid() and r.household_id = p_household_id and r.read_at < now() - interval '180 days';
end;
$$;

create function public.mark_notifications_read(p_household_id uuid, p_keys text[])
returns void language sql security invoker set search_path = ''
as $$ select private.mark_notifications_read(p_household_id, p_keys); $$;

-- Live updates -------------------------------------------------------------------------------
--
-- A message only says which part of the household changed, never what it is. The page then loads
-- it again through the usual rules. Money has a topic of its own, because even "something was
-- bought" is for those who may see what things cost.

create function private.announce_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_area text := tg_argv[0];
begin
  for v_household_id in select distinct c.household_id from changed as c where c.household_id is not null loop
    perform realtime.send(
      jsonb_build_object('area', v_area),
      'changed',
      'household:' || v_household_id || case when v_area = 'money' then ':money' else '' end,
      true
    );
  end loop;
  return null;
end;
$$;

-- Once for each statement, however many rows it changes.
do $$
declare
  v_table text;
  v_area text;
begin
  for v_table, v_area in
    select * from (values
      ('inventory_batches', 'inventory'),
      ('products', 'inventory'),
      ('shopping_lists', 'shopping'),
      ('shopping_items', 'shopping'),
      ('meal_plans', 'meals'),
      ('food_rules', 'recipes'),
      ('recipes', 'recipes'),
      ('favourite_recipes', 'recipes'),
      ('purchases', 'money'),
      ('budgets', 'money'),
      ('household_members', 'household')
    ) as t (table_name, area)
  loop
    execute format(
      'create trigger %1$s_announce_insert after insert on public.%1$I referencing new table as changed
         for each statement execute function private.announce_change(%2$L)', v_table, v_area);
    execute format(
      'create trigger %1$s_announce_update after update on public.%1$I referencing new table as changed
         for each statement execute function private.announce_change(%2$L)', v_table, v_area);
    execute format(
      'create trigger %1$s_announce_delete after delete on public.%1$I referencing old table as changed
         for each statement execute function private.announce_change(%2$L)', v_table, v_area);
  end loop;
end;
$$;

-- Listening is all anyone can do. There is no policy for sending, so nobody can fake a message.
create policy "Members hear that their household changed"
  on realtime.messages for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (
      (select realtime.topic()) in (select 'household:' || h from private.my_household_ids('viewer') as h)
      or (select realtime.topic()) in (select 'household:' || h || ':money' from private.my_money_household_ids() as h)
    )
  );

grant execute on function
  private.mark_notifications_read(uuid, text[]),
  public.mark_notifications_read(uuid, text[])
to authenticated;
