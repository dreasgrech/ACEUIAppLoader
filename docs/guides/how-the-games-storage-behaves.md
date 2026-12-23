# How the game's storage behaves

What `window.STORAGE` is, and the traps `persist.updateStore` exists to keep apps out of.

## What it is

The HUD layout is one key inside the game's own key and value storage, `window.STORAGE`. That storage also takes top-level keys of an app's own.

Everything in it is written to `ui_storage.uistorage` in `Saved Games\ACE`. That is how a DOOM saved game survives closing the game. The whole file is around 17 kB before an app adds anything.

## The traps

**A storage with nothing in it yet is not one with nothing stored.** In the game the storage is filled the moment it exists: the game answers the request for it inside the call that asks (measured in the game).

A new file, though, holds nothing until the game's script gives the page its first entry. A preview or test page may have no storage at all.

**What you read is the storage's own object.** Change it, and you have changed what the next save, by anyone, writes out.

**One value that cannot be written out stops every save on the page**, the HUD layout's included. A save writes out every key, and an object that contains itself makes that throw.

**A save sends everything**: every key the game has, each time.

**`writeStore` says true when it has sent the save, not when the game has it.**

## What `updateStore` does about them

- **It waits until the storage has something in it.** `change` is handed what is really stored, or `null` when nothing is, or when what is there cannot be read as a value.
- **`change` gets a copy, and what it returns is stored as a copy.**
- **It refuses a value that cannot be kept, before anything is set.** That covers an object that contains itself, and a value with nothing in it to write, such as `undefined` or a function.
- **It sends the save before it returns**, on a storage that has loaded. A change made as the page is about to go is not left waiting.
- **Its promise is fulfilled when the game has answered OK**, with a copy of what was written.

`writeStore` refuses the same values, and returns false with nothing set. So `writeStore(key, undefined)` no longer empties a key: write `null`.

## Returning nothing from `change`

A `change` that was handed an object or a list may change it in place and return nothing.

With anything else (`null`, text, a number) it must return the new value. Nothing returned there is a forgotten `return`, and fails as `change-failed`.

## After `refused` or `timeout`

The value is in this page's copy of the storage. It goes out again with the next save of anything.

A second try is handed the changed value, not the old one. A change that adds one would add another.

## See also

- [Keeping state](keeping-state.md)
- [persist reference](../reference/persist-reference.md)
