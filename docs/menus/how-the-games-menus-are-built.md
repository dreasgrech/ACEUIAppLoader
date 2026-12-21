# How the game's menus are built

What an app is hooking into when it changes a menu, and what cannot be reached.

## Pages of components

Every screen is a thin HTML page of `ks-*` components. There are 135 of them, such as `ks-pausemenu`, `ks-page-settings-gameplay-hud`, `ks-page-serverlist`, `ks-serverentry` and `ks-loadingsummary`.

Each is a class in the game's script that holds its markup as a string. It draws that when it is added to the page, then runs `onTemplateLoaded()`, `bindControls()` and `init()`.

Sub-pages, such as a Settings tab, the server list or car selection, are drawn when the player goes to them, and drawn again on every visit.

## What was measured in the game

- **An app's scripts arrive 350 to 550 ms after the page changes.** Everything on the page is drawn by then. Sub-pages the player opens later are drawn after.
- **Patching a component's `connectedCallback` does nothing.** The engine keeps the one it had when the component was defined.
- **Patching an ordinary method works**, for parts drawn later too: `onTemplateLoaded`, `bindControls`, `populateEntry`.
- **A game component the app creates draws itself in the game's style.** `document.createElement("ks-btnbasic")` takes clicks and the game's confirm, and can send game commands.
- **A game slider with no binding reports the player's changes.**
- **Markup inserted after the page was bound is still bound.** `data-bind-value="{{ModelUIState}}.game_version"` fills in.
- **`engine.translate` can be wrapped.** A game key in `data-l10n-id` is translated on inserted markup too.

## Keys and focus

Arrows, Enter and Escape reach the menus as the game's input actions.

Key events arrive too, but oddly named: an arrow's `key` is the character of its key code, so Down is `(` and Up is `&`. Go by the actions.

The game's navigation moves between `.focusable` elements, and only focuses one with a `tabindex`.

## Not reachable

**The name tags over cars.** `driverlabels.html` is a separate view, a sheet of fixed 32 px rows. The loader starts there, but the game never answers its request for the app list, so no installed app runs on it.

**A component's markup before it is drawn.** That would need the loader to patch each class before the game's script defines it. No app can.

## See also

- [Changing the game's menus](changing-the-games-menus.md)
