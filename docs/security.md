# Security

## What is protected, and how

| Risk | Protection | Checked by |
| --- | --- | --- |
| Reading or changing another household by editing an ID | Row Level Security on every table, and role checks inside every function | `supabase/tests`, `tests/integration` |
| Giving yourself a higher role | Membership can only change through functions that compare both roles | `household_operations_test.sql` |
| Changing amounts or rewriting history | No direct writes. Functions lock the batch, check the role and record who did it. | `inventory_operations_test.sql`, `inventory.test.ts` |
| A leaked or guessed invitation | 256-bit token, stored only as a hash, tied to a confirmed email address, valid for 7 days and one use | Same, and browser tests |
| Injected scripts | Content Security Policy with a new nonce for each page | `quality.spec.ts` |
| Being sent to a look-alike site after signing in | Only paths inside the app are followed | `paths.test.ts`, `account.spec.ts` |
| Finding out who has an account | Sign-in, sign-up and password reset give the same answer either way | `accounts.test.ts`, `account.spec.ts` |
| A file that isn't what it says it is | Decided by its contents. Photos are drawn again as a new JPEG, which drops the location and anything hidden. Up to 4 MB and 60 million pixels. | `read-receipt.test.ts` |
| Someone else opening a receipt | Private bucket. The picture is served by the app, which checks the person each time and forbids caching. PDFs only download, and never open inside the app. | `receipts_test.sql`, `receipts.test.ts`, `receipts.spec.ts` |
| Adding the same groceries twice | One line of a purchase makes one batch. Repeated requests return the first answer. | `receipts_test.sql`, `receipts.test.ts` |
| Money shown to people it isn't meant for | An owner picks the lowest role. Policies on purchases, receipts, files, prices, budgets and the history check it. | `money_test.sql`, `shopping-and-money.test.ts`, `expenses.spec.ts` |
| A split bill shown to the wrong people | Only those who can see money, and the people who share that bill. It can only name people in the household. Its photo is never stored. | `bill_splits_test.sql`, `bill-splits.spec.ts` |
| The AI suggesting something a household can't eat | Recipes are checked in ordinary code, including that none has meat, fish or eggs, before it sees them and again before its answer is shown. A recipe it writes that breaks a rule isn't shown, and its steps are read as well as its ingredients. | `recipe-match.test.ts`, `recipe-answer.test.ts`, `kitchen.spec.ts` |
| The AI changing something, or being tricked by text in a name | It has no tools and no access to the database. Its answer is checked against a schema and shown as plain text. Keeping a recipe takes a person. | `claude-assistant.test.ts`, `recipes_test.sql` |
| Someone listening to another household's live updates | Private topics with a policy on `realtime.messages`. Messages say only which part changed. Money has a topic of its own. Nobody can send. | `meals_test.sql`, `live-updates.test.ts` |
| Another site asking for someone's token at `/live-token` | It answers only requests from the app's own pages, and forbids caching. It gives the person's own short-lived token, which their cookie holds already. | `planner.spec.ts` |
| Someone with your open laptop deleting your account | It asks for the password, which the database checks and counts | `account_test.sql`, `your-data.spec.ts` |
| Household data left in a browser | The offline page and its picture are the only things kept | `your-data.spec.ts` |
| An invitation used to send strangers a link | Names never reach the subject, and addresses in them are taken out | `invitation-email.test.ts` |
| Personal details in logs | Only the error's name, code and status are logged | `errors.test.ts` |
| Secrets in the browser | The keys for AI, email and address forwarding are only read on the server. Services can't be imported by browser code. | The build |
| Links in emails pointing somewhere else | They use `SITE_URL`, never the address in the request | `env.test.ts` |

Signing in, signing up and emails are limited by Supabase Auth. Creating households, using invitations, changing the inventory, looking up barcodes and store prices, adding price alerts, adding or reading receipts, and asking the Kitchen Assistant are limited in the database, per person.

Open Food Facts gets a barcode and the name in `OPEN_FOOD_FACTS_USER_AGENT`. It never learns who is asking, because the request comes from the app's server. Receipts aren't sent to anyone.

