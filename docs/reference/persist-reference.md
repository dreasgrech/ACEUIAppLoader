# persist reference

`ACEUIAppLoader.persist` is the three places an app can keep state. Source: `src/ACEUIAppLoader.persist.js`.

Start with [Keeping state](../guides/keeping-state.md) for which one to use.

## The HUD layout store

The game's own HUD layout (`HUD.elementModified`, `HUD.StoredData`), which the game saves when the HUD closes.

| Call | What it does |
| --- | --- |
| `readHud(id)` | a record from the current layout |
| `writeHud(id, data)` | writes a record; false when the store is not there or throws |
| `hudAvailable()` | whether the store is there |
| `whenHudReady(cb, options)` | calls `cb` once the store is there |
| `readLayout(id)` | a layout record read straight from the game's storage; read only |

- **`writeHud` logs a throw once per record.**
- **`readLayout` looks in the racing layout first, then free roam's.** It reaches a record from a menu page or from the other HUD.

## localStorage

`readLocal`, `writeLocal`, `removeLocal`.

`save(hudId, key, data)` writes to the HUD layout store and `localStorage` together. The loader's own writers do the same, so a change is kept when the HUD store is not there.

## The game's storage

| Call | What it does |
| --- | --- |
| `storeLoaded()` | true once the storage has a key |
| `storePresent()` | whether the storage exists at all |
| `whenStoreReady(cb, options)` | calls `cb` once `storeLoaded()` is true |
| `readStore(key)` | the stored value, or null |
| `writeStore(key, value)` | sets and saves; false, with nothing set, for a value it cannot keep |
| `updateStore(key, change, {timeoutMs})` | changes one key safely; a promise |
| `removeStore(key)` | removes a key |

`updateStore` is in loader releases after 0.29.1. See [How the game's storage behaves](../guides/how-the-games-storage-behaves.md).

## Waiting

`whenTrue(ready, cb, options)` polls any condition and returns a cancel. `whenHudReady` and `whenStoreReady` are built on it.

The options of all three are `{pollMs, waitMs, onTimeout}`.

## See also

- [Keeping state](../guides/keeping-state.md)
- [The library at a glance](the-library-at-a-glance.md)
