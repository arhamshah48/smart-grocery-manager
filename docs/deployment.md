# Deployment

The app runs on Vercel with a hosted Supabase project. Steps 1 and 2 have been carried out once. The email settings and step 3 still have to be checked.

## 1. Supabase

Create a project in a Canadian region (`ca-central-1`), then connect this folder and apply the migrations:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref your-project-ref
```

```bash
npx supabase db push
```

`db push` doesn't load `seed.sql`. Never load it into a hosted project: its passwords are public.

Then, in the dashboard under Authentication:

| Setting | Value |
| --- | --- |
| Site URL | Your app's address |
| Redirect URLs | `https://your-app/**`, and one for Vercel previews if you use them |
| Confirm email | On. Invitations depend on it. |
| Enable phone confirmations | On, with phone sign-in off. Otherwise Supabase reveals who has an account to anyone who calls it directly. |
| Minimum password length | 10 |
| Leaked password protection | On, if your plan has it |
| Email templates | Copy `supabase/templates/confirmation.html` and `recovery.html` |
| SMTP | Your own email service. The built-in one is only for testing and sends very few emails. |

Under API settings, expose only the `public` schema. The migrations create the private `receipts` bucket and its rules, so there is nothing to set up under Storage.

Live updates need nothing either, because the migrations create their rules. Under Realtime settings, turn off **Allow public access**, so only private topics exist. On the free plan at most 200 pages can listen at once. The others still work, and catch up when someone comes back to them.

## 2. Vercel

Import the repository and set these for Production and Preview:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `SITE_URL` | Your address, if you use your own domain. Leave it out for previews. |
| `OPEN_FOOD_FACTS_USER_AGENT` | A name and contact address, such as `MyApp/1.0 (me@example.com)`. The catalogue asks for this and may block apps that don't send it. |
| `ANTHROPIC_API_KEY` | Turns on AI in the Kitchen Assistant. Mark it as sensitive. Leave it out and the app answers from its own recipes. |
| `ASSISTANT_MODEL` | Only to use a model other than the default |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends invitations by email. Without both, people copy the link. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | CAPTCHA. See [Protecting sign-in](#protecting-sign-in). |
| `SUPABASE_SECRET_KEY` | Address forwarding. See the same section. Mark it as sensitive. |

The default model needs the provider account to allow 30-day data retention. A request the model declines is passed to another of the same provider's models. Set a spending limit with the provider before adding the key.

Put the functions in the region closest to the database (`yul1` for Montréal). Use a separate Supabase project for previews, so tests never touch real households.

Reading a receipt takes a second or two of processor time and up to 60 seconds at the worst, which `maxDuration` on that page allows. Its files add about 75 MB to that page's function, under Vercel's limit of 250 MB.

### Email

Supabase sends the emails for confirming an address and for a new password. The app sends invitations. One account with [Resend](https://resend.com) can do both: verify your domain there, give Supabase its SMTP details, and set the two variables above.

### Protecting sign-in

Do this before strangers can sign up. The order matters, because Supabase refuses every sign-in that is missing what it expects.

1. Make a [Turnstile](https://developers.cloudflare.com/turnstile/) widget for your address. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and deploy.
2. In Supabase, under Authentication, turn on CAPTCHA protection with the widget's secret key. Sign in straight away to check it.
3. In Supabase, make a new secret key used only for this. Set `SUPABASE_SECRET_KEY` and deploy.
4. Under Authentication > Rate Limits, turn on IP address forwarding.

To go back, turn it off in Supabase first.

## 3. Check it

1. Create an account and confirm it from a real inbox.
2. Create a household, invite a second address, and join from another device.
3. Reset a password.
4. On a phone, scan a barcode and photograph a receipt. The first receipt after a while is slower, because the reader has to start.
5. With a key, ask the Kitchen Assistant something, and check that the answer says it was written by AI.
6. Run `npx supabase db advisors --linked` and fix what it reports.

## Keeping it running

**Uptime.** `/health` answers `{"ok":true}` when the app runs and reaches Supabase, and 503 when it doesn't. Point any uptime monitor at it. On the free plan Supabase pauses a project that nobody has used for a week, and checking every few hours shows when that has happened.

**Errors.** They are lines of JSON in Vercel's logs, with `"level":"error"`. The number on someone's error page is the `digest` in the log.

**Backups.** The free plan has none. Make one each week, and before every migration:

```bash
npx supabase db dump --linked --data-only --file backup.sql
```

It holds people's private data, so keep it encrypted, and never in this repository. Photos of receipts aren't in it. To get data back, apply the migrations to an empty project and load the file there. Try that once before you need it. A paid plan makes daily backups by itself.

## Later changes

Apply migrations before deploying code that needs them. Write them so that the version already running keeps working: add first, and remove in a later release.
