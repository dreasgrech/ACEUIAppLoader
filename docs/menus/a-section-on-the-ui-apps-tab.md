# A section on the UI APPS tab

Apps share one "UI APPS" tab in Settings > Gameplay, next to Gameplay and HUD, with a section each.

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

- **APPS**: every app as a one-line row with its Off and On switch. Its version and where it runs show in the hint bar while the row is under the pointer or the focus.
- **DEVELOPER APPS**: the switch that shows them.

## See also

- [The game's own controls](the-games-own-controls.md)
- [uiapps reference](../reference/uiapps-reference.md)
