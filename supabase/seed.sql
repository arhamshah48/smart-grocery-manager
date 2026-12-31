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
