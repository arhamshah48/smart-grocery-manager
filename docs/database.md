# Database

Postgres 17 on Supabase. The files in `supabase/migrations` are the source of truth. Tables marked with a phase below are the agreed design and don't exist yet.

## Rules for every table

- **Keys** are UUIDs. Times are `timestamptz`. Dates with no time, such as an expiry date, are `date`.
- **Ownership**: each shared table has a `household_id` that references `households` and is deleted with it.
- **References stay inside the household.** Parent tables have `unique (household_id, id)` and children reference both columns, so a batch can't point at another household's product even if a function has a bug.
- **Row Level Security** is on for every table. `supabase/tests/conventions_test.sql` fails if one is missed.
- **Grants** are explicit. New tables and functions can't be reached until a migration allows it.
- **Quantities** are `numeric(12,3)` and **money** is `numeric(12,2)`, never floating point. Money always has a currency next to it.
- **Units** come from one list, grouped as mass, volume or count. Conversion only happens within a group: a cup of flour isn't turned into grams by guessing.
- **`updated_at`** is set by a trigger.

## Who can do what

| | Viewer | Member | Administrator | Owner |
| --- | --- | --- | --- | --- |
| See the household | Yes | Yes | Yes | Yes |
| Change groceries, lists and plans | | Yes | Yes | Yes |
| Change settings, invite, manage members and viewers | | | Yes | Yes |
| Manage administrators and owners, delete the household | | | | Yes |

Policies ask one function, `private.my_household_ids(min_role)`, for the households the caller belongs to. A household always has at least one owner.

## Built in phase 1: people and households

| Table | Holds | Notes |
| --- | --- | --- |
| `profiles` | Display name | Created with the account. Visible to people in the same household. No email address. |
| `households` | Name, country, currency, locale, time zone | |
| `household_preferences` | Units, first day of the week, `urgent_days` (2) and `soon_days` (7) | One row per household |
| `household_members` | Person, role | One row per person per household |
| `household_invitations` | Email, role, hash of the token, expiry | The token itself is never stored. The hash can't be read through the API. |
| `activity_logs` | Who did what | Can only be added to, and only by the database |
| `private.rate_limits` | Recent attempts | Not reachable through the API |

Functions: `create_household`, `update_household_settings`, `create_household_invitation`, `revoke_household_invitation`, `preview_household_invitation`, `accept_household_invitation`, `change_household_member_role`, `remove_household_member`.

`household_invitations` isn't in the original list of 24 tables. Inviting people needs somewhere to keep what is pending.

## Built in phase 2: inventory

| Table | Holds | Notes |
| --- | --- | --- |
| `product_categories` | Name, order | A new household gets its own 13, and can rename, remove and add to them |
| `storage_locations` | Name, order, `archived_at` | A new household gets its own 5. Removing one keeps its name in the history. |
| `products` | Name, category, `default_unit`, `low_stock_quantity`, `archived_at` | The kind of thing, not the carton in the fridge |
| `inventory_batches` | One row for each purchase of a product | See below |
| `inventory_movements` | Every change to a batch, and who made it | Can only be added to, and only by the database |

