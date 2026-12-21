# uiapps reference

`ACEUIAppLoader.uiapps` is the loader's own section on the UI APPS tab, in Settings > Gameplay. It runs on `settings.html` only. Source: `src/ACEUIAppLoader.uiapps.js`.

## What the section shows

- **APPS**: every app as a one-line row with its switch. Its version and where it runs are shown in the game's hint bar.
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
