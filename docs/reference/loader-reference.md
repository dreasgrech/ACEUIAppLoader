# loader reference

`ACEUIAppLoader.loader` finds, loads and starts apps. Source: `src/ACEUIAppLoader.loader.js`.

## What it does

- **Finds the installed apps** through the game's video preset list, and adds the apps bundled in the package.
- **Hides the apps' marker files** from the game's own presets menu, by wrapping `engine.on`.
- **Creates each app's root element** and loads its scripts and stylesheets.

## Calls

| Call | What it does |
| --- | --- |
| `app(name)` | the app handle |
| `isDeveloper(name)` | whether an app is a developer tool |
| `skippedHere(name, page)` | whether an app is switched off and so not loaded on a menu page |

## Shortcuts on `ACEUIAppLoader`

| Shortcut | What it is |
| --- | --- |
| `ACEUIAppLoader.app` | `loader.app` |
| `ACEUIAppLoader.ready(cb)` | calls `cb` once every app has loaded |
| `ACEUIAppLoader.apps` | the apps the loader knows |
| `ACEUIAppLoader.addScript`, `.addStylesheet` | load a file |
| `ACEUIAppLoader.ROOT` | the folder installed apps are loaded from |

## On the game's menu pages

An app that is switched off is not loaded there at all. Its status is `switched-off`.

The loader first waits up to `SWITCH_WAIT_MS` for the game's storage to fill, since that is where the switches are kept after a restart.

## See also

- [The app handle](../getting-started/the-app-handle.md)
- [The library at a glance](the-library-at-a-glance.md)