Two views add things up: `inventory_items` (what is in stock, with its freshness) and `product_stock` (each product's total in its own unit). Both run with the caller's own access.

**A batch** has a `quantity`, a `unit`, a `location_id`, and optionally `purchased_on`, `brand`, `price` with `currency_code`, and `notes`. Its date is two columns: `date_type` (expiry, best_before, none) and `use_by_date`, because the two kinds mean different things.

**Freshness** is worked out each time from today's date in the household's time zone and isn't stored: `expired`, `past_best_before`, `today`, `urgent`, `soon`, `fresh` or `undated`. Something past its best-before date is never called expired.

**Units** are g, kg, oz, lb, mL, L, US fl oz and items. A batch's unit must be in the same group as its product's. Cups and spoons come with recipes.

### Changing an amount

Amounts can't be written directly, not even by the owner. These functions are the only way: `add_inventory_batch`, `consume_inventory_batch`, `discard_inventory_batch`, `adjust_inventory_batch`, `transfer_inventory_batch`, `remove_inventory_batch` and `undo_inventory_movement`. Each one:

1. checks the caller's role,
2. locks the batch, so two people can't both use the last of something,
3. converts the unit and refuses to go below zero,
4. changes the amount and records the movement in the same transaction.

Every call carries a `request_id`. Repeating it returns the first answer instead of making the change again, so a tap repeated on a bad connection counts once. A batch's movements always add up to its amount, and a test checks that for every batch in the database.

- **Moving part of a batch** splits it. The new batch keeps the date, and the price stays with the first.
- **Undo** adds the opposite movement. It works on a batch's latest change only, and not on a split.
- **Remove** is for something added by mistake. Throwing food away is a discard, with a reason, so waste can be counted later.
- **Products** are archived, never deleted. Adding the same name again brings the old one back with its history.
- **Low stock** means less than `low_stock_quantity`, not equal to it.

Others: `update_inventory_batch`, `update_product`, `remove_product`, `remove_product_category`, `remove_storage_location`. One person can make 1,000 inventory changes an hour.

### Why categories and places are copied

They belong to each household instead of being shared built-in rows. That lets a household rename or remove any of them, and leaves one kind of row to write rules for. `key` marks the original ones. "Other" can be renamed but not removed, because products need somewhere to go when their category is removed.

Products belong to a household for a different reason: in a catalogue shared by everyone, one household's mistake would reach the others.

## Built in phase 3: barcodes, receipts and purchases

| Table | Holds | Notes |
| --- | --- | --- |
| `product_barcodes` | Barcode, product, brand, size of one package, source | One row per barcode per household. "Milk" is one product with many cartons, so brand and size belong to the barcode. |
| `receipts` | File, status, store, date, taxes, discount, total | The file's place in storage is worked out from the row, so nobody can choose it |
| `receipt_items` | Text as printed, what it was read as, `decision` | Pending until someone decides |
| `purchases` | Store, date, taxes, discount, total, currency | What a person confirmed |
| `purchase_items` | Description, amount, price, and the product if it was kept | |

`inventory_batches.purchase_item_id` says which line of a purchase a batch came from. It is unique, so one line can't fill two shelves.

**Barcodes** are stored as EAN-8 or EAN-13. A 12-digit UPC gets a zero in front, which is the same number, so both forms match. The database checks the last digit. `find_barcode` looks in the household's own list first; an outside catalogue is asked only when that finds nothing. Adding the groceries saves the barcode with whatever the person corrected.

**A receipt** goes from `uploaded` to `processing`, then to `review_required` or `failed`, then to `completed`. `start_receipt_reading` gives one reader at a time a `reading_id`, and only that reader can save an answer. After two minutes another may take over, so a crash doesn't leave a receipt stuck.

**`confirm_receipt`** is the only way from a receipt to the inventory. In one transaction it saves the purchase and its lines, makes any new products, puts the chosen groceries on their shelves and records each decision. It refuses while any line is undecided. Calling it again returns the same purchase.

**Duplicates** are caught in three places. The same file is the same receipt, by its hash. Another photo of the same receipt has the same date and total, so the database stops with `duplicate_purchase` until someone says it really is a second purchase. And the screen points out groceries added by hand around the same day.

**Files** are in the private `receipts` bucket. Only the person who added a receipt can store its file, once. Storage keeps files apart from the database, so a receipt or household can't be deleted while its file is there: the app removes the file first. Otherwise photos would be left behind that nobody could find.

**Who can see them**: members and above. A receipt shows what a household spends, and sometimes part of a card number, so viewers don't see receipts or purchases.

Others: `add_receipt`, `fail_receipt_reading`, `save_receipt_reading`, `delete_receipt` (the person who added it, or an administrator). Limits per person per hour: 40 receipts, 60 readings, 300 barcode lookups.

Differences from the first design: taxes are a list with their names, because GST, QST and HST are separate lines. Payment method, notes and unit price were left out until something uses them. Phase 4 adds `source` when purchases can come from somewhere else.

## Phase 4: shopping and money

**`shopping_lists`**: `name`, `archived_at`, `created_by`.

**`shopping_items`**: `list_id`, `product_id`, `category_id`, `name`, `quantity`, `unit`, `note`, `source` (manual, low_stock, recipe, meal_plan, previous_list), `purchased_at`, `purchased_by`, `purchase_item_id`. The last one marks an item as already put away, so a receipt and a list can't both add it.

**`expenses`**: `purchase_id` (unique, optional), `category`, `description`, `spent_on`, `amount`, `currency_code`, `paid_by`. Each purchase creates one expense, and other spending is added directly. Reports read only this table, so nothing is counted twice. Using up food never creates an expense.

**`budgets`**: `category` (empty for the whole budget), `starts_on`, `amount`, `currency_code`. A budget applies from its month until a later one replaces it.

`household_preferences` also gains `expenses_min_role`, the lowest role that can see money. Policies on purchases, receipts, expenses, budgets and money-related activity all check it, in place of the fixed rule that viewers can't see purchases and receipts. Batch prices must follow it too: until then everyone in the household can see them.

## Phase 5: Kitchen Assistant

**`recipes`**: `household_id` (empty for the curated ones), `title`, `summary`, `steps`, `servings`, `prep_minutes`, `cook_minutes`, `cuisine`, `meal_types`, `diets`, `allergens`, `allergens_verified`, `source` (curated, household, ai), `source_url`, `license`, `created_by`.

**`recipe_ingredients`**: `recipe_id`, `position`, `name`, `match_key`, `quantity`, `unit`, `preparation`, `is_optional`, `allergens`, `substitutes`. An empty quantity means "to taste". It never means zero.

**`recipe_preferences`**: one row per person per household, with `diets`, `allergies`, `excluded_ingredients`, `disliked_ingredients`, `cuisines`, `custom_rules`. Matching runs in ordinary code and removes anything that conflicts with an allergy before the AI sees a recipe.

## Phase 6: planning and notifications

**`meal_plans`**: `planned_on`, `meal_type` (breakfast, lunch, dinner, snack), `recipe_id`, `title`, `servings`, `status` (planned, cooked, skipped), `cooked_at`, `created_by`.

**`notifications`**: `user_id`, `kind`, `details`, `dedupe_key`, `read_at`. `dedupe_key` is unique per person, so nobody hears about the same carton twice.

## Changing the database

```bash
npx supabase migration new add_something
```

Write the SQL, add tests in `supabase/tests`, then run:

```bash
npm run db:reset && npm run test:db && npm run db:types
```

Once a migration has reached a hosted project, never edit it. Add another one.
