# loader reference

`ACEUIAppLoader.loader` finds, loads and starts apps. Source: `src/ACEUIAppLoader.loader.js`.

An app meets it through the app handle, `ACEUIAppLoader.app(name)`: see [The app handle](../getting-started/the-app-handle.md). This page is what else it can be asked.

## What it does

- **Finds the installed apps** through the game's video preset list, and adds the apps bundled in the package.
- **Hides the apps' marker files** from the game's own presets menu.
- **Creates each app's root element**, and loads its scripts and stylesheets in the order listed.

## Calls

| Call | What it does |
| --- | --- |
| `app(name)` | the app handle |
| `ready(fn)` | calls `fn(apps)` once every app of this page has been through; at once if that is over |
| `running(name)` | whether an app is running now: loaded, started, and not switched off |
| `enabled(name)` | whether an app's switch lets it show here |
| `isDeveloper(name)` | whether an app is a developer tool |
| `defaultShow(name)` | where an app shows until the player says otherwise: its `show` in `app.json` |
| `skippedHere(name, page)` | whether an app is switched off and so not loaded on a menu page |
| `isAppName(name)` | whether a text may be an app's folder name |
| `ways()` | which of the loader's two ways in reached this page: `{ known, cohtml, page }` |
| `gameMove()` | how far the game has moved since this loader was built |
| `source()` | `"presets"` when the game listed the markers, `"none"` when it did not |
| `addScript(url, onDone)` | loads a script; `onDone(true)` when it ran, `false` when it failed or never answered |
| `addStylesheet(url)` | adds a stylesheet |

`ACEUIAppLoader.app`, `.ready`, `.apps`, `.addScript`, `.addStylesheet` and `.ROOT` are shortcuts to these.

## Values

| Name | What it is |
| --- | --- |
| `apps` | the loader's record of every app on this page |
| `packs` | the packs found: `{ name, title, apps, listed }` each. Needs loader 0.30.0 |
| `SHOW_VALUES` | what `show` may be: `on`, `off`, `racing`, `freeroam` |
| `GAME_SAME`, `GAME_PATCHED`, `GAME_MOVED_ON` | what `gameMove()` answers |
| `ROOT` | the folder installed apps are loaded from |
| `PACK_MAX` | how many apps a pack may list: 32 |
| `LOAD_TIMEOUT_MS` | how long a script is waited for |
| `SWITCH_WAIT_MS` | how long a menu page waits for the game's storage, where the switches are |

## An app's record

Each entry of `apps` is `{ name, info, status, base, pack }`. `info` is its `app.json`, or `null`.

From loader 0.31.0 (not released yet): `error` and `problem`, for a script that stopped. See [Reading the log](../existing-mods/reading-the-log.md).

| Status | What it means |
| --- | --- |
| `loaded` | its scripts ran |
| `failed` | one of its scripts did not arrive, or was refused by the game before the app started |
| `missing`, `invalid` | no `app.json`, or one that could not be used |
| `switched-off` | switched off, on a menu page: not loaded at all |
| `not-for-this-page` | its `pages` do not list this page |
| `pending` | not finished yet |

## For the loader itself

The remaining names find the markers (`discover`, `markerNames`, `isMarker`, `withoutMarkers`, `filtering`), start and stop apps (`activate`, `deactivate`, `loadScripts`, `statusAfter`), drive the drawer's highlight (`widgetsOf`, `askWidgets`) and the game-update warning (`updateBarOn`, `setUpdateBar`, `showMoved`, `hideMoved`, `watchGameVersion`). An app has no need of them.

## A simple example

Wait for every app, then act on what is there.

```js
ACEUIAppLoader.ready(function (apps) {
    const names = apps.filter(function (entry) { return entry.status === "loaded"; })
        .map(function (entry) { return entry.name; });

    me.log(names.length + " app(s) loaded: " + names.join(", "));

    if (!ACEUIAppLoader.loader.running("pedalgraph")) {
        me.log("Pedal Graph is not running: showing our own pedal bars");
    }
});
```

## An advanced example

A part of the app loaded only when wanted, a report for a bug ticket, and another app used only while it really runs.

```js
const loader = ACEUIAppLoader.loader;

// an optional part of the app; me.base is the app's own folder
const loadExtras = function (onDone) {
    ACEUIAppLoader.addStylesheet(me.base + "extras.css");
    ACEUIAppLoader.addScript(me.base + "extras.js", function (ok) {
        if (!ok) { me.log("the extras did not load"); }

        onDone(ok);
    });
};

// what a bug report needs: every app and its state, the packs, and how the loader got in
const report = function () {
    const lines = loader.apps.map(function (entry) {
        const version = entry.info && entry.info.version ? " " + entry.info.version : "";

        return entry.name + version + ": " + entry.status + (entry.pack ? " (pack " + entry.pack + ")" : "");
    });
    const ways = loader.ways();

    lines.push("packs: " + (loader.packs.map(function (pack) { return pack.title; }).join(", ") || "none"));
    lines.push("game since this loader was built: " + loader.gameMove());

    if (ways.known && !ways.cohtml) { lines.push("the loader is not on the menus on this install"); }

    return lines;
};

// use another app only while it really runs
const withProfiler = function (fn) {
    const profiler = loader.running("profiler") ? ACEUIAppLoader.shared.get("profiler") : null;

    if (profiler) { fn(profiler); }

    return Boolean(profiler);
};
```

## See also

- [The app handle](../getting-started/the-app-handle.md)
- [The app lifecycle](../getting-started/the-app-lifecycle.md)
- [The library at a glance](the-library-at-a-glance.md)
