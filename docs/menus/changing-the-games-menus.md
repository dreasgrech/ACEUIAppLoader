# Changing the game's menus

An app can add to the game's own menus: a button in the pause menu, a section in Settings, extra information on each server in the list.

The HUD is one page of nineteen. The loader runs on them, and an app runs on the pages its `app.json` lists. Every page is described on [The game's pages](the-games-pages.md).

## Add a button to the pause menu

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

## How `after` works

`after(tag, method, fn, options)` runs `fn(component)` after `method`, every time it runs from now on.

- **It also runs at once on components already drawn**, for the lifecycle methods. That is every component on the page when the app arrives.
- **`existing: true`** asks for that on any method. `existing: false` turns it off.
- **`fn` may return a function that undoes what it did.**
- **`off()` unhooks and calls every undo.** That is what your app's `detach` should do.

A hook that throws is switched off for the rest of the page and logged with its `owner`. The game's component still finishes drawing.

## Rules

- **Never subclass one of the game's components.** The game compares class names and "repairs" a mismatch.
- **Never reuse one of the game's element ids.** The game looks them up directly, and Escape clicks the first `#btnBack` in the document.
- **Find the spot by an id or a class, and do nothing when it is gone.** A game update can move any of it.
- **Anything clickable must also work from the game's confirm and be focusable**, or controller players are stuck. The loader's controls do both.

## Restyling a page

Plain CSS in an app's `styles` restyles a page; no hook is needed.

The game's stylesheets use fixed colours, not variables. A colour theme has to override the rules themselves.

## See also

- [The game's own controls](the-games-own-controls.md): buttons, sliders and toggles in the game's style
- [A section on the UI APPS tab](a-section-on-the-ui-apps-tab.md)
- [How the game's menus are built](how-the-games-menus-are-built.md)
- [Joining the game's navigation](../guides/joining-the-games-navigation.md): for a screen of your own on a menu page
- [pages reference](../reference/pages-reference.md)
