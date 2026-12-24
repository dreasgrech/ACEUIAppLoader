# shared reference

`ACEUIAppLoader.shared` is how one app offers something to another. Source: `src/ACEUIAppLoader.shared.js`.

It is one table, keyed by app name. An app puts an object in it; any other app can ask for that object.

## Calls

| Call | What it does |
| --- | --- |
| `register(name, api)` | offers `api` under the app's name; returns `api`, or `null` with no name or nothing to offer |
| `unregister(name)` | takes it away; returns whether it was there |
| `get(name)` | what that app offers, or `null` when it is not there |
| `has(name)` | whether that app is offering anything |
| `names()` | the names of the apps that are, sorted |

## Rules

- **An app is there only while it is loaded and switched on.** The player can switch it off at any moment, so ask every time you need it, and never keep the answer.
- **Register under your own app name**, `me.name`. Registering again replaces what was there.
- **Unregister in `detach`.** Otherwise other apps keep calling an app that has stopped.
- **It promises nothing about what is inside.** Put a version number in what you offer, and check it in what you use.

## A simple example

An app that offers one function.

```js
const attach = function (root) {
    const state = { laps: 0 };

    ACEUIAppLoader.shared.register(me.name, {
        lapCount: function () { return state.laps; }
    });

    return state;
};

const detach = function () {
    ACEUIAppLoader.shared.unregister(me.name);
};
```

Another app reads it: `const timer = ACEUIAppLoader.shared.get("laptimer");`, then `timer ? timer.lapCount() : 0`.

## An advanced example

A lap timer that lets others hear about a new best lap, and a second app that uses it when it is there.

```js
const shared = ACEUIAppLoader.shared;

// ---- the app that offers (its name is "laptimer") ----
const listeners = [];

shared.register(me.name, {
    VERSION: 1,
    bestLap: function () { return state.best; },
    onNewBest: function (fn) {
        listeners.push(fn);

        return function () { listeners.splice(listeners.indexOf(fn), 1); };    // call it to stop hearing
    }
});

const newBest = function (ms) {
    state.best = ms;
    // one listener that throws must not stop the others
    listeners.slice().forEach(function (fn) {
        ACEUIAppLoader.safely("laptimer listener", function () { fn(ms); });
    });
};

// ---- the other app ----
// every app has loaded by the time `ready` calls back, whatever order they loaded in
ACEUIAppLoader.ready(function () {
    const timer = shared.get("laptimer");

    if (!timer || timer.VERSION !== 1) { return; }      // not installed, switched off, or another version

    board.stop = timer.onNewBest(function (ms) { board.text = "BEST " + ms; });
});

const lapText = function () {
    const timer = shared.get("laptimer");               // asked each time: it may be gone by now

    return timer ? String(timer.bestLap()) : "-";
};
```

The second app calls `board.stop()` in its own `detach`.

## Good to know

- **Why a table and not a global per app:** names collide. `ACEUIAppLoader.console` is the library's own console hook, so the dev console could never have had that name.
- **The loader's own tools are registered too** while they run: `devconsole`, `profiler`, `capabilities`.

## See also

- [Two mods that depend on each other](../existing-mods/two-mods-that-depend-on-each-other.md)
- [The library at a glance](the-library-at-a-glance.md)
