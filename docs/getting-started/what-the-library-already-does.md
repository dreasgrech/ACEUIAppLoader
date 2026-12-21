# What the library already does

Things every panel needed, and that two or three apps had each written their own copy of before they moved into the library. If you are about to write one of these, it is already here.

| You want to | Use |
| --- | --- |
| scroll a list (the engine ignores `overflow: auto`) | `ACEUIAppLoader.scroll.attach(...)` |
| a hotkey that respects the player's setting and stays out of text boxes | `ACEUIAppLoader.keys.bind(...)` |
| recognise a key the engine may report three ways | `ACEUIAppLoader.keys.is(e, "Backquote")` |
| let go of every listener in `detach` | `ACEUIAppLoader.dom.listeners()` |
| a switch, a slider, a hotkey or a button in your own settings window | `ACEUIAppLoader.settings.define(...)` |
| a draggable panel that remembers where it was, and its frame loop | `me.panel(root, onFrame)` |
| keep a small value across Escape and resume | `me.remember(key, value)` and `me.recall(key, fallback)` |

## Declare settings; do not hand-build them

A declared setting is stored in both stores, drawn in the app's own window, reachable from the app drawer, and announced to the app when it changes.

A hand-built toggle is markup, a class, a click handler and a storage key that you then have to keep in step. PedalGraph's attract mode was that, until it became four lines of `define`.

## The right mouse button

A panel made with `me.panel` opens your settings window on a right-click and shuts it on another.

| You want | Do this |
| --- | --- |
| to use the right button yourself on an element | put `data-noright` on it (on your root it covers the whole panel) |
| no settings window on right-click, for the whole app | pass `{ rightClick: false }` as the third argument of `define` |
| the same for one panel only | pass `{ rightClick: false }` as the third argument of `me.panel` |
| a right-click on the window not to shut it | pass `{ rightClickCloses: false }` to `define` |

Only `data-noright` keeps the click after a right release from being swallowed. DOOM's screen uses it.

## See also

- [A settings page for your app](../surfaces/a-settings-page-for-your-app.md)
- [Right-click and the settings window](../surfaces/right-click-and-the-settings-window.md)
- [The library at a glance](../reference/the-library-at-a-glance.md)
