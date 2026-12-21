# drawer reference

`ACEUIAppLoader.drawer` is the app drawer. Source: `src/ACEUIAppLoader.drawer.js`.

## Opening and closing

| Call | What it does |
| --- | --- |
| `open()` | opens the drawer |
| `close()` | closes it |
| `toggle()` | opens or closes it |
| `setPinned(on)` | pins or unpins it |
| `isPinned()` | whether it is pinned |

## Apps

| Call | What it does |
| --- | --- |
| `isVisible(name)` | whether an app is switched on |
| `setVisible(name, on)` | switches an app on or off |
| `toggleApp(name)` | flips an app's switch |
| `registerOpener(name, open)` | what the app's OPTIONS button opens |
| `placeOf(name)` | the app's place: `off`, `on`, `racing` or `freeroam` |
| `setSwitches(...)` | sets several switches at once |
| `currentMode()` | the HUD this page is, or null |

## The drawer itself

| Call | What it does |
| --- | --- |
| `build(apps)` | builds the drawer |
| `rightClickOn()` | whether the player's right-click switch is on |
| `resetSettings()` | puts the drawer's own settings back to their defaults |

## For tests

`metrics()`, `inZone(x, y)`, `inPanel(x, y)`, `applyLook()`.

## Why it has no stylesheet

The drawer is styled with inline styles.

- The loader reaches the page by overriding a game file. Every file the package adds changes which layouts win that override. See [How it works](../internals/how-it-works.md).
- A `<style>` element made by a script is unproven in this engine.
- An inline `transition` still animates the slide.

## See also

- [The app drawer](the-app-drawer.md)
