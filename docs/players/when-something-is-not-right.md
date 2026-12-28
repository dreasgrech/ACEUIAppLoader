# When something is not right

Find what you see, and do what is under it.

## After a game update: the HUD is blank or wrong, or a red strip appears

The loader carries two of the game's own files, from the version it was built for.

1. Delete `mods\ACEUIAppLoader.kspkg`.
2. Start the game once, to see it is back to normal.
3. Install the [release built for the new version](https://github.com/dreasgrech/ACEUIAppLoader/releases/latest).

Whenever the game misbehaves right after an update, removing that file is the first thing to try. A small game patch needs nothing.

## The drawer does not appear

Open the newest file in `%USERPROFILE%\Saved Games\ACE\Logs` and search it for `ACEUIAppLoader`.

**No lines at all:** the game never used the loader's file.

- **The game updated.** See above.
- **The file is in the wrong place.** It must be exactly `Saved Games\ACE\mods\ACEUIAppLoader.kspkg`.
- **There are two copies.** Keep exactly one file whose name starts with `ACEUIAppLoader` in `mods`.
- **Another mod won.** Delete the file and install the `-alternate` zip the same way.

**Lines found:** the loader ran. Read on.

## The drawer works but Settings has no UI APPS tab

The loader got into the car but not into the menus: the game used its own copy of one of the loader's two files. Another mod, or a tool that changes the game's files, moved the order. Delete `mods\ACEUIAppLoader.kspkg` and install the `-alternate` zip.

## The drawer is there but will not open

- Check the HUD is not hidden.
- Check no mouse button is held.
- If you set it to open with a key only, check a key is set.
- If you changed its options, open it with its key and press "Reset to defaults" in its OPTIONS.

Reinstalling the loader does not reset the drawer's options. They are kept in the game's own settings file.

## An app is not in the drawer

- **Look on the UI APPS tab** in Settings > Gameplay. An app that could not load is listed with the reason.
- **Check both pieces are installed:** the app's folder and its empty file in `Video`.
- **The empty file must be 0 bytes.**
- **It may be for the other HUD.** An app set to RACING ONLY is not shown in free roam.

## A notification says one app has replaced another

From loader 0.31.0 (not released yet), the loader tells you when this happens.

Two apps by different authors used the same folder name, and you installed the second over the first. The second one now runs, with the first one's saved options.

If you wanted the first, install it again. They cannot both be installed.

## Typing drives the car, or the pause menu will not open

An app took the keyboard and did not give it back. Press Escape, or click outside the app. Switching to another window and back also frees it.

## Anything else

Open an [issue](https://github.com/dreasgrech/ACEUIAppLoader/issues) and say what you saw. Attach the newest file from `Saved Games\ACE\Logs`: it usually answers the question.

## See also

- [Installing the loader](installing-the-loader.md)
- [Updating and removing](updating-and-removing.md)
