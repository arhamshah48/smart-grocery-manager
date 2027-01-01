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
| The AI suggesting something a household can't eat | Recipes are checked in ordinary code before it sees them and again before its answer is shown. A recipe it writes that breaks a rule isn't shown. | `recipe-match.test.ts`, `recipe-answer.test.ts`, `kitchen.spec.ts` |
| The AI changing something, or being tricked by text in a name | It has no tools and no access to the database. Its answer is checked against a schema and shown as plain text. Keeping a recipe takes a person. | `claude-assistant.test.ts`, `recipes_test.sql` |
| Someone listening to another household's live updates | Private topics with a policy on `realtime.messages`. Messages say only which part changed. Money has a topic of its own. Nobody can send. | `meals_test.sql`, `live-updates.test.ts` |
| Another site asking for someone's token at `/live-token` | It answers only requests from the app's own pages, and forbids caching. It gives the person's own short-lived token, which their cookie holds already. | `planner.spec.ts` |
| Personal details in logs | Only the error's name, code and status are logged | `errors.test.ts` |
| Secrets in the browser | The only one is the AI key, which is read on the server. Services can't be imported by browser code. | The build |
| Links in emails pointing somewhere else | They use `SITE_URL`, never the address in the request | `env.test.ts` |

Signing in, signing up and emails are limited by Supabase Auth. Creating households, using invitations, changing the inventory, looking up barcodes and adding or reading receipts, and asking the Kitchen Assistant are limited in the database, per person.

Open Food Facts gets a barcode and the name in `OPEN_FOOD_FACTS_USER_AGENT`. It never learns who is asking, because the request comes from the app's server. Receipts aren't sent to anyone.

With an AI key, each question to the Kitchen Assistant sends the conversation, the groceries with their amounts and days left, and the food rules, including allergies. It sends no names of people, no prices and no account details. The page says so. Without a key nothing is sent.

## Rules when adding things

- Turn on Row Level Security and write a test that someone from another household is refused.
- Use `security definer` only in the `private` schema. Check `auth.uid()` in the function, and set `search_path = ''`.
- Never use `user_metadata` to decide what someone can do. People can edit their own.
- Check input again in the server action, even if the form already has.
- Don't loosen a policy to make a feature work. If a policy is in the way, the feature needs a function.

## Known limits

- **Sign-in limits are shared.** Supabase sees requests coming from the app's server, not from each person. Before a public launch, turn on forwarding of the person's address (this needs a secret key) and add a CAPTCHA to sign-up.
- **Removing someone** stops their access to the household at once. Signing out other devices takes up to an hour to finish, because access tokens last that long.
- **Live updates after being removed.** An open page can go on hearing that something changed until its token is renewed, up to an hour later. It hears no details, and loading them is refused at once.
- **Styles** may be inline, because the menus and dialogs need it. Scripts may not.
- **Two-step sign-in** isn't built.
- **PDFs and photos are opened inside the app's own server process.** The libraries are kept up to date and have limits on size, pages and time, but a flaw in one would run with the app's access. That would mean the data of whoever is using it at that moment, and the AI key if there is one. Moving this to a separate worker is worth considering in phase 7.
- **A receipt can show part of a card number.** The photo is kept as it was taken, and members of the household can see it. It can be deleted, and the purchase stays.

- **Allergens are worked out from names.** The list knows common ingredients and is careful with the rest, but it can't read a label. The app says what to check and never says that food is safe.

## Coming with later phases

- **Before launch (7)**: a full review against the OWASP list.
