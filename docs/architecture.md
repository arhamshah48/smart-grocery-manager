# Architecture

How the app is put together, and why. The database has [its own document](database.md).

## Overview

```mermaid
flowchart LR
  Browser -->|pages, server actions| Next[Next.js on Vercel]
  Next -->|as the signed-in user| Supabase[Supabase: Auth, Postgres, Storage]
  Next -.->|phase 3| OFF[Open Food Facts]
  Next -.->|phase 3| OCR[OCR provider]
  Next -.->|phase 5| LLM[AI provider]
```

The browser only ever talks to this app. The app talks to Supabase with the signed-in person's own token, so Postgres decides what they can see and change. There is no all-powerful key in the app to leak or misuse.

## Layers

| Layer | Folder | Job | May use |
| --- | --- | --- | --- |
| Pages and actions | `src/app` | Load data, check input, choose where to go next | services, components, lib |
| Components | `src/components`, `src/hooks` | Show things and collect input | lib, server actions |
| Services | `src/services` | Everything that reads or changes data, or calls another company's API | lib, Supabase |
| Shared rules | `src/lib`, `src/constants` | Validation, permissions, errors, dates, regions | nothing above |
| Database | `supabase/migrations` | Final say on access and on changes that must happen together | |

ESLint stops components from importing Supabase or environment variables. Services import `server-only`, so the build fails if one reaches the browser.

### What happens when someone saves something

1. The form checks the values with a Zod schema and calls a server action.
2. The action checks the session and the same schema again, because anyone can call it directly.
3. The service calls Supabase as that person.
4. Row Level Security, or a database function, checks their role.
5. The result is an `ActionResult`: either data, or a code with a message written for people. Only unexpected errors are logged, without personal details.

## Decisions

**Server rendering with server actions, no browser Supabase client.** Tokens stay in cookies that the app's own code handles, there is no second way into the data to secure, and pages arrive with their content. Realtime in phase 6 will need a browser connection. It will be read-only and limited to the tables that need it.

**Rules live in Postgres.** Permissions in the interface only decide which buttons to show. If the interface has a bug, or someone calls the API directly, the database still refuses.

**Changes that belong together are database functions.** Creating a household also creates its settings and first owner. Using half a carton of milk also records a movement. Doing these as separate requests could leave one done and the other not.

**Households are the unit of ownership.** Every shared table has a `household_id`, and people reach it through membership. The open household is remembered in a cookie, but that cookie is only a preference: it is checked against real membership on each request.

**Country-specific facts sit in one file.** `src/constants/regions.ts` holds currency, time zones, units and the first day of the week. Each household stores its own copy, so nothing else assumes Canada.

**Outside services sit behind small interfaces.** Product lookup, OCR and AI each get an interface in `src/services`, with one file per provider. Changing provider means adding a file and changing an environment variable. The AI can suggest, but has no way to write to the database.

**No Cache Components.** The security policy needs a new random value in every page, and prerendered shells can't have one. Pages are different for each person, so there is little to gain from it.

**TypeScript 6 rather than 7.** `typescript-eslint` and Next.js's lint rules don't support 7 yet.

## When something fails

| Situation | What people see |
| --- | --- |
| Supabase is down or slow (8-second limit) | An error page with a retry button. Nobody is signed out. |
| A change is refused | A message in the form or dialog, with their input kept |
| The browser is offline | "We can't reach the server", with their input kept |
| Environment variables are missing | A setup page that names them |

## Adding a module

1. Add a migration with tables, policies and functions, and tests in `supabase/tests`.
2. Run `npm run db:reset`, `npm run test:db` and `npm run db:types`.
3. Add Zod schemas in `src/lib/validation` and a service in `src/services`.
4. Build the page, then remove `planned` from the module in `src/constants/navigation.ts`.
5. Add activity descriptions in `src/services/activity/describe-activity.ts`.
6. Test it, and tick it off in the [roadmap](roadmap.md).
