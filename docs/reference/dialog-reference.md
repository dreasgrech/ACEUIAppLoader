# dialog reference

`ACEUIAppLoader.dialog` asks a question in the game's own dialog. Needs loader 0.30.0 or newer. Source: `src/ACEUIAppLoader.dialog.js`.

Start with [Asking in a dialog](../guides/asking-in-a-dialog.md).

| Name | What it is |
| --- | --- |
| `open(options)` | opens a dialog; a promise of the answer, always fulfilled |
| `close()` | closes the loader's dialog; `true` when it closed one |
| `isOpen()` | whether a dialog of the loader's is waiting for an answer |
| `busy()` | whether a dialog is showing now, the loader's or the game's |
| `available()` | whether this page has a usable dialog |
| `showing()` | whether any dialog is open on the page, the game's or an app's |
| `watch(fn, owner)` | calls `fn(true)` when a dialog opens and `fn(false)` when it has closed; returns a function that stops it |
| `leaveOwner(owner)` | closes an app's dialog and stops its watching; the loader calls it when it stops one |
| `ANSWERS` | every answer `open` can give |
| `MAX_TITLE`, `MAX_LINE`, `MAX_LINES`, `MAX_LABEL` | where the texts are cut |
| `WATCH_MS` | how often it checks that the dialog is still the loader's |

## Options of `open`

`{ title, message, confirm, discard, cancel, owner }`. Nothing else in the object is read.

`me.dialog(options)` on the app handle is the same call, with the app as `owner` and its title as the default `title`.

`me.dialog.watch(fn)` is `watch` with the app as `owner`: `leaveOwner` stops it, so the loader does when it stops the app.

## What it does to the page

- While a dialog of the loader's is open, Back is answered by the loader and Menu is kept from the page.
- A section made with [nav](nav-reference.md) does not take Back while any dialog is open.
- The loader's drawer and windows stand under any open dialog, and return to their own layer when it closes.

All three were measured in the game both ways the library gets in: with the game's `cohtml.js`, and by the HUD page alone (`ACEUIAppLoader.via` says which).

If another mod's own listeners are called before the loader's, the game's handling answers Back by the same rule, and the page may hear Menu.

## What it never passes to the game

The game's dialog takes more options than these. Some put markup on the page and one starts a timer that is never stopped, so the loader passes a fixed set.
