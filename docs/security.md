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
| Personal details in logs | Only the error's name, code and status are logged | `errors.test.ts` |
| Secrets in the browser | The app has no secret keys today. Services can't be imported by browser code. | The build |
| Links in emails pointing somewhere else | They use `SITE_URL`, never the address in the request | `env.test.ts` |

Signing in, signing up and emails are limited by Supabase Auth. Creating households, using invitations and changing the inventory are limited in the database, per person.

## Rules when adding things

- Turn on Row Level Security and write a test that someone from another household is refused.
- Use `security definer` only in the `private` schema. Check `auth.uid()` in the function, and set `search_path = ''`.
- Never use `user_metadata` to decide what someone can do. People can edit their own.
- Check input again in the server action, even if the form already has.
- Don't loosen a policy to make a feature work. If a policy is in the way, the feature needs a function.

## Known limits

- **Sign-in limits are shared.** Supabase sees requests coming from the app's server, not from each person. Before a public launch, turn on forwarding of the person's address (this needs a secret key) and add a CAPTCHA to sign-up.
- **Removing someone** stops their access to the household at once. Signing out other devices takes up to an hour to finish, because access tokens last that long.
- **Styles** may be inline, because the menus and dialogs need it. Scripts may not.
- **Two-step sign-in** isn't built.

## Coming with later phases

- **Receipts (3)**: private storage, links that expire, limits on size and type, and checking what a file really is rather than trusting its name.
- **Money (4)**: a household decides which roles can see it. Until then, everyone in a household sees the prices on its groceries.
- **AI (5)**: it sees only the open household, its answers are checked against a schema, it can't write to the database, and text from receipts and recipes is treated as data, not instructions. Requests are limited per person.
- **Before launch (7)**: a full review against the OWASP list.
