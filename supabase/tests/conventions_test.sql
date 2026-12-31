-- Project-wide rules. A new table or function that breaks one fails here.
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

select plan(10);

select is_empty(
  $$select c.relname from pg_class as c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'every table in public has row-level security'
);
select is_empty(
  $$select c.relname from pg_class as c
    where c.relnamespace = 'private'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'every table in private has row-level security'
);
select is_empty(
  $$select c.relname, p.priv
    from pg_class as c
    cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as p (priv)
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege('anon', c.oid, p.priv)$$,
  'signed-out visitors have no access to any table'
);
select is_empty(
  $$select p.proname from pg_proc as p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and has_function_privilege('anon', p.oid, 'EXECUTE')$$,
  'signed-out visitors can call no function'
);
select is_empty(
  $$select p.proname from pg_proc as p where p.pronamespace = 'public'::regnamespace and p.prosecdef$$,
  'no function the API exposes runs with elevated rights'
);
select is_empty(
  $$select p.proname from pg_proc as p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and not coalesce(p.proconfig @> array['search_path=""'], false)$$,
  'every function pins its search path'
);
select is_empty(
  $$select p.tablename, p.policyname from pg_policies as p
    where p.schemaname = 'public' and p.roles <> '{authenticated}'$$,
  'every policy names the authenticated role'
);
select is_empty(
  $$select p.tablename, p.policyname from pg_policies as p
    where p.schemaname = 'public' and p.cmd in ('UPDATE', 'INSERT', 'ALL') and p.with_check is null$$,
  'every policy that writes checks the resulting row'
);
select is_empty(
  $$select con.conrelid::regclass, con.conname
    from pg_constraint as con
    where con.contype = 'f'
      and con.connamespace in ('public'::regnamespace, 'private'::regnamespace)
      and not exists (
        select 1 from pg_index as i
        where i.indrelid = con.conrelid and i.indkey[0] = con.conkey[1]
      )$$,
  'every foreign key has an index'
);

select is_empty(
  $$select c.relname from pg_class as c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)$$,
  'every view uses the reader''s own access'
);

select * from finish();
rollback;
