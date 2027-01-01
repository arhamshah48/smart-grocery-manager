# Smart Grocery Manager

A web app for the people who share a kitchen: what's at home, what's running out, what to buy, what it costs and what to cook.

**What works today**, on phones and computers:

- Accounts, shared households, invitations, roles and activity history
- Inventory: what you have, where it is, when to use it, what is running low and what happened to it
- Shopping lists the household shares, which fill the inventory when the shopping is put away
- Expenses: purchases, spending by category and store, and a monthly budget. An owner decides who sees money.
- Split bills: a photo fills in the total, and it is shared equally between the people you choose in your household
- Adding groceries by scanning a barcode, photographing a receipt or typing. Nothing from a receipt is added until someone has checked it.
- Meal planner: a week of meals, suggestions that use up what you have, one shopping list for all of it, and ingredients taken out once you confirm what you cooked
- Notifications for dates, low stock, the budget and today's meals, and pages that update when someone else changes something
- A copy of your data, and deleting your account, whenever you like
- Kitchen Assistant: vegetarian and Pure Jain recipes, never with meat, fish or eggs, compared with what you have. Allergies and diets are always respected, missing ingredients go to a shopping list, and it answers questions. AI is optional and needs a key.

What is left is in the [roadmap](docs/roadmap.md).

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.14 or newer and [Docker](https://www.docker.com/products/docker-desktop/), which runs Supabase locally. No accounts or keys are needed.

```bash
npm install
```

With Node.js 22, npm warns that `@zxing/library` wants 24. That is about building the library; here it only runs in the browser.

```bash
npm run db:start
```

```bash
npm run env:local
```

```bash
npm run dev
```

Open http://localhost:3000 and sign in as one of the demo people. They have a few groceries, a shopping list and some purchases. The password is `demo-password`.

| Email | Role in "Maple Street" |
| --- | --- |
| `avery@example.com` | Owner |
| `priya@example.com` | Member |
| `sam@example.com` | Viewer |

To try the camera from a phone, the page has to be on `https` or `localhost`, because browsers only allow it there. On any other address, type the number under the barcode.

Emails sent by the app arrive at http://127.0.0.1:54324. For the first ten seconds or so after `db:start` they use Supabase's default design instead of ours, so wait a moment before running the tests.

## Environment variables

| Name | Needed | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase dashboard, Project Settings, API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Same page. Safe in the browser. |
| `SITE_URL` | Yes, except on Vercel | The app's address, used in emails and invitations |
| `OPEN_FOOD_FACTS_USER_AGENT` | Before going public | A name and contact address for your app, which the product catalogue asks its users to send |
| `OPEN_FOOD_FACTS_URL` | No | Another address for the catalogue, used by the tests |
| `HUNTPRICE_URL` | No | Another address for the store price service, used by the tests |
| `ANTHROPIC_API_KEY` | No | Turns on AI in the Kitchen Assistant. Without it, the app answers simple questions from its own recipes. |
| `ASSISTANT_MODEL`, `ASSISTANT_URL` | No | Another model, and another address, which the tests use |

Without the first two the app shows a setup page. Reading receipts needs no key: it happens on the app's own server.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app and reloads as you edit |
| `npm run build`, `npm start` | Builds and runs it as in production |
| `npm run lint`, `npm run typecheck`, `npm run format` | Checks and formats the code |
| `npm test` | Unit and component tests |
| `npm run test:db` | Database rules and functions |
| `npm run test:integration` | Access rules over HTTP, as an attacker would try them |
| `npm run test:e2e` | Browser tests on desktop and phone, with accessibility checks |
| `npm run db:reset` | Rebuilds the local database and demo data. Deletes what you added. |
| `npm run db:types` | Updates the TypeScript types after a migration |

The last three kinds of test need `npm run db:start`. The first time, the browser tests also need `npx playwright install chromium`. They create accounts, so they refuse to run against a hosted project.

The browser tests use a small stand-in for the product catalogue, so they never call the real one. If you keep your own server running for them, start both like this:

```bash
node tests/support/product-catalogue.mjs
```

```bash
OPEN_FOOD_FACTS_URL=http://localhost:4010 HUNTPRICE_URL=http://localhost:4012 npm start
```

## Documents

- [Architecture](docs/architecture.md): how it is put together, and why
- [Database](docs/database.md): tables, rules and the design for later phases
- [Design system](docs/design-system.md): colour, type, layout and wording
- [Security](docs/security.md): what is protected, how it is tested, known limits
- [Deployment](docs/deployment.md): Supabase and Vercel
- [Roadmap](docs/roadmap.md): what is done and what is next

The Mona Sans typeface is included under the [SIL Open Font License](src/app/fonts/LICENSE). Product details come from [Open Food Facts](https://world.openfoodfacts.org), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Store prices come from [HuntPrice](https://huntprice.ca).
