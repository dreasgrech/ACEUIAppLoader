# Installing the loader

The loader is one file. It adds an app drawer to the car and a UI APPS tab to the game's settings, and it is what every UI app needs.

There is no installer and nothing to run.

## 1. Download it

Get the zip from the [latest release](https://github.com/dreasgrech/ACEUIAppLoader/releases/latest). Take the one **without** `-alternate` in its name.

## 2. Open your game's folder

Close the game. Press Win + R, paste this, and press Enter:

```
%USERPROFILE%\Saved Games\ACE
```

![The Run box with the folder's path typed in](https://github.com/user-attachments/assets/3ded7537-4eb9-4c01-8fd2-ed1339e90814)

## 3. Drag the `mods` folder in

The zip holds one folder, `mods`. Drag it into the window you just opened. If Windows asks, choose to **merge**.

![The mods folder dragged from the zip into the Saved Games ACE folder](https://github.com/user-attachments/assets/9d9efbc3-9731-4a40-bd18-7df5fa1dab4a)

You now have `mods\ACEUIAppLoader.kspkg`. That is the loader.

## 4. Check it works

Start the game and load into a car. Move the mouse to the right edge of the screen: the app drawer slides in.

Nothing there? See [When something is not right](when-something-is-not-right.md).

## Good to know

- **Do not use Windows' "Extract All".** It makes an extra folder named after the zip. Drag the `mods` folder itself.
- **Each release is built for one version of the game.** After a big game update, come back for the matching release.
- **Apps go in the same way.** The loader makes `mods\uiresources\ACEUIAppLoader`, which is where they live.

## The two downloads

Every release has two zips. Almost everyone wants the first.

The loader works by giving the game a replacement for two of its own files. The game gathers the files of every mod into one list, and where two offer the same file, the order of the list decides.

With many other mods installed, once in a few thousand combinations the game's own file lands ahead of the loader's.

A tool that changes the game's own files changes that order too, and more often. In our tests the loader still ran, but in some cases only in the car: the UI APPS tab and the apps for the menus were missing.

The `-alternate` zip is the same loader, packed so that it sorts differently. In testing over eight thousand mod folders, the two never both lost in the same folder.

1. Install the normal zip.
2. If the drawer never appears, and the newest log in `Saved Games\ACE\Logs` has no `ACEUIAppLoader` lines, delete `mods\ACEUIAppLoader.kspkg` and install the alternate zip the same way.
3. If the drawer works in the car but Settings has no UI APPS tab, do the same: the alternate zip.
4. If the drawer disappears again after you install another mod, swap back.

Apps, options and everything else work the same with either.

## See also

- [Installing an app](installing-an-app.md)
- [Is it safe?](updating-and-removing.md#is-it-safe)
