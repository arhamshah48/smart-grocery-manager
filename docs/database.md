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

## Built (phase 1)

| Table | Holds | Notes |
| --- | --- | --- |
| `profiles` | Display name | Created with the account. Visible to people in the same household. No email address. |
| `households` | Name, country, currency, locale, time zone | |
| `household_preferences` | Units, first day of the week | One row per household |
| `household_members` | Person, role | One row per person per household |
| `household_invitations` | Email, role, hash of the token, expiry | The token itself is never stored. The hash can't be read through the API. |
| `activity_logs` | Who did what | Can only be added to, and only by the database |
| `private.rate_limits` | Recent attempts | Not reachable through the API |

Functions: `create_household`, `update_household_settings`, `create_household_invitation`, `revoke_household_invitation`, `preview_household_invitation`, `accept_household_invitation`, `change_household_member_role`, `remove_household_member`.

`household_invitations` isn't in the original list of 24 tables. Inviting people needs somewhere to keep what is pending.

## Phase 2: inventory

**`product_categories`**: `household_id` (empty for the 13 built-in ones), `name`, `sort_order`. Names are unique within a household.

**`storage_locations`**: `household_id`, `name`, `kind` (refrigerator, freezer, pantry, cabinet, other), `sort_order`. Each household gets its own five to start with, so it can rename them or add a second freezer.

**`products`**: `household_id`, `category_id`, `name`, `brand`, `default_unit`, `low_stock_quantity`, `source` (manual, open_food_facts), `archived_at`, `created_by`. A product is the kind of thing, not the carton in the fridge.

Products belong to a household. A lookup in Open Food Facts copies the details in once someone confirms them. A catalogue shared by all households would let one household's mistake reach the others.

**`product_barcodes`**: `household_id`, `product_id`, `barcode`. Each barcode is unique within a household.

**`inventory_batches`**: one row for each purchase of a product.

| Column | Type | Notes |
| --- | --- | --- |
| `product_id`, `location_id` | uuid | In the same household |
| `quantity` | numeric(12,3) | Never below 0 |
| `unit` | measurement_unit | Same group as the product's default unit |
| `purchased_on` | date | |
| `date_type` | expiry, best_before, none | The two mean different things, so the interface never swaps them |
| `use_by_date` | date | Required unless `date_type` is none |
| `price`, `currency_code` | numeric(12,2), text | What this batch cost |
| `brand`, `barcode`, `notes` | text | |
| `purchase_item_id` | uuid | Set when it came from a receipt or a list. Unique, so nothing is added twice. |
| `created_by` | uuid | |

**`inventory_movements`**: `batch_id`, `kind` (added, consumed, discarded, adjusted, transferred), `quantity_change`, `quantity_after`, `from_location_id`, `to_location_id`, `reason`, `request_id`, `created_by`, `created_at`. Can only be added to.

Functions: `add_inventory_batch`, `consume_inventory_batch`, `discard_inventory_batch`, `adjust_inventory_batch`, `transfer_inventory_batch`. Each one locks the batch, checks the quantity, changes it and records the movement in one transaction. `request_id` is unique, so a tap repeated on a bad connection counts once. A batch's movements always add up to its quantity, and a test will check that.

`household_preferences` also gains `urgent_days` (2) and `soon_days` (7). Freshness is worked out from today's date in the household's time zone and isn't stored.

## Phase 3: receipts and purchases

**`receipts`**: `storage_path`, `mime_type`, `size_bytes`, `content_hash`, `status` (uploaded, processing, review_required, completed, failed), `failure_reason`, `store_name`, `purchased_on`, `subtotal`, `tax_total`, `total`, `currency_code`, `purchase_id`, `uploaded_by`. `content_hash` is unique within a household, so the same photo can't be processed twice. Files go in a private bucket under the household's ID.

**`receipt_items`**: `receipt_id`, `line_number`, `raw_text`, `name`, `quantity`, `unit`, `line_total`, `confidence`, `product_id`, `decision` (pending, accepted, ignored). Nothing reaches the inventory while anything is pending.

**`purchases`**: `store_name`, `purchased_on`, `subtotal`, `discount_total`, `tax_total`, `total`, `currency_code`, `payment_method`, `source` (manual, receipt, shopping_list), `notes`, `created_by`.

**`purchase_items`**: `purchase_id`, `product_id`, `description`, `quantity`, `unit`, `unit_price`, `discount`, `tax`, `line_total`. `unit_price` is `numeric(12,4)`, because prices by weight need it.

## Phase 4: shopping and money

**`shopping_lists`**: `name`, `archived_at`, `created_by`.

**`shopping_items`**: `list_id`, `product_id`, `category_id`, `name`, `quantity`, `unit`, `note`, `source` (manual, low_stock, recipe, meal_plan, previous_list), `purchased_at`, `purchased_by`, `purchase_item_id`. The last one marks an item as already put away, so a receipt and a list can't both add it.

**`expenses`**: `purchase_id` (unique, optional), `category`, `description`, `spent_on`, `amount`, `currency_code`, `paid_by`. Each purchase creates one expense, and other spending is added directly. Reports read only this table, so nothing is counted twice. Using up food never creates an expense.

**`budgets`**: `category` (empty for the whole budget), `starts_on`, `amount`, `currency_code`. A budget applies from its month until a later one replaces it.

`household_preferences` also gains `expenses_min_role`, the lowest role that can see money. Policies on purchases, receipts, expenses, budgets and money-related activity all check it.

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
