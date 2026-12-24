# Installing an app

Every app installs the same way as the loader: unzip it into the game's folder.

## Steps

1. Close the game.
2. Press Win + R, paste `%USERPROFILE%\Saved Games\ACE`, and press Enter.
3. Drag the folders out of the app's zip into that window. If Windows asks, choose to **merge**.
4. Start the game.

Follow the app's own instructions where they say more.

## What an app puts where

| Where | What |
| --- | --- |
| `mods\uiresources\ACEUIAppLoader\<name>\` | the app's own folder |
| `Video\ACEUIAppLoader-<name>.settingspreset` | an empty file that tells the loader the app is there |

Both are needed. An app with only one of them does not appear.

A set of apps by one author may come as a pack: several app folders, and one empty file for all of them.

## Where to find it

- **In the car:** in the app drawer, at the right edge of the screen.
- **In the menus:** in Settings > Gameplay > UI APPS.

See [Using your apps](using-your-apps.md).

## The app does not appear

- **Check both pieces are there:** the folder and the empty file.
- **The empty file must stay empty**, 0 bytes. The game reads every file in `Video` as a preset.
- **Check for an extra folder.** Windows' "Extract All" puts everything inside a folder named after the zip.
- **Look on the UI APPS tab.** An app that could not load is listed there with the reason.

More in [When something is not right](when-something-is-not-right.md).

## See also

- [Installing the loader](installing-the-loader.md)
- [Updating and removing](updating-and-removing.md)
