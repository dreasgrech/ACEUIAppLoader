# A pack of apps

One marker file for several apps, where each app used to need its own.

> ⚠️ **A pack only works on loader 0.30.0 or newer.**
>
> A player on an older loader sees **none** of a pack's apps: no panels, no rows, nothing.
>
> ✅ **For now, ship both:** the pack, and one marker per app as before. Then every player gets your apps, whichever loader they have.

## The three layouts

The same two apps, shipped three ways. The app folders never change: only the pack's folder and the markers do.

The example is [RingMate](https://github.com/Kwaarckmoon/RingMate) by Kwaarckmoon, a real pack of apps for the loader.

### 1. No pack

```
mods\uiresources\ACEUIAppLoader\
    ringmate-laps\       app.json  app.js  app.css
    ringmate-tyres\      app.json  app.js  app.css
Video\
    ACEUIAppLoader-ringmate-laps.settingspreset
    ACEUIAppLoader-ringmate-tyres.settingspreset
```

- **Markers:** one per app.
- **Works on:** every loader.

### 2. The pack alone

```
mods\uiresources\ACEUIAppLoader\
    ringmate\            app.json                 the pack
    ringmate-laps\       app.json  app.js  app.css
    ringmate-tyres\      app.json  app.js  app.css
Video\
    ACEUIAppLoader-ringmate.settingspreset        the only marker
```

- **Markers:** one for the whole pack.
- **Works on:** loader 0.30.0 or newer. On an older loader, none of the apps appear.

### 3. Both (recommended for now)

```
mods\uiresources\ACEUIAppLoader\
    ringmate\            app.json                 the pack
    ringmate-laps\       app.json  app.js  app.css
    ringmate-tyres\      app.json  app.js  app.css
Video\
    ACEUIAppLoader-ringmate.settingspreset        the pack's marker
    ACEUIAppLoader-ringmate-laps.settingspreset   kept, for older loaders
    ACEUIAppLoader-ringmate-tyres.settingspreset  kept, for older loaders
```

- **Markers:** one for the pack, and one per app.
- **Works on:** every loader. Each app loads once.

## The pack's app.json

The pack's folder holds one file:

```json
{ "title": "RingMate", "apps": ["ringmate-laps", "ringmate-tyres"], "pages": ["none"] }
```

- **`apps`** lists the app folders, which sit beside the pack's folder.
- **`"pages": ["none"]`** is for layout 3. It keeps the pack's folder from showing as an empty app in the car on an older loader. Loader 0.30.0 ignores it.

On an older loader one trace remains: a line for the pack on the UI APPS tab, with a switch that does nothing.

## When to drop the per-app markers

Move from layout 3 to layout 2 only when you are ready to require loader 0.30.0. Say so plainly where players download your pack.

## What changes for your apps

Nothing. Each app keeps its own folder, its own `app.json` and its name, so players keep their saved positions and options.

- Every listed app loads as if it had a marker of its own.
- Each app has its own row and switch. The pack has none.

## Rules

- **A pack is not an app.** Nothing in its own folder is loaded.
- **Apps load at the pack's place, in the order listed.** The pack's place is where its name sorts among the markers.
- **An app is loaded once.** One with a marker of its own, or in two packs, is not loaded twice.
- **At most 32 apps in a pack.**
- **A pack cannot list a pack**, or itself.
- **Names follow the usual rule** and cannot end in a dot. See [Naming your app](naming-your-app.md).

A name that breaks a rule is left out, with a line in the log. The rest of the pack still loads.

## Good to know

- **Uninstalling means deleting the folders.** A pack loads any listed app whose folder is still there.
- **Only `apps` and `title` are read** in a pack file. Other keys are ignored, and may get a meaning later.
- **From loader 0.31.0, `author` is read too.** It counts for every listed app that names no author of its own. See [When an app takes over a name](when-an-app-takes-over-a-name.md).
- **`apps` must be a list.** Anything else, and the folder is an app as before; the log says so.
- **Read the packs found** from `ACEUIAppLoader.loader.packs`, and an app's pack from its entry's `pack`.

## See also

- [The app.json file](app-json.md)
- [Naming your app](naming-your-app.md)
- [Your first app](your-first-app.md)
