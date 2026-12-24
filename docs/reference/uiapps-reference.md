# uiapps reference

`ACEUIAppLoader.uiapps` is the loader's own section on the UI APPS tab, in Settings > Gameplay. It runs on `settings.html` only. Source: `src/ACEUIAppLoader.uiapps.js`.

## What the section shows

- **APPS**: every app as a one-line row. One that runs in the car has four places (OFF, ON, RACING ONLY, FREE ROAM ONLY); a menu-only app has Off and On. What the value does, and the version, show in the game's hint bar.
- **A pack's apps** stand together under the pack's title. From loader 0.31.0 (not released yet).
- **DEVELOPER APPS**: a heading with the developer switch.
- **The reason** for an app that did not load.
- **The loader's version**, at the foot.

Apply calls `drawer.setSwitches`. Cancel puts the sliders back.

## Calls

The loader uses these to draw its section. An app can use them to say the same things about apps elsewhere.

| Call | What it does |
| --- | --- |
| `noteOf(entry)` | an app's version and where it runs: `"Version 1.2.0, runs in the car"` |
| `whereText(info)` | where an app runs, from its `app.json`: `"in the car"`, `"in the menus"`, `"in the car and the menus"`, `"on every page"` |
| `inTheCar(info)` | whether an app runs in the car, and so has a place and not just Off and On |
| `hintOf(entry, place)` | the hint bar's line for an app at a value |
| `grouped(entries, packs)` | the apps as the tab lists them: loose apps, then each pack's. Loader 0.31.0 (not released yet) |
| `behind()` | whether the game has been updated since this loader was built |
| `behindText()` | the line that says so |
| `infoText()` | the loader's version line |
| `fill(body, ctx, entries, packs)` | draws the section into an element |
| `register()` | adds the section to the tab |

| Value | What it is |
| --- | --- |
| `PLACE_LABELS` | what the slider shows for each place: `off`, `on`, `racing`, `freeroam` |
| `PLACE_HINTS` | what each place means, for the hint bar |
| `PROBLEMS` | what to say of an app that did not load, by its status: `missing`, `invalid`, `failed` |
| `TITLE`, `DEV_TITLE`, `LOADER_TITLE` | the section's three headings |
| `INTRO_TEXT` | the sentence under the first heading |
| `SETTINGS_PAGE` | the page the tab is on: `"settings.html"` |

An `entry` is one of the loader's records of an app: `{ name, info, status }`, as `ACEUIAppLoader.ready` hands them over. `info` is the app's `app.json`.

## A simple example

Say in the log what is installed and where each app runs.

```js
ACEUIAppLoader.ready(function (apps) {
    apps.forEach(function (entry) {
        me.log(entry.name + ": " + ACEUIAppLoader.uiapps.noteOf(entry));
    });
});
```

## An advanced example

The same list the tab shows, drawn in a panel of your own: packs under their titles, each app with its place, and a reason for one that did not load. It uses `grouped`, so it needs loader 0.31.0 (not released yet).

```js
const uiapps = ACEUIAppLoader.uiapps;
const drawer = ACEUIAppLoader.drawer;

ACEUIAppLoader.ready(function (apps) {
    const players = apps.filter(function (entry) { return !(entry.info && entry.info.developer); });

    uiapps.grouped(players, ACEUIAppLoader.loader.packs).forEach(function (group) {
        if (group.title) { addHeading(group.title.toUpperCase()); }

        group.entries.forEach(function (entry) {
            const title = (entry.info && entry.info.title) || entry.name;
            const problem = uiapps.PROBLEMS[entry.status];          // why it did not load, if it did not
            let state = "";

            if (problem) {
                state = problem;
            } else if (uiapps.inTheCar(entry.info)) {
                state = uiapps.PLACE_LABELS[drawer.placeOf(entry.name)];        // "ON", "RACING ONLY" ...
            } else {
                state = drawer.switchOf(entry.name) ? "ON" : "OFF";
            }

            addRow(title, state, problem ? "" : uiapps.whereText(entry.info));
        });
    });

    if (uiapps.behind()) { addHeading(uiapps.behindText()); }
});
```

## See also

- [Changing the game's menus](../menus/changing-the-games-menus.md)
- [The library at a glance](the-library-at-a-glance.md)
