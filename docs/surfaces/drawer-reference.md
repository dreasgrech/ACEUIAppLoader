# drawer reference

`ACEUIAppLoader.drawer` is the app drawer: the list at the screen edge where the player switches apps on and off. Source: `src/ACEUIAppLoader.drawer.js`.

Most apps never call it. The app handle covers the common needs: `me.show(on)`, `me.shown()` and `me.options(open)`. Start with [The app drawer](the-app-drawer.md).

## An app's switch

| Call | What it does |
| --- | --- |
| `isVisible(name)` | whether an app shows here and now: its switch, the developer switch and the HUD all counted |
| `switchOf(name)` | the app's own switch alone, on or off |
| `placeOf(name)` | where it shows: `"off"`, `"on"`, `"racing"` or `"freeroam"` |
| `setVisible(name, on)` | switches an app on or off; returns whether it shows afterwards |
| `toggleApp(name)` | flips an app's switch |
| `setSwitches(apps, developer)` | sets several at once and writes them once: names to `true`, `false` or a place |
| `currentMode()` | the HUD this page is, `"racing"` or `"freeroam"`; `null` off the HUD, or before the game has said |
| `registerOpener(name, open)` | what the OPTIONS button on an app's row opens. `me.options(open)` is the newer call |

`setVisible` does not always give what was asked: a developer app stays hidden while the developer switch is off.

## Developer apps

| Call | What it does |
| --- | --- |
| `isDeveloper(name)` | whether an app calls itself a developer tool |
| `developerShown()` | whether the DEVELOPER APPS switch is on |
| `setDeveloper(on)`, `toggleDeveloper()` | sets or flips that switch; an app it hides is stopped as well |

## The drawer itself

| Call | What it does |
| --- | --- |
| `open()`, `close()`, `toggle()` | opens or closes the drawer |
| `setPinned(on)`, `isPinned()` | keeps it open, and whether it is kept open |
| `rightClickOn()` | whether the player has left right-click to open options on |
| `raiseGameOn()` | whether the game's own apps come to the front when pressed; from loader 0.32.0 (not released yet) |
| `resetSettings()` | puts the drawer's own options back to their defaults |

## Values

| Name | What it is |
| --- | --- |
| `PLACES` | the four places: `"off"`, `"on"`, `"racing"`, `"freeroam"`, always in this order |
| `PLACE_OFF`, `PLACE_ON` | `"off"` and `"on"` |
| `MODE_RACING`, `MODE_FREEROAM` | `"racing"` and `"freeroam"` |
| `MENU_PAGES` | the game's pages that are menus |
| `DRAWER_APP` | the name the drawer's own options are kept under |

## For the loader and its tests

`build`, `belongsOn`, `rowsFor`, `rootOf`, `refreshAll`, `applyStored`, `adoptHudStore`, `adoptGameStore`, `storedSwitches`, `syncUpdateBar`, `readOptions`, `applyLook`, `metrics`, `pxPerRem`, `inZone`, `inPanel`, `triggerNow`, `paneOpen`, `pointAt`, `highlighted`, `state`, `SPECS`, `DEFAULTS`, the timing values and the storage keys. An app has no need of them.

## A simple example

Say where the app shows, and on which HUD it is running.

```js
const drawer = ACEUIAppLoader.drawer;

const describe = function () {
    const mode = drawer.currentMode();          // "racing", "freeroam", or null off the HUD

    return me.name + " is " + (drawer.isVisible(me.name) ? "shown" : "hidden")
        + "; its place is " + drawer.placeOf(me.name)
        + (mode ? "; this is the " + mode + " HUD" : "");
};
```

## An advanced example

An app that behaves differently on each HUD, brings a companion app up, shows the player where the switches are, and respects their right-click choice.

```js
const drawer = ACEUIAppLoader.drawer;

// racing and free roam are two HUDs: do what suits each
const setUp = function () {
    const mode = drawer.currentMode();

    if (mode === drawer.MODE_FREEROAM) { showNavigation(); }

    if (mode === drawer.MODE_RACING) { showLapTimes(); }
};

// switch another app on; false when it stays hidden all the same
const bringUp = function (name) {
    if (drawer.isDeveloper(name) && !drawer.developerShown()) { return false; }     // behind the developer switch

    return drawer.setVisible(name, true);
};

// a first-run tip: open the drawer and keep it open while the player reads
const showTip = function () {
    drawer.open();
    drawer.setPinned(true);
};
const endTip = function () {
    drawer.setPinned(false);
    drawer.close();
};

// a right-click of your own handling: only where the player has left that on
const onRightClick = function () {
    if (!drawer.rightClickOn()) { return false; }

    openMyScreen();

    return true;
};
```

## Why it has no stylesheet

The drawer is styled with inline styles.

- The loader reaches the page by overriding a game file. Every file the package adds changes which layouts win that override. See [How it works](../internals/how-it-works.md).
- A `<style>` element made by a script is unproven in this engine.
- An inline `transition` still animates the slide.

## See also

- [The app drawer](the-app-drawer.md)
- [Names on the drawer's parts](names-on-the-drawers-parts.md)
- [Apps on the racing and free roam HUDs](apps-on-the-racing-and-free-roam-huds.md)
- [The app handle](../getting-started/the-app-handle.md)