Store prices are off until an administrator chooses a city. From then on HuntPrice gets the name of each thing on a shopping list or in a price alert, in lower case and one at a time, and the city. It gets nothing else, and the request comes from the app's server. Names are written by people, so a name that says something personal would be sent too. The settings say what is sent.

With an email key, Resend gets the address of each person who is invited, the name of whoever invites them and the name of the household. With a CAPTCHA key, people's browsers load a check from Cloudflare when they sign in.

With an AI key, each question to the Kitchen Assistant sends the conversation, the groceries with their amounts and days left, and the food rules, including allergies. It sends no names of people, no prices and no account details. The page says so. Without a key nothing is sent.

## Rules when adding things

- Turn on Row Level Security and write a test that someone from another household is refused.
- Use `security definer` only in the `private` schema. Check `auth.uid()` in the function, and set `search_path = ''`.
- Never use `user_metadata` to decide what someone can do. People can edit their own.
- Check input again in the server action, even if the form already has.
- Don't loosen a policy to make a feature work. If a policy is in the way, the feature needs a function.

## Known limits

- **Sign-in limits are shared until address forwarding is set up.** Supabase sees requests coming from the app's server, not from each person. The [deployment steps](deployment.md#protecting-sign-in) cover this and CAPTCHA.
- **Turning on address forwarding adds a secret key** that could read everything. `fetchForwarding` puts it on five sign-in requests and on nothing else, and a test checks that.
- **The app takes a visitor's address from `x-forwarded-for`.** Vercel sets that header itself. Anywhere else, the proxy in front has to replace it, or people could choose their own.
- **Deleting an account** ends access at once, but other devices can look signed in for up to an hour. They can't load anything.
- **Removing someone** stops their access to the household at once. Signing out other devices takes up to an hour to finish, because access tokens last that long.
- **Live updates after being removed.** An open page can go on hearing that something changed until its token is renewed, up to an hour later. It hears no details, and loading them is refused at once.
- **Styles** may be inline, because the menus and dialogs need it. Scripts may not.
- **Two-step sign-in** isn't built.
- **PDFs and photos are opened inside the app's own server process.** The libraries are kept up to date and have limits on size, pages and time, but a flaw in one would run with the app's access. That would mean the data of whoever is using it at that moment, and the AI key if there is one. Moving this to a separate worker is worth considering if strangers start using the app.
- **A receipt can show part of a card number.** The photo is kept as it was taken, and members of the household can see it. It can be deleted, and the purchase stays.

- **Allergens are worked out from names.** The list knows common ingredients and is careful with the rest, but it can't read a label. The app says what to check and never says that food is safe.

## Review

Done at the end of phase 7, against the OWASP Top 10.

| Area | What was checked | Result |
| --- | --- | --- |
| Access control | Every server action and route checks the session. Every table has Row Level Security. Nobody who is signed out can run a function or read a table. | Nothing found |
| Cryptography | Passwords and tokens are left to Supabase. Invitations are stored as hashes. HTTPS is forced. | Nothing found |
| Injection | No SQL built from text, no raw HTML and no `eval`. Names in emails are escaped, and links in them are taken out. | Nothing found |
| Design | Limits on everything that sends, guesses or costs money. Deleting an account needs the password, with ten tries in 15 minutes. | Sign-in limits are shared until address forwarding is on |
| Configuration | Security headers, a policy for scripts, and Supabase's own advisors | Nothing found |
| Outdated parts | `npm audit`, on every change | No known problems |
| Sign-in | Same answer whether or not an account exists, other devices signed out after a new password | No two-step sign-in |
| Integrity | Exact versions in the lockfile. The automatic checks have read-only access and no secrets. | Nothing found |
| Logging | Errors carry a code and a route, never an address, a name or an ID | Nobody is told of errors yet |
| Requests to other servers | Addresses come from settings, never from people | Nothing found |

This was done by the people who built it. Before strangers use the app, ask someone else too.
