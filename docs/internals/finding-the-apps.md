# Finding the apps

How the loader learns which apps are installed, and where their files live.

## A page cannot list folders

So the loader borrows a list the game makes: the video settings presets in `Saved Games\ACE\Video\*.settingspreset`.

1. On every page, the loader sends the game's own `SettingsRequestVideoPresetList`.
2. It keeps the answers beginning `ACEUIAppLoader-`.
3. The rest of each name is an installed app, or [a pack of apps](../getting-started/a-pack-of-apps.md).
4. It reads that app's `ACEUIAppLoader/<name>/app.json`, and adds its stylesheets and scripts, in order, on the pages the app asked for.

So an app is two things: a folder and a marker file. There is no registration step. A pack is one marker for several folders.

## The marker must stay empty

The game reads every listed file before naming it. An empty file is a valid default.

## The game's own presets menu

The game shows the same list in its video presets menu. So the loader wraps `engine.on`, and hands the game's handlers a copy of the answer with the markers removed.

## When there is no answer

The game's answer is the only source of app names. Without an engine, or without an answer in time, the loader says why and loads no installed apps. Its own bundled tools still load: they need no marker.

## Two folders, on purpose

| Kind of app | Where it lives |
| --- | --- |
| bundled with the loader | inside the package, at `uiresources\ACEUIAppLoaderBuiltIn\<name>\` |
| installed | loose, at `mods\uiresources\ACEUIAppLoader\<name>\` |

They must differ, because loose files never beat packed files.

- A bundled app at the installed apps' path could never be overridden, and `install_app.py` would silently stop working on it.
- Kept apart, an installed app of the same name wins over the bundled copy.

So working on a bundled app is still: install, reload, look.

## New paths always resolve

Those app files are new paths, which always resolve. Only the two ways into the page are overrides.

## See also

- [How it works](how-it-works.md)
- [Rules that cost a launch to learn](rules-that-cost-a-launch-to-learn.md)
