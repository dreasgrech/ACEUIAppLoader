# Updating and removing

How to move to a new version of the loader or of an app, what to do when the game updates, and how to take either out again.

## Updating the loader

Install the new release over the old one: drag its `mods` folder into `Saved Games\ACE` and let Windows replace the file.

Your apps, their positions and their options are kept.

## Updating an app

The same: unzip the new version over the old one. Options and positions are kept, unless the app's author says otherwise.

## After the game updates

- **A small patch:** nothing to do.
- **A bigger update:** get the loader's release for the new game version. Until then, delete `mods\ACEUIAppLoader.kspkg` if the HUD looks wrong.

The loader says so itself with a red strip at the top of the screen after a bigger update. You can switch that off: "Game update warning", on the UI APPS tab.

## Removing an app

Delete two things:

- its folder in `mods\uiresources\ACEUIAppLoader\`;
- its empty file in `Video`, named `ACEUIAppLoader-<name>.settingspreset`.

## Removing the loader

Delete `mods\ACEUIAppLoader.kspkg`. That is the whole of it: nothing runs, so there is nothing to undo.

What stays behind is a few small records in the game's own settings file: which apps were on, and where you put them. The game ignores them.

## Is it safe?

| | |
| --- | --- |
| **Nothing runs** | no program, no installer, nothing in the background. It is a file the game reads |
| **Your game folder is untouched** | everything lives in `Saved Games`, beside your settings and setups |
| **It does not go online** | no account, no telemetry, no update check |
| **It works in multiplayer** | it changes only what you see on your own screen |
| **It is not a cheat** | it changes the interface, and nothing about how the car drives |
| **You can read all of it** | every line is in the repository |

An app is another author's code. Install apps from authors you trust.

## See also

- [Installing the loader](installing-the-loader.md)
- [When something is not right](when-something-is-not-right.md)
