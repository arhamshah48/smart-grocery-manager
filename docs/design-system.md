# Design system

The app should feel like a well-kept pantry: calm, labelled, everything in its place. Colours and sizes are defined in `src/app/globals.css`.

## The idea

Everything sits on **shelves**. A page is a stack of rows divided by thin lines, with a label on the left and its contents on the right. Lists are one bordered block with lines between rows. There are no grids of floating cards.

The logo is a green **house and cart** (`public/icon.svg`), always on a white tile. Run `node scripts/icons.mjs` after changing it. Its greens belong to the logo only, because green elsewhere means fresh.

The one decorative element is the **labelled jar**: a container with a strip of date tape. It is the example on the sign-in pages. In the inventory the tape is the coloured strip at the start of a row that says how long is left. It only has colour when something needs attention, so a well-stocked kitchen looks calm. Keep everything around it plain.

## Colour

| Token | Light | Dark | For |
| --- | --- | --- | --- |
| `background` | `#ffffff` | `#1d1a1e` | Pages |
| `canvas` | `#f4f5f3` | `#161417` | The sidebar and side panels |
| `foreground` | `#251d24` | `#efebee` | Text |
| `muted-foreground` | `#655d64` | `#aca4ab` | Secondary text |
| `primary` | `#5b2750` | `#dfaed3` | The main action, links, the current page |
| `chart` | `#8a4a7c` | `#b9629f` | Bars and the budget meter |
| `chart-track` | `#ecdfe9` | `#46343f` | The unused part of the meter |

The accent is aubergine because green, amber, orange and red already have a job: **fresh**, **soon**, **urgent** and **expired**. Don't use those four for decoration, and always put words next to them, because not everyone can tell them apart.

Going over the budget is said in words. It isn't red.

Red is only for a passed **expiry** date. A passed best-before date is orange, because it is about quality.

## Charts

One measure, one colour, and bars from zero. Bars are at most 24px thick, with 4px corners at the end only. Grid lines are thin and solid. Print the amounts next to horizontal bars. For bars over time, show the amount on hover and focus, and put the same numbers in a table below.

## Type

One typeface, Mona Sans, at different widths. It is served from this app.

- Headings are slightly wide (112%).
- Body text is 16px, and 14px in dense places.
- Dates, amounts and quantities use the `figures` class: slightly narrow, like print on a package.

The font's fixed-width digits have slashed zeros, which make "400 g" look crossed out. Use `tabular-nums` only where numbers line up in a column.

## Shape and space

- Controls have 6px corners and containers have 10px.
- Shadows are only for things that float, such as menus and dialogs.
- Controls are 44px tall on phones and 36px with a mouse. Inputs use 16px text on phones, or iOS zooms in.

## Layout

| | Below 1024px | 1024px and up |
| --- | --- | --- |
| Navigation | Bar at the bottom, with the rest under More | Sidebar |
| Household and account | Top bar | Sidebar, top and bottom |
| Shelf labels | Above the contents | To the left |
| Dialogs | Rise from the bottom | Centred |

## Components

All in `src/components/ui`, built on Radix for keyboard and screen reader support.

- **Button**: one `primary` per view. `destructive` only for things that can't be undone.
- **Field**: always use it around inputs. It connects the label, hint and error.
- **Select**: the browser's own menu, which works best on phones.
- **DateLabel**, **ItemRow** (in `inventory`): one batch, everywhere it appears.
- **ConfirmDialog**: for anything permanent. It stays open and explains if the action fails.
- **toastWithUndo**: for everyday changes. They happen at once and can be taken back, so nobody has to answer "Are you sure?" for each egg. One message shows at a time, so they never cover the next button.
- **TabNav** (in `layout`): pages that belong together, such as the ways to add groceries or the shopping lists. Scrolls sideways when they don't fit.
- **EditableList** (in `layout`): add, rename and remove short lists of names, such as places and shopping lists.
- **Shelf**, **RowList**, **PageHeader** (in `layout/page.tsx`): the structure of every page.

## Words

- Use plain verbs and sentence case. A button says what it does: "Create household", not "Submit".
- Use the same word all the way through: "Remove" leads to "Priya was removed".
- Errors say what happened and what to do next. They don't apologise.
- Empty screens say what to do first. Never show invented numbers.
- When the app fills something in, say where it came from: "The same as last time. Check the package." Leave a box empty rather than guess at a date.
- Don't write that food is safe to eat. Say what the date is and what kind of date it is.

## Movement

Only in response to something the person did: a menu opening, a dialog arriving. All of it stops when the device asks for reduced motion.

## Accessibility

The target is WCAG 2.2 AA. The browser tests check every page with axe in both themes and on both screen sizes. That finds many problems but not all of them, so also try new screens with only a keyboard.
