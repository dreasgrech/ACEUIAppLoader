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

| Call | What it does |
| --- | --- |
| `fill(body, ctx, entries)` | draws the section |
| `register()` | adds the section to the tab |
| `noteOf(entry)` | an app's version and where it runs, as text |

## See also

- [Changing the game's menus](../menus/changing-the-games-menus.md)
- [The library at a glance](the-library-at-a-glance.md)
