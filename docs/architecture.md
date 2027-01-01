# Architecture

How the app is put together, and why. The database has [its own document](database.md).

## Overview

```mermaid
flowchart LR
  Browser -->|pages, server actions| Next[Next.js on Vercel]
  Next -->|as the signed-in user| Supabase[Supabase: Auth, Postgres, Storage]
  Next -->|barcode, nothing else| OFF[Open Food Facts]
  Next -->|item name and city| HP[HuntPrice]
  Next -->|questions, if there is a key| LLM[AI provider]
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

**Server rendering with server actions, no browser Supabase client.** Tokens stay in cookies that the app's own code handles, there is no second way into the data to secure, and pages arrive with their content. The one exception is a connection that listens for changes. It carries no data, only the name of what changed, and the page then loads again through the server. For that the browser asks `/live-token` for its own short-lived access token. Pages where someone is filling something in aren't refreshed (`src/lib/live/pages.ts`). Without the connection everything still works, and a page catches up when someone comes back to it.

**Nothing is changed offline.** The service worker (`public/sw.js`) keeps one page that says there is no connection, and no data. Changes need the server, because two people could otherwise use the same carton, and the later one to reconnect would overwrite the other. Anyone who adds offline changes has to decide first what happens then. Requests carry a `request_id`, so trying again after a lost answer counts once.

**Rules live in Postgres.** Permissions in the interface only decide which buttons to show. If the interface has a bug, or someone calls the API directly, the database still refuses.

**Changes that belong together are database functions.** Creating a household also creates its settings and first owner. Using half a carton of milk also records a movement. Doing these as separate requests could leave one done and the other not.

**Households are the unit of ownership.** Every shared table has a `household_id`, and people reach it through membership. The open household is remembered in a cookie, but that cookie is only a preference: it is checked against real membership on each request.

**Country-specific facts sit in one file.** `src/constants/regions.ts` holds currency, time zones, units and the first day of the week. Each household stores its own copy, so nothing else assumes Canada.

**Outside services sit behind small interfaces.** Product lookup (`ProductLookup`) and reading receipts (`TextReader`) each have an interface in `src/services`, with one file per provider. To change provider, write another file and return it from the function next to the interface. The AI (`RecipeAssistant`) works the same way. It can suggest, and has no way to write to the database.

**Receipts are read on our own server.** The built-in reader is Tesseract, which is free, needs no account and sends nobody's shopping to another company. It does well on flat, sharp photos and worse on crumpled or faded ones. Because it only has to return lines of text, a paid service can replace it without touching the rest. PDFs from online orders usually contain their text, so that is copied exactly and no reader is needed.

**Reading a receipt is ordinary code, not AI.** `parse-receipt.ts` turns lines into items with rules that can be tested, and marks what it isn't sure of. The words it looks for are in `src/constants/receipt-words.ts`, so another country or language is a change to a list.

**The receipt picture comes through the app, not a storage link.** A signed link works for anyone who gets hold of it until it expires. This way every request checks who is asking.

**Spending is a view, not a table.** Every figure is added up from the purchases, so there is nothing to keep in step and nothing to count twice.

**A shopping list is written in one field.** `shopping-text.ts` reads "milk, 2 kg apples" with ordinary rules. The words for units are a list, so another language can add its own.

**What you can cook is worked out in ordinary code.** `src/lib/recipes` compares each recipe with what is in the kitchen: `identify.ts` decides what a name stands for, `amounts.ts` converts within mass or volume only, `rules.ts` holds allergies and diets against the ingredients, and `match.ts` puts it together. Weight and volume are never swapped. When an amount can't be compared, it asks ("Is that enough?") and doesn't guess. `src/constants/ingredients.ts` is the one list of ingredients, with what each contains and what can replace it.

**Every recipe is vegetarian, and Pure Jain is one tap away.** `checkRules` refuses meat, fish and eggs for every household, whatever is saved. On top of that a household chooses Vegetarian or Pure Jain (`KITCHENS`), and the Kitchen Assistant, the planner's suggestions and the ideas on the dashboard wait for that choice. Pure Jain leaves out roots, mushrooms, yeast, eggplant and honey. Turmeric and dry ginger stay. What varies between families, such as cauliflower, goes under "Never use". Cheese, bread and chili powder are allowed with a note to read the label, because some kinds have animal rennet, yeast or garlic in them.

**The AI comes last, and is optional.** It gets the groceries, the food rules and recipes that already fit them. What comes back has to fit a schema, recipe IDs it made up are dropped, and a recipe it writes goes through the same rules. Without a key, or when the provider is down, `answer.ts` answers simple questions from the app's own recipes. The conversation isn't stored.

**The app's own recipes are original, and their pictures are drawn** from the colours of their ingredients. Nothing is copied from another site, and no photo shows a different dish.

**Food rules belong to the household, not to each person.** People eat the same dinner, and children and guests have no account. One set is also safer: nobody's allergy is missed because someone else is signed in.

**Charts use Recharts**, only on the expenses page, so other pages don't load it. The same numbers are in a table under the chart.

**No Cache Components.** The security policy needs a new random value in every page, and prerendered shells can't have one. Pages are different for each person, so there is little to gain from it.

**TypeScript 6 rather than 7.** `typescript-eslint` and Next.js's lint rules don't support 7 yet.

## When something fails

| Situation | What people see |
| --- | --- |
| Supabase is down or slow (8-second limit) | An error page with a retry button. Nobody is signed out. |
| A change is refused | A message in the form or dialog, with their input kept |
| The browser is offline | A notice, "We can't reach the server" with their input kept, and a page that says so when opening another |
| The product catalogue is down or slow (5-second limit) | It says so, and the form opens to type the details |
| A receipt can't be read | The reason, a button to try again, and a link to type it in. The receipt is kept. |
| Reading stops halfway | After two minutes the receipt can be read again |
| The camera is refused, missing or busy | Which of those it is, and a box to type the number |
| The AI is down, slow (45-second limit) or refuses | The app answers from its own recipes, and says so |
| Environment variables are missing | A setup page that names them |

## Adding a module

1. Add a migration with tables, policies and functions, and tests in `supabase/tests`.
2. Run `npm run db:reset`, `npm run test:db` and `npm run db:types`.
3. Add Zod schemas in `src/lib/validation` and a service in `src/services`.
4. Build the page, then remove `planned` from the module in `src/constants/navigation.ts`.
5. Add activity descriptions in `src/services/activity/describe-activity.ts`.
6. Test it, and tick it off in the [roadmap](roadmap.md).

## Store prices

A shopping list shows where each thing costs the least. The prices come from HuntPrice, which collects them from the websites of Canadian stores once a week. `StorePriceSource` is the interface, so another service can take its place.

- **The list never waits for it.** The browser asks `/shopping/[listId]/prices` once the list is on the screen. If the service is slow or down, the list works the same and says that prices are missing.
- **Each thing is asked for on its own**, five at a time, and the answer is kept for half a day for everyone. It holds no household's data.
- **What the service finds is checked.** It offers fried plantain for "plantains" and ciabatta for "atta". `isSameThing` drops whatever might be something else, so some things show no price rather than a wrong one.
- **The best price is by weight or volume.** A small bag always has the smallest price. `readPack` works out the size from the label, and says when it is an estimate.
- **No totals.** One store's price is for 250 g and another's for 4.5 kg, so adding them up would compare different shopping. The list counts for how many things each store is cheapest.

Limits: 14 cities, prices for a chain rather than for one branch, and no promise that the service stays. It publishes no terms of use, so ask its owner before many people use this.
