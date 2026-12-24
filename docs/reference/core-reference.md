# core reference

The helpers directly on `ACEUIAppLoader`. Source: `src/ACEUIAppLoader.core.js`.

They are small things every app ends up needing. None is required.

## About the loader and the page

| Name | What it is |
| --- | --- |
| `VERSION` | the loader's version, such as `"0.30.0"` |
| `page` | the file name of the page this is running on, such as `"hud.html"` |
| `HUD_PAGE` | the HUD page's name: `"hud.html"` |
| `hudHidden()` | whether the player has toggled the HUD off |
| `HUD_HIDDEN_CLASS` | the class the game puts on the body while the HUD is off |
| `BRAND` | the mark that tells this library from anything else under its name |
| `standIn` | the member names of another mod's stand-in the library replaced on this page, or `null` |

## Logging and errors

| Name | What it does |
| --- | --- |
| `log(text)` | writes a line to the game's log, under the loader's own prefix |
| `logger(prefix)` | returns a function that logs under your prefix. `me.log` is one of these |
| `LOG_PREFIX` | the loader's own prefix: `"[ACEUIAppLoader]"` |
| `errorText(e)` | anything that was thrown as readable text, an `Error` or not |
| `safely(what, fn)` | runs `fn` and returns what it returned; a throw is logged under `what` and `undefined` comes back |

## Small helpers

| Name | What it does |
| --- | --- |
| `clamp(x, low, high)` | `x` kept between the two |
| `percentText(value)` | a fraction as text: `0.42` gives `"42%"` |
| `toArray(list)` | a list of elements as a real array |
| `el(tag, className, attrs)` | the text of an opening tag |
| `close(tag)` | the text of a closing tag |
| `closestWithAttribute(node, attribute, root)` | the nearest element from `node` up to `root` that has the attribute, or `null` |

## The mouse buttons

| Name | What it is |
| --- | --- |
| `otherButton(e)` | whether a press or release was the middle or the right button |
| `RIGHT_BUTTON` | the right button's number in an event: `2` |

Anything `otherButton` says no to counts as the left button.

## Profiling

`section(name, fn)` names a piece of work for a profiler, and runs it. With no profiler recording it is a plain call. See [Naming work for the profiler](../getting-started/naming-work-for-the-profiler.md).

## A simple example

A readout that draws nothing while the HUD is hidden.

```js
const tick = function (state) {
    const car = window.ModelCurrentCar;

    if (ACEUIAppLoader.hudHidden() || !car) { return; }         // the player hid the HUD: draw nothing

    const throttle = ACEUIAppLoader.clamp(car.gas_percent || 0, 0, 1);
    const text = ACEUIAppLoader.percentText(throttle);           // 0.42 becomes "42%"

    if (text !== state.shown) {
        state.shown = text;
        state.value.textContent = text;
    }
};
```

## An advanced example

A list of laps: built once as text, one listener for every row, and other people's code kept from breaking it.

```js
const core = ACEUIAppLoader;
const log = core.logger("[MyApp]");

if (core.page !== core.HUD_PAGE) { log("not on the HUD, but on " + core.page); }

// build the markup once
root.innerHTML = core.el("div", "my-row", { "data-lap": "1" }) + "Lap 1" + core.close("div")
    + core.el("div", "my-row", { "data-lap": "2" }) + "Lap 2" + core.close("div");

// one listener for every row; the middle and right buttons are not a choice
const onDown = function (e) {
    if (core.otherButton(e)) { return; }

    const row = core.closestWithAttribute(e.target, "data-lap", root);

    if (row) { choose(Number(row.getAttribute("data-lap"))); }
};

root.addEventListener("mousedown", onDown);

// somebody else's function: a throw is logged under this name, and undefined comes back
const extra = core.safely("[MyApp] plug-in", function () { return plugin(); });

// your own try and catch: whatever was thrown, as text
try {
    risky();
} catch (e) {
    log("risky failed: " + core.errorText(e));
}

// every row as a real array
const laps = core.toArray(root.querySelectorAll(".my-row")).map(function (row) { return row.textContent; });

// name a piece of work, so the Profiler can say what it costs
const draw = function () {
    core.section("draw laps", function () { paint(laps); });
};
```

## See also

- [The app handle](../getting-started/the-app-handle.md)
- [The library at a glance](the-library-at-a-glance.md)
