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
| Set the budget (if they can see money) | | | Yes | Yes |
| Choose who can see money | | | | Yes |
| Manage administrators and owners, delete the household | | | | Yes |

Policies ask one function, `private.my_household_ids(min_role)`, for the households the caller belongs to. A household always has at least one owner.

## Built in phase 1: people and households

| Table | Holds | Notes |
| --- | --- | --- |
| `profiles` | Display name | Created with the account. Visible to people in the same household. No email address. |
| `households` | Name, country, currency, locale, time zone | |
| `household_preferences` | Units, first day of the week, `urgent_days` (2) and `soon_days` (7), and `price_city`, which is empty while store prices are off | One row per household |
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

**A batch** has a `quantity`, a `unit`, a `location_id`, and optionally `purchased_on`, `brand` and `notes`. Its price is in `inventory_batch_prices`. Its date is two columns: `date_type` (expiry, best_before, none) and `use_by_date`, because the two kinds mean different things.

**Freshness** is worked out each time from today's date in the household's time zone and isn't stored: `expired`, `past_best_before`, `today`, `urgent`, `soon`, `fresh` or `undated`. Something past its best-before date is never called expired.

**Units** are g, kg, oz, lb, mL, L, US fl oz and items. A batch's unit must be in the same group as its product's. Recipes add cups and spoons.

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

**Who can see them**: members and above, if the household lets them see money (see phase 4). Viewers never see receipts, which can show part of a card number.

Others: `add_receipt`, `fail_receipt_reading`, `save_receipt_reading`, `delete_receipt` (the person who added it, or an administrator). Limits per person per hour: 40 receipts, 60 readings, 300 barcode lookups.

Differences from the first design: taxes are a list with their names, because GST, QST and HST are separate lines. Notes and unit price are left out until something uses them.

## Built in phase 4: shopping and money

| Table | Holds | Notes |
| --- | --- | --- |
| `shopping_lists` | Name, `archived_at` | A new household starts with "Groceries" |
| `shopping_items` | Name, amount, note, and the product if there is one | Kept after the shopping is done, so the list can suggest what is usually bought |
| `purchases` | Now also `source` (receipt, shopping_list, manual) and `payment_method` | |
| `purchase_items` | Now also `category_id`, for lines that aren't a product | |
| `budgets` | First month, amount, currency | Holds until the next row. An empty amount means there is none any more. |
| `inventory_batch_prices` | Price and currency of a batch | Moved out of `inventory_batches`, because policies hide rows and not columns |

**An item** is open until it is dealt with. Ticking it sets `purchased_at`: it is in the basket. `finished_at` takes it off the list, when the shopping is put away or a receipt shows it was bought. Everything that leaves together shares a `trip_id`. The same name can be on a list once.

**`finish_shopping`** puts a basket away. In one transaction it adds the chosen groceries to their shelves, takes the items off the list, and records a purchase if someone gave a total. If two people do it at once, one succeeds. Things that weren't on the list can be added along the way.

**No duplicates between a list and a receipt.** Putting shopping away and then scanning its receipt points out what is already on the shelf and asks, and so does the other order. A receipt also takes what it bought off the lists. The same date and total stops with `duplicate_purchase`, whichever way each one was recorded.

**Spending** is always added up from `purchases`, through views that run with the reader's own access: `expenses` (each purchase split into categories, tax, money off and what isn't sorted), `monthly_spending`, `monthly_category_spending` and `monthly_store_spending`. The parts always add up to the total. Using up food never touches them. Totals in different currencies are kept apart.

**Correcting a purchase** (`update_purchase`) changes the money. A new price follows to the batch, unless someone changed that price by hand. The groceries themselves stay as they are. `delete_purchase` is for the person who recorded it or an administrator, and also leaves the groceries.

**Who can see money**: `household_preferences.money_min_role` is the lowest role that can, and only owners change it. It starts at member. `private.my_money_household_ids` checks it in the policies of purchases, receipts and their files, budgets, prices, and the history's entries about purchases and the budget. Receipts also need at least a member, because they can show part of a card number. Entries about groceries stay visible to everyone, including the one that says a receipt was added and from which store.

Others: `create_shopping_list`, `rename_shopping_list`, `remove_shopping_list`, `add_shopping_items`, `update_shopping_item`, `set_shopping_item_bought`, `remove_shopping_item`, `record_purchase`, `set_budget`, `set_money_visibility`.

Differences from the first design: `expenses` is a view and not a table, so there is no second copy of a purchase to keep in step, and moving a product to another category corrects earlier months too. The budget is for the whole month and not per category. Items don't store where the idea came from, because nothing used it.

