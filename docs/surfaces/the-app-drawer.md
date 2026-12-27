# The app drawer

Every app shows up in the app drawer: a panel that lives off one edge of the screen and slides in when the pointer comes near that edge.

![The app drawer open on the right edge of the HUD: a row and a switch for each app, and DEVELOPER APPS at its foot](../images/drawer-open.jpg)

## What is in it

- **A row per app**, installed or bundled with the loader. Each row is a switch that shows or hides that app.
- **The choice is kept** across the HUD reload on Escape and resume, and across a game restart.
- **An app that failed to load still gets a row**, saying why. It does not vanish silently.
- **An OPTIONS button** on a row opens that app's options window.
- **A DEVELOPER APPS switch** at the foot. From loader 0.31.0 (not released yet) the switch is "Show developer apps" in the drawer's options, and the tools are listed under a title of their own, always the last.
- **The game's own widgets under GAME WIDGETS**, from loader 0.31.0 (not released yet). See [The game's widgets in the drawer](the-games-widgets-in-the-drawer.md).
- **A pack's apps under the pack's title**, from loader 0.31.0 (not released yet). A click on the title folds them away. The apps of no pack stay first.

The drawer is part of the loader, not an app, because the loader is the only thing that knows what is installed.

## Only on the HUD

The drawer is built on the HUD, never on a menu page, and it lists only the apps that run on the HUD.

In the menus the same switches are on the **UI APPS** tab in Settings > Gameplay. See [Changing the game's menus](../menus/changing-the-games-menus.md).

## Let the drawer really stop your app

Hand `mount` both halves of the lifecycle:

```js
ACEUIAppLoader.app("telemetry").mount(ACEUITelemetry.attach, ACEUITelemetry.detach);
```

- **With a `detach`**, switching the app off stops it through that function. An app switched off at startup is never attached at all.
- **Without one**, the app is only hidden. A hidden app keeps its key handlers, its frame loop and its sounds.

## The OPTIONS button

Declaring settings puts the button on your row; most apps need nothing more. See [An options window for your app](an-options-window-for-your-app.md).

An app with a screen of its own gives the loader what to open:

```js
me.options(function () { myWindow.open(); });
```

A right-click on the app's panel then calls it too. `ACEUIAppLoader.drawer.registerOpener(name, open)` is the older call and still works.

If the opener throws, the failure is logged and the rest of the drawer keeps working.

## DEVELOPER APPS

An app whose `app.json` says `"developer": true` is listed only while this switch is on. It is off by default. The profiler, the dev console and the capabilities probe ship with the loader as developer apps.

- **It is a master switch, not a filter.** An app it hides is stopped as well.
- **A hidden developer app cannot be brought back** by its own hotkey or by `app().show(true)`. Both say so in the log.
- **Each app's own switch is left untouched**, so they come back as they were.

An app on the screen with no row to switch it off again is exactly what this prevents.

## See also

- [The app drawer's own options](the-app-drawers-own-options.md)
- [How the drawer opens](how-the-drawer-opens.md)
- [Highlighting your app from the drawer](highlighting-your-app-from-the-drawer.md)
- [Apps on the racing and free roam HUDs](apps-on-the-racing-and-free-roam-huds.md)
- [drawer reference](drawer-reference.md)
