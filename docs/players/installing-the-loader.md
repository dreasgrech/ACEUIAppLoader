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
- **The other zip, `-alternate`, is the same loader** packed another way. It is for the rare install where the first one is not picked up.
- **Each release is built for one version of the game.** After a big game update, come back for the matching release.

## See also

- [Installing an app](installing-an-app.md)
- [Is it safe?](updating-and-removing.md#is-it-safe)
