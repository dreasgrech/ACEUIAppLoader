# dialog reference

`ACEUIAppLoader.dialog` asks a question in the game's own dialog. In loader releases after 0.29.1. Source: `src/ACEUIAppLoader.dialog.js`.

Start with [Asking in a dialog](../guides/asking-in-a-dialog.md).

| Name | What it is |
| --- | --- |
| `open(options)` | opens a dialog; a promise of the answer, always fulfilled |
| `close()` | closes the loader's dialog; `true` when it closed one |
| `isOpen()` | whether a dialog of the loader's is waiting for an answer |
| `busy()` | whether a dialog is showing now, the loader's or the game's |
| `available()` | whether this page has a usable dialog |
| `showing()` | whether any dialog is open on the page, the game's or an app's |
| `watch(fn)` | calls `fn(true)` when a dialog opens and `fn(false)` when it has closed; returns a function that stops it |
| `leaveOwner(owner)` | closes an app's dialog; the loader calls it when it stops one |
| `ANSWERS` | every answer `open` can give |
| `MAX_TITLE`, `MAX_LINE`, `MAX_LINES`, `MAX_LABEL` | where the texts are cut |
| `WATCH_MS` | how often it checks that the dialog is still the loader's |

## Options of `open`

`{ title, message, confirm, discard, cancel, owner }`. Nothing else in the object is read.

`me.dialog(options)` on the app handle is the same call, with the app as `owner` and its title as the default `title`.

## What it does to the page

- While a dialog of the loader's is open, Back is answered by the loader and Menu is kept from the page.
- A section made with [nav](nav-reference.md) does not take Back while any dialog is open.
- The loader's drawer and windows stand under any open dialog, and return to their own layer when it closes.

Both hold where the library came in with the game's `cohtml.js`. Where it came in by the HUD page alone, the game's own handling answers Back, by the same rule.

## What it never passes to the game

The game's dialog takes more options than these. Some put markup on the page and one starts a timer that is never stopped, so the loader passes a fixed set.
