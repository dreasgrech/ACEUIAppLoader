# Changing the game's menus

The HUD is one page of nineteen. The loader runs on every one of them (intro, main menu, single player, multiplayer, Settings, the pitlane and pause menu, car selection, the paint shop and the rest), and an app runs on the pages its `app.json` lists. `ACEUIAppLoader.pages` is how an app changes what the game draws there: a button in the pause menu, a section in Settings, extra information on each server in the list.

## How the stock menus are built

Every screen is a thin HTML page of `ks-*` components, 135 of them, such as `ks-pausemenu`, `ks-page-settings-gameplay-hud`, `ks-page-serverlist`, `ks-serverentry` and `ks-loadingsummary`. Each is a class in the stock bundle that holds its markup as a string and draws it when it is added to the page, then runs `onTemplateLoaded()`, `bindControls()` and `init()`. Sub-pages (a Settings tab, the server list, car selection) are drawn when the player goes to them and drawn again on every visit.

What was measured in game (2026-09-26, the page probe):

- An app's scripts arrive 350 to 550 ms after the page changes. Everything on the page is drawn by then; sub-pages the player opens later are drawn after.
- Patching a component's `connectedCallback` after it was defined does nothing: the engine keeps the one it had at define time. Patching an ordinary method (`onTemplateLoaded`, `bindControls`, `populateEntry`) works, for parts drawn later too.
- A stock component the app creates (`document.createElement("ks-btnbasic")`) draws itself in the stock style, takes clicks and the game's confirm, and can send game commands.
- Arrows, Enter and Escape reach the menus as the game's input actions, not as key events. SpatialNavigation moves between `.focusable` elements and only focuses one with a `tabindex`.
- A stock slider with no binding reports the player's changes, and markup inserted after the page was bound is still bound: `data-bind-value="{{ModelUIState}}.game_version"` fills in.
- `engine.translate` can be wrapped, and a stock key in `data-l10n-id` is translated on inserted markup too.

## The hook

```js
const pages = ACEUIAppLoader.pages;

const off = pages.after("ks-pausemenu", "onTemplateLoaded", function (menu) {
    const exit = menu.querySelector("#btnExit");

    if (!exit) { return null; }          // the markup changed in a game update: do nothing

    const btn = pages.button({ label: "MY APP", onPress: openMine, owner: "myapp" });

    exit.parentNode.insertBefore(btn, exit);

    return function () { btn.remove(); };
}, { owner: "myapp" });
```

`after(tag, method, fn, options)` runs `fn(component)` after `method` every time it runs from now on. For the lifecycle methods it also runs at once on components already drawn, which is every component on the page when the app arrives; `existing: true` asks for that on any method, `existing: false` turns it off. `fn` may return a function that undoes what it did. `off()` unhooks and calls every undo, which is what an app's detach should do.

A hook that throws is switched off for the rest of the page and logged with its `owner`. The stock component still finishes drawing.

## Stock controls

- `button({ label, onPress, id, className, tooltip, audio, owner })`: a `ks-btnbasic`. `onPress` runs on a click and on the game's confirm. `audio` is a stock sound such as `"GUI_CONFIRM"`; a plain button plays the select sound.
- `slider({ label, values, value, onChange, unit, min, max, step, id, className, tooltip, owner })`: a `ks-slider`. `values` is a list of strings, and stock keys are translated. A value with a space in it is fine: the stock slider shows values through the game's translation, which turned "RACING ONLY" into "RACING_ONLY", so such a value is handed over as a key and `engine.translate` is wrapped to answer it with the text; `onChange` and `setValue` still use the value you gave. `onChange(value, index)` runs on the player's changes. `value` is set once the slider can take it, without an `onChange`.
- `toggle({ label, value, onChange })`: an Off / On slider, with `onChange(on)` getting a boolean.
- `note` on any of them puts dimmer text beside the label (a unit of meaning, a few words). Keep it short: since 0.10.1 the stock rows sit flush, and a note that wraps runs into the next row; anything longer belongs in `tooltip`, which the stock hint bar shows; `setValue(slider, value)` and `setToggle(node, on)` put a value back without a change event, which is what Cancel needs.
- `tooltip(node, text)`: the stock tooltip bar at the bottom of a menu page, while the pointer or the focus is on `node`. The HUD has no tooltip bar.

All of them carry `tabindex="-1"` and the `focusable` class, so the controller and the keyboard reach them.

## The UI APPS tab in Settings

Apps share one "UI APPS" tab in Settings > Gameplay, next to Gameplay and HUD, with a section each. The loader's own section comes first: APPS, every app as a one-line row with its Off / On switch (its version and where it runs in the hint bar when the row is under the pointer or the focus), then DEVELOPER APPS with the switch that shows them (`ACEUIAppLoader.uiapps`). An app adds its own section like this:

```js
pages.settingsSection({ owner: "myapp", title: "MY APP", build: function (body, ctx) {
    let pending = options.show;

    body.appendChild(pages.toggle({ label: "Show the thing", value: pending, onChange: function (on) {
        pending = on;
        ctx.markDirty();
    } }));
    ctx.onApply(function () { save(pending); });
    ctx.onCancel(function () { pending = options.show; });
} });
```

`build(body, ctx)` runs each time the page is drawn. `ctx.markDirty()` enables Apply and Cancel and makes the page ask before the player leaves with changes; `ctx.onApply(fn)` and `ctx.onCancel(fn)` run when the player presses them. The tab is there while at least one section is. An app with a section lists `"settings.html"` in its `pages`: the same page serves Settings in the menus and in a session.

## Rules

- Never subclass a stock component: the bundle compares class names and "repairs" a mismatch.
- Never reuse a stock element id: the bundle looks them up directly, and Escape clicks the first `#btnBack` in the document.
- Find the spot by an id or a class and do nothing when it is gone: a game update can move any of it.
- Anything clickable must also work from the game's confirm and be focusable, or controller players are stuck. The helpers above do both.
- Plain CSS in an app's `styles` restyles a page, no hook needed. The stock stylesheets use fixed colours, not variables, so a colour theme has to override the rules themselves.

## Not reachable

- The name tags over cars (`driverlabels.html`) are a separate view, a sheet of fixed 32 px rows. The loader starts there, but the game never answers its app list request, so no installed app runs on it.
- Changing a component's markup before it is drawn would need the loader to patch each class before the stock bundle defines it; no app can.
