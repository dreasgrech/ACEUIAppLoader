# A pack of apps

One marker file for several apps.

**Needs loader 0.30.0 or newer.** On an older loader a pack loads none of its apps: see [Moving from one marker per app](#moving-from-one-marker-per-app).

```
mods\uiresources\ACEUIAppLoader\
    ringmate\            app.json                 the pack
    ringmate-laps\       app.json  app.js  app.css
    ringmate-tyres\      app.json  app.js  app.css
Video\
    ACEUIAppLoader-ringmate.settingspreset        the only marker
```

The pack's `app.json` lists the apps:

```json
{ "title": "RingMate", "apps": ["ringmate-laps", "ringmate-tyres"] }
```

Each app keeps its own folder and its own `app.json`, exactly as before. Nothing about an app changes when it joins a pack.

## What the player gets

- Every listed app, as if each had a marker of its own.
- A row and a switch for each app. The pack has none.
- Their saved positions and options, because the apps' names are the same.

## Rules

- **A pack is not an app.** Nothing in its own folder is loaded.
- **Apps load at the pack's place, in the order listed.** The pack's place is where its name sorts among the markers.
- **An app is loaded once.** One with a marker of its own, or in two packs, is not loaded twice.
- **At most 32 apps in a pack.**
- **A pack cannot list a pack**, or itself.
- **Names follow the usual rule** and cannot end in a dot. See [Naming your app](naming-your-app.md).

A name that breaks a rule is left out, with a line in the log. The rest of the pack still loads.

## Moving from one marker per app

Players on a loader that does not know packs see nothing of your apps from a pack alone. To cover both, ship the pack and keep the old markers for a while:

```json
{ "title": "RingMate", "apps": ["ringmate-laps", "ringmate-tyres"], "pages": ["none"] }
```

- **A loader that knows packs** loads each app once and ignores `pages` in a pack file.
- **An older loader** uses the per-app markers. With `pages` naming no real page, the pack shows nothing in the car.
- **One trace remains on older loaders:** a line for the pack on the UI APPS tab, with a switch that does nothing.

## Good to know

- **Uninstalling means deleting the folders.** A pack loads any listed app whose folder is still there.
- **Only `apps` and `title` are read** in a pack file. Other keys are ignored, and may get a meaning later.
- **`apps` must be a list.** Anything else, and the folder is an app as before; the log says so.
- **Read the packs found** from `ACEUIAppLoader.loader.packs`, and an app's pack from its entry's `pack`.

## See also

- [The app.json file](app-json.md)
- [Naming your app](naming-your-app.md)
- [Your first app](your-first-app.md)
