# A section on the UI APPS tab

Apps share one "UI APPS" tab in Settings > Gameplay, next to Gameplay and HUD, with a section each.

```js
const me = ACEUIAppLoader.app("myapp");
const pages = ACEUIAppLoader.pages;
const persist = ACEUIAppLoader.persist;
const KEY = "myapp.showThing";

pages.settingsSection({ owner: me.name, title: "MY APP", build: function (body, ctx) {
    let saved = persist.readStore(KEY) !== false;  // what is in force: on unless switched off
    let pending = saved;                           // what the player has set, not applied yet

    const toggle = pages.toggle({ label: "Show the thing", value: saved, owner: me.name, onChange: function (on) {
        pending = on;
        ctx.markDirty();
    } });

    body.appendChild(toggle);
    ctx.onApply(function () {
        saved = pending;
        persist.writeStore(KEY, saved);            // the game's storage: the HUD reads the same value
    });
    ctx.onCancel(function () {
        pending = saved;
        pages.setToggle(toggle, saved);            // Cancel puts the control back, too
    });
} });
```

## How it works

`build(body, ctx)` runs each time the page is drawn.

| Call | What it does |
| --- | --- |
| `ctx.markDirty()` | enables Apply and Cancel |
| `ctx.onApply(fn)` | runs `fn` when the player presses Apply |
| `ctx.onCancel(fn)` | runs `fn` when the player presses Cancel |

After `markDirty()`, the page also asks before the player leaves with changes.

## Good to know

- **List `"settings.html"` in your app's `pages`.** The same page serves Settings in the menus and in a session.
- **The tab is there while at least one section is.**

## The loader's own section

It comes first:

![The UI APPS tab: the apps, a pack under its title, then DEVELOPER APPS and LOADER](../images/ui-apps-tab.jpg)

- **APPS**: every app as a one-line row. An app that runs in the car has four places: OFF, RACING ONLY, FREE ROAM ONLY and ON. A menu-only app has Off and On.
- **The hint bar** shows what the value does and the app's version, while a row is under the pointer or the focus.
- **DEVELOPER APPS**: the switch that shows them.
- **LOADER**: "Game update warning", the switch for the red strip after a big game update. From loader 0.31.0 also "Load apps faster (experimental)".

## See also

- [The game's own controls](the-games-own-controls.md)
- [uiapps reference](../reference/uiapps-reference.md)
