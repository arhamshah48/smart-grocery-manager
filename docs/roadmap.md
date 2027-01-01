# Roadmap

A phase is finished when its tests, type check, lint and build all pass and the documents are up to date. A page that only renders doesn't count.

## Phase 0: planning

- [x] Architecture, database, design and security documents
- [x] README, CLAUDE.md, environment template

## Phase 1: foundation

- [x] Next.js, strict TypeScript, Tailwind, lint and formatting
- [x] Design system in light and dark
- [x] Sidebar on desktop, bottom bar on phones
- [x] Sign-up with email confirmation, sign-in, sign-out, password reset
- [x] Create, switch, edit, leave and delete households
- [x] Invite people, change roles, remove people
- [x] Dashboard with people and activity
- [x] Migrations, Row Level Security and their tests
- [x] Can be installed on a phone or computer
- [x] Connect a hosted Supabase project and deploy ([steps](deployment.md))

## Phase 2: inventory

- [x] Categories and storage locations, including custom ones
- [x] Products, kept separate from batches
- [x] Add, edit, use, throw out, move and correct batches, each with its history
- [x] Undo, and safe when two people change the same thing at once
- [x] Search, filter, sort, low stock
- [x] Freshness from the household's own date, with days it can choose
- [x] Dashboard: totals, use soon, running low

## Phase 3: adding groceries quickly

- [x] Usual groceries in one tap
- [x] Barcode scanning, with typing as the fallback
- [x] Open Food Facts lookup, with a step to confirm
- [x] Receipt upload to private storage, as a photo or PDF
- [x] Reading receipts behind an interface, and a screen to check the result
- [x] No duplicates: the same file, the same purchase from another photo, and groceries already added by hand
- [ ] Try it with real receipts and a real phone, and compare the built-in reader with a paid one

Typing several things at once was planned here. Shopping lists in phase 4 do that better, because the list already says what was bought.

## Phase 4: shopping and money

- [x] Several shared lists, sorted by category, with several things typed at once
- [x] Add from low stock, from what ran out and from earlier shopping
- [x] Put shopping into the inventory after checking it, without repeating what a receipt already added
- [x] Purchases from receipts, from lists and by hand
- [x] Spending by month, category and store, a monthly budget and a chart
- [x] Choose who can see money, including receipts, prices on groceries and money in the history

- [x] Split a bill equally between people in the household, from a photo or by typing the total
- [x] Where each thing on a list costs the least, from HuntPrice, once a household chooses its city
- [x] Alerts when something a household watches gets cheaper
- [ ] Price alerts by email, and a look at prices while nobody opens the app. Both need a scheduled job
- [ ] Prices from Flipp, which needs its permission and a token
- [ ] Ask HuntPrice for permission before many people use the app

Adding from recipes and meal plans comes with those, in phases 5 and 6.

## Phase 5: Kitchen Assistant

- [x] Curated recipes, and dietary and allergy settings
- [x] Vegetarian for everyone, with a choice of Vegetarian or Pure Jain before any recipe is shown
- [x] Matching in ordinary code: Make it now, Almost there, Use before expiry, Explore something new
- [x] AI for explanations and changes, with checked output
- [x] Chat that knows the household's groceries and can't change them
- [x] Missing ingredients to a shopping list

Not tested yet with a real AI provider, because that needs a key. Cooking, favourites and planning a week came with phase 6.

## Phase 6: planning together

- [x] Weekly meal planner for breakfast, lunch, dinner and snacks
- [x] Suggestions for a week, in ordinary code, that someone checks before they are added
- [x] Favourite recipes
- [x] Shopping from the plan, where no two meals count on the same food
- [x] Ingredients taken out when a meal is cooked, after someone confirms the amounts
- [x] Notifications in the app: dates, low stock, budget and today's meals
- [x] Live updates for inventory, lists, meals, recipes and money

Notifications by email or on a locked phone aren't part of this. They need an email service and a scheduled job.

## Phase 7: ready for the public

- [x] Automatic checks on every change (`.github/workflows/checks.yml`)
- [x] Offline page that keeps nothing private, and no changes made offline
- [x] Security review against the OWASP list ([results](security.md#review))
- [x] Speed: main content within 1.3 seconds on a simulated slow phone
- [x] Accessibility rules checked on every page, in light and dark
- [x] Health check, and error logs without personal details
- [x] Deleting an account, and a copy of its data
- [x] Invitations by email, CAPTCHA and address forwarding. Each is off until its key is set.

Still to do by a person, because it needs an account, a device or a key:

- [ ] Set up an email service, CAPTCHA and address forwarding, and try each one ([steps](deployment.md))
- [ ] Point an uptime monitor at `/health`, and make the first backup
- [ ] Go through the app with a screen reader
- [ ] Ask the Kitchen Assistant something with a real AI key
