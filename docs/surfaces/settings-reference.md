# settings reference

`ACEUIAppLoader.settings` gives each app an options window, and keeps its values. Source: `src/ACEUIAppLoader.settings.js`.

Start with [An options window for your app](an-options-window-for-your-app.md). The kinds of row are on [Setting types](setting-types.md).

## Declaring and reading

| Call | What it does |
| --- | --- |
| `define(app, specs, layout)` | declares the app's options; returns the current values |
| `get(app, key)` | one value |
| `all(app)` | every value, by key |
| `set(app, key, value)` | changes a value from code, as if the player had; returns what it became |
| `reset(app)` | puts every value back to its default |
| `onChange(app, fn)` | calls `fn(key, value)` when a value changes; returns a function that stops it |
| `specs(app)` | the options as declared |
| `stored(app)` | a copy of what is stored for the app, key by key |
| `TYPES` | the names of the kinds of row |

`app` is your app's name, `me.name`. Declaring puts an OPTIONS button on your row in the drawer.

Every row needs a `key` and a `type`, the rows that hold no value included. One without is left out, and the log says so.

## The layout argument of `define`

| Key | What it does |
| --- | --- |
| `width` | the window's width, in rem: `"26rem"` |
| `hints` | `"footer"` shows one hint line at the foot, for the row under the pointer |
| `title` | the window's title, in place of the app's |
| `rightClick` | `false` turns right-click off for this app |
| `rightClickCloses` | `false` stops a right-click on the window shutting it |

## The window

| Call | What it does |
| --- | --- |
| `open(app, near)` | opens the app's options window, beside the element `near` when given |
| `close(app)` | closes it |
| `toggle(app)` | opens or closes it |
| `isOpen(app)` | whether it is open |
| `pointed(app)` | the key of the setting the pointer is on, or `null`. Needs loader 0.31.0 (not released yet) |
| `windowId(app)` | the window's id, for `ACEUIAppLoader.window` |
| `isCollapsed(app, key)`, `setCollapsed(app, key, on)` | whether a section is folded, and folding it |

## Right-click

| Call | What it does |
| --- | --- |
| `rightClick(app, near)` | what a panel calls; returns whether it opened or shut the window |
| `rightClickWindow(app)` | the window's own right-click |
| `rightClickable(app)` | whether a right-click on the app would act |
| `besideSpot(element, width)` | where a window goes beside an element, or `null` when there is nothing to go by |

`define`'s `width` must be in rem for the window to open beside the app. `WINDOW_WIDTH` is used when it gives none, and `BESIDE_GAP_REM` is the gap.

## For the loader itself

`render`, `teardown`, `adopt`, `listenerCount`, `hudId`, `localKey` and `GAME_STORE_KEY` draw the window and keep the values. An app has no need of them.

## A simple example

Two options, read every frame.

```js
const settings = ACEUIAppLoader.settings;

settings.define(me.name, [
    { key: "showSpeed", type: "toggle", label: "Show speed", value: true },
    { key: "unit", type: "choice", label: "Unit", value: "kmh", options: ["kmh", "mph"] }
]);

const tick = function (state) {
    const show = settings.get(me.name, "showSpeed");
    const unit = settings.get(me.name, "unit");

    state.speed.style.display = show ? "" : "none";
    state.unit.textContent = unit === "mph" ? "mph" : "km/h";
};
```

## An advanced example

Sections, every common kind of row, a wider window with its hints at the foot, and the app acting on each change.

```js
const settings = ACEUIAppLoader.settings;

const values = settings.define(me.name, [
    { type: "section", key: "look", label: "Look" },
    { key: "size", type: "range", label: "Size", value: 100, min: 50, max: 200, step: 10, unit: "%",
        hint: "How big the panel is drawn" },
    { key: "layout", type: "choice", label: "Layout", value: "full", options: ["full", "compact"], segmented: true,
        labels: { full: "Full", compact: "Compact" } },
    { type: "section", key: "keys", label: "Keys" },
    { key: "toggleKey", type: "key", label: "Show or hide", value: "Insert" },
    { type: "section", key: "data", label: "Data" },
    { key: "lapCount", type: "info", label: "Laps recorded", text: function () { return String(state.laps.length); } },
    { key: "clearLaps", type: "action", label: "Lap history", button: "Clear", press: function () { state.laps.length = 0; } }
], { width: "26rem", hints: "footer" });

// what is in force now, the player's stored choices included
resize(values.size);

// act on a change at once, whether the player made it or the code did
const stop = settings.onChange(me.name, function (key, value) {
    if (key === "size") { resize(value); }

    if (key === "layout") { relayout(value); }
});

// change a value from code: stored, shown in the window, and announced like any other
const shrink = function () { return settings.set(me.name, "size", settings.get(me.name, "size") - 10); };

// a button of your own that opens the window beside the panel
const showOptions = function () { settings.open(me.name, root); };

// in detach
const cleanUp = function () {
    stop();
    settings.close(me.name);
};
```

## See also

- [Setting types](setting-types.md)
- [Laying out the options window](laying-out-the-options-window.md)
- [Right-click and the options window](right-click-and-the-options-window.md)
- [The library at a glance](../reference/the-library-at-a-glance.md)
