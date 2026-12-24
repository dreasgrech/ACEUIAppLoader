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
| `hudElements()` | the game's own map of the current layout's records, or `null` when it is not ready |
| `LAYOUT_CONTAINERS` | the two keys of the game's storage a layout is kept under: racing's and free roam's |

- **`writeHud` logs a throw once per record.**
- **`readLayout` looks in the racing layout first, then free roam's.** It reaches a record from a menu page or from the other HUD.

## localStorage

| Call | What it does |
| --- | --- |
| `readLocal(key)` | the value kept under `key`, or `null` |
| `writeLocal(key, data)` | keeps a value; plain data only |
| `removeLocal(key)` | forgets it |

It survives the HUD reload on Escape and resume. It does not survive a game restart.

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

`updateStore` needs loader 0.30.0 or newer; `UPDATE_TIMEOUT_MS` (4000) is its time limit and `UPDATE_TIMEOUT_MAX_MS` (60000) the longest a caller may ask for. See [How the game's storage behaves](../guides/how-the-games-storage-behaves.md).

This is the one place that survives a game restart. Every save sends the game's whole storage file, so write rarely and keep values small.

## Waiting

`whenTrue(ready, cb, options)` polls any condition and returns a cancel. `whenHudReady` and `whenStoreReady` are built on it.

The options of all three are `{pollMs, waitMs, onTimeout}`.

## A simple example

A lap count that survives a game restart.

```js
const persist = ACEUIAppLoader.persist;
const KEY = "myapp.laps";

const load = function () {
    const stored = persist.readStore(KEY);              // null when nothing was kept

    return stored && typeof stored.count === "number" ? stored.count : 0;
};

const keep = function (count) {
    return persist.writeStore(KEY, { count: count });   // false when it could not be kept
};
```

## An advanced example

Options read at once from `localStorage`, then from the game's storage when it is there; checked before they are trusted; written rarely.

```js
const persist = ACEUIAppLoader.persist;
const KEY = "myapp.options";
const DEFAULTS = { unit: "kmh", size: 1 };

// trust nothing that was read: take only what has the right shape
const valid = function (raw) {
    const out = Object.assign({}, DEFAULTS);

    if (raw && typeof raw === "object") {
        if (raw.unit === "kmh" || raw.unit === "mph") { out.unit = raw.unit; }

        if (typeof raw.size === "number" && raw.size >= 0.5 && raw.size <= 2) { out.size = raw.size; }
    }

    return out;
};

// at once, from what this page remembers (it survives Escape and resume)
let options = valid(persist.readLocal(KEY));

// then from the game's storage, a moment later (it survives a restart)
const stopWaiting = persist.whenStoreReady(function () {
    const stored = persist.readStore(KEY);

    if (stored) {
        options = valid(stored);
        apply(options);
    }
}, { waitMs: 5000, onTimeout: function () { me.log("no game storage on this page"); } });

// write rarely: every save sends the game's whole storage file
let timer = 0;

const change = function (name, value) {
    const next = Object.assign({}, options);

    next[name] = value;
    options = valid(next);
    apply(options);
    persist.writeLocal(KEY, options);
    window.clearTimeout(timer);
    timer = window.setTimeout(function () {
        if (!persist.writeStore(KEY, options)) { me.log("not kept across a restart"); }
    }, 500);
};

// in detach
const cleanUp = function () {
    stopWaiting();
    window.clearTimeout(timer);
};
```

For a handful of options, [an options window](../surfaces/an-options-window-for-your-app.md) does all of this for you.

## See also

- [Keeping state](../guides/keeping-state.md)
- [The library at a glance](the-library-at-a-glance.md)
