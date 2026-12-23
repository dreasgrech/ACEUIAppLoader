# A pack of apps

One marker file for several apps, where each app used to need its own.

> ⚠️ **A pack only works on loader 0.30.0 or newer.**
>
> A player on an older loader sees **none** of a pack's apps: no panels, no rows, nothing.
>
> ✅ **For now, ship both:** the pack, and one marker per app as before. Then every player gets your apps, whichever loader they have.

## Ship both for now (recommended)

Keep everything you ship today, and add the pack's folder and its marker:

```
mods\uiresources\ACEUIAppLoader\
    ringmate\            app.json                 new: the pack
    ringmate-laps\       app.json  app.js  app.css
    ringmate-tyres\      app.json  app.js  app.css
Video\
    ACEUIAppLoader-ringmate.settingspreset        new: the pack's marker
    ACEUIAppLoader-ringmate-laps.settingspreset   kept, for older loaders
    ACEUIAppLoader-ringmate-tyres.settingspreset  kept, for older loaders
```

The pack's `app.json`:

```json
{ "title": "RingMate", "apps": ["ringmate-laps", "ringmate-tyres"], "pages": ["none"] }
```

| The player has | What happens |
| --- | --- |
| loader 0.30.0 or newer | each app loads once; the pack's `pages` is ignored |
| an older loader | the per-app markers load the apps, as they always did |

On an older loader, `"pages": ["none"]` keeps the pack's folder from showing as an empty app in the car. One trace remains there: a line for the pack on the UI APPS tab, with a switch that does nothing.

## The pack alone

Drop the per-app markers only when you are ready to require loader 0.30.0. Say so plainly where players download your pack.

```
Video\
    ACEUIAppLoader-ringmate.settingspreset        the only marker
```

```json
{ "title": "RingMate", "apps": ["ringmate-laps", "ringmate-tyres"] }
```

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
- **`apps` must be a list.** Anything else, and the folder is an app as before; the log says so.
- **Read the packs found** from `ACEUIAppLoader.loader.packs`, and an app's pack from its entry's `pack`.

## See also

- [The app.json file](app-json.md)
- [Naming your app](naming-your-app.md)
- [Your first app](your-first-app.md)
