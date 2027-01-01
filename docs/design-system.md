# Design system

The app should feel like a well-kept pantry: calm, labelled, everything in its place. Colours and sizes are defined in `src/app/globals.css`.

## The idea

Everything sits on **shelves**. A page is a stack of rows divided by thin lines, with a label on the left and its contents on the right. Lists are one bordered block with lines between rows. There are no grids of floating cards.

The logo is a green **house and cart** (`public/icon.svg`), always on a white tile. Run `node scripts/icons.mjs` after changing it. The app takes its colours from it: the deep green of the cart, and the lime of the roof.

The one decorative element is the **labelled jar**: a container with a strip of date tape. It is the example on the sign-in pages. In the inventory the tape is the coloured strip at the start of a row that says how long is left. It only has colour when something needs attention, so a well-stocked kitchen looks calm. Keep everything around it plain.

## Colour

| Token | Light | Dark | For |
| --- | --- | --- | --- |
| `background` | `#f4f8f2` | `#0b1711` | Pages, under the glow |
| `foreground` | `#10231a` | `#e9f2ea` | Text |
| `muted-foreground` | `#4a5a50` | `#a6b8ab` | Secondary text |
| `primary` | `#03663a` | `#a6de52` | The main action and links |
| `accent` | `#d8eed3` | `#21452f` | The open page, and anything chosen |
| `chart` | `#15894a` | `#63b53a` | Bars and the budget meter |
| `chart-track` | `#d5e8d6` | `#24402e` | The unused part of the meter |
| `glow-lime`, `glow-green` | `#dcf2b2`, `#c3e8d1` | `#22380f`, `#0d3a26` | The light behind every page |

Green is the app's own colour and says nothing about food. **Soon**, **urgent** and **expired** are amber, orange and red, and those three only ever mean a date. Food that is fresh has no colour at all, so nothing green has to be told apart from it. Always put words next to a colour, because not everyone can tell them apart.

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

## Glass

**Liquid glass** is for what floats above the page: the sidebar, the bars on phones, tabs, menus, dialogs and messages. It blurs what is behind it, and its top edge catches the light. A soft glow in the logo's greens sits behind every page, because glass with nothing behind it is only grey.

- `glass` is for bars. `glass-thick` lets less through, for menus and dialogs with a lot to read.
- Lists, forms and buttons are not glass. They are plain, slightly see-through surfaces (`card`).
- Never put glass on glass.
- With reduced transparency or more contrast switched on, all of it becomes solid with a clear edge.
- Text has to be readable on the strongest part of the glow. The browser tests put that colour (`glow-peak`) behind everything before they measure.

## Shape and space

- Controls have 12px corners, containers 18px, and floating panels 26px, so nested corners run parallel.
- Shadows are only for things that float, and for the one main button.
- Controls are 44px tall on phones and 36px with a mouse. Inputs use 16px text on phones, or iOS zooms in.

## Layout

| | Below 1024px | 1024px and up |
| --- | --- | --- |
| Navigation | Floating bar at the bottom, with the rest under More | Sidebar |
| Household and account | Top bar | Sidebar, top and bottom |
| Shelf labels | Above the contents | To the left |
| Dialogs | Rise from the bottom, clear of the edges | Centred |

## Components

All in `src/components/ui`, built on Radix for keyboard and screen reader support.

- **Button**: one `primary` per view. `destructive` only for things that can't be undone.
- **Field**: always use it around inputs. It connects the label, hint and error.
- **Select**: the browser's own menu, which works best on phones.
- **DateLabel**, **ItemRow** (in `inventory`): one batch, everywhere it appears.
- **ConfirmDialog**: for anything permanent. It stays open and explains if the action fails.
- **toastWithUndo**: for everyday changes. They happen at once and can be taken back, so nobody has to answer "Are you sure?" for each apple. One message shows at a time, so they never cover the next button.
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

A few movements, each of which shows what changed:

- The parts of a page settle into place when it opens (`settle-in`), within half a second.
- The highlight slides from the old page to the new one in the sidebar, the bottom bar and tabs (`glide`).
- Dialogs rise from the bottom on phones and grow in the middle on large screens. They leave the same way, faster.
- A tick is drawn when something goes in the basket (`tick`), and the item settles where it lands.
- Bars grow from zero when a chart appears.
- Buttons give a little when pressed.

Nothing moves on its own or repeats, except the loading placeholder and the spinner. With reduced motion switched on, everything happens at once.

## Accessibility

The target is WCAG 2.2 AA. The browser tests check every page with axe in both themes and on both screen sizes. That finds many problems but not all of them, so also try new screens with only a keyboard.