**Split bills**: `bill_splits` (store, day, total, currency) and `bill_split_people` (who shares it, in order). Shares are equal and worked out from the total, and the first people pay a cent more when it can't be divided. They are never stored, and nothing says who paid. A split isn't spending. Whoever can see money sees every split, and someone who shares a bill sees that one even if money is hidden from them (`private.my_bill_split_ids`). `create_bill_split` is for members who can see money, and only between people in the household. `delete_bill_split` is for the person who made it or an administrator. The photo is read and thrown away. `count_bill_reading` counts it towards the 60 readings an hour.

## Phase 5: Kitchen Assistant

**`recipes`**: `household_id` (empty for the app's own), `source` (curated, ai), `title`, `summary`, `cuisine`, `meal_types`, `difficulty`, `prep_minutes`, `cook_minutes`, `servings`, `vessel` (for the picture), `steps`, `created_by`. Everyone who is signed in reads the app's own recipes. They come from migrations, so nobody can change them, and a unit test reads those files to check that none has meat, fish or eggs.

**`recipe_ingredients`**: `recipe_id`, `position`, `name`, `quantity`, `unit`, `other_quantity`, `other_unit`, `preparation`, `is_optional`. An empty quantity means "to taste". It never means zero. The other amount is the same one said differently, such as 120 g and 1 onion, so either can be compared with the kitchen. Recipes also have spoons and cups (`recipe_unit`).

**`food_rules`**: one row per household, with `diets`, `allergies`, `avoided`, `disliked`, `cuisines`, `staples` and `notes`. `diets` always includes `vegetarian` or `jain` once someone has chosen, and no recipes are shown before that. The history says that they changed, never what to.

Functions: `choose_kitchen`, which changes that choice and nothing else, so it can't undo an allergy someone saves at the same moment, `save_food_rules`, `save_recipe`, `delete_recipe`, and `count_question`, which limits questions to 30 an hour and 100 a day per person. `save_recipe` always records that AI wrote it, whatever it is sent.

Differences from the first design: food rules belong to the household and not to each person, because people eat the same dinner. Allergens, diets and what an ingredient matches are worked out from its name each time and not stored, so correcting the list in `src/constants/ingredients.ts` corrects every recipe at once.

## Deleting an account

`delete_my_account` checks the password, then deletes the account and every household nobody else is in. It refuses while someone is the only owner of a household others use. What they added elsewhere stays, and their name in its history becomes "Someone who left".

## Phase 6: planning and notifications

**`meal_plans`**: `id` (chosen by the app, so a repeated request adds nothing), `planned_on`, `meal_type`, `recipe_id`, `title`, `servings`, `cooked_at`, `created_by`. Without a recipe it is only a name, such as "Leftovers". Several meals can share a slot, and the title stays when a recipe is deleted. Written only through `add_meals`, `update_meal` and `remove_meal`.

**`meal_uses`**: which inventory movements came from cooking a meal. `cook_meal` takes out everything someone confirmed, from whatever has to be used first and never from what has expired, and marks the meal, or does neither. `undo_cooking` puts it all back, unless any of it has changed since.

**`favourite_recipes`**: the recipes a household marked.

**`notification_reads`**: `user_id`, `household_id`, `key`, `read_at`. Notifications themselves aren't stored, which differs from the first design. They are worked out from what is in the kitchen, so one about a carton goes away when the carton does, and no scheduled job can fall behind. `key` names one and changes when there is something new to say. Each person sees only their own.

**`price_alerts`**: what a household wants to hear about when it gets cheaper, up to 30 things. Each row has the `name`, the cheapest offer at the last look, and the drop if there was one (`dropped_from`, `dropped_on`). `value` is the price of 100 g or 100 mL, or the price itself when no store says how much is in it. `start_price_check` hands out what is due and marks it, so two open tabs don't both ask. `save_price_check` keeps the answer and decides what a drop is: 5% or more below `reference`, which follows the price up, and down only once a drop was mentioned. Another city or another way of measuring starts over. Members write, everyone in the household reads. The view `watched_prices` adds `is_due`.

There is no scheduled job. The app asks when a member opens it, so a household that doesn't open it isn't told, and a drop that is over by then is missed.

**Live updates** use Supabase Realtime. Triggers call `private.announce_change` once for each statement, which sends the name of the part that changed (`inventory`, `shopping`, `meals`, `recipes`, `household`) to the private topic `household:<id>`. Changes to money go to `household:<id>:money`. A policy on `realtime.messages` decides who may listen, and no policy lets anyone send.

## Changing the database

```bash
npx supabase migration new add_something
```

Write the SQL, add tests in `supabase/tests`, then run:

```bash
npm run db:reset && npm run test:db && npm run db:types
```

Once a migration has reached a hosted project, never edit it. Add another one.
