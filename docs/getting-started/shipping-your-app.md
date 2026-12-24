# Shipping your app

What to put in the zip, so that a player installs your app the way they installed the loader: drag two folders into `Saved Games\ACE`.

## The zip

```
MyApp-1.0.0.zip
    mods\uiresources\ACEUIAppLoader\myapp\     app.json  myapp.js  myapp.css
    Video\ACEUIAppLoader-myapp.settingspreset   an empty file
```

- **Lay it out as the contents of `Saved Games\ACE`.** The player merges the folders and is done.
- **Both halves must be in it.** The marker is how the loader learns the app is there.
- **The marker must be empty,** 0 bytes. The game reads every file in `Video` as a preset.
- **Leave out what the game does not need:** tests, previews, a README inside the app's folder.

Several apps of yours? See [A pack of apps](a-pack-of-apps.md).

## Before you zip

| Check | Why |
| --- | --- |
| the folder's name has a prefix of your own | two apps with one name overwrite each other; see [Naming your app](naming-your-app.md) |
| `app.json` has a `version` | players and the UI APPS tab show it |
| `app.json` has a `title` | it is your app's name everywhere a player sees it |
| every file your app loads is listed or fetched from `me.base` | a path that works on your machine may not on theirs |
| it works after a fresh start of the game | storage behaves differently from a HUD reload |
| it works with the app switched off and on again | your `detach` is what makes that clean |

## What to tell players

Keep it to what they must do, in this order:

1. Install [ACE UI App Loader](https://github.com/dreasgrech/ACEUIAppLoader) first.
2. Close the game.
3. Drag the folders from the zip into `Saved Games\ACE`, and merge.
4. In the car, open the drawer at the right edge of the screen and switch the app on.

Say which version of the loader your app needs, if it uses something recent. The wiki's [For players](../players/installing-an-app.md) pages cover the rest: link to them.

## Updating

- **Keep the folder's name.** A renamed app is a new app: the player loses their options and its position.
- **Raise the `version`.**
- **A player installs the new zip over the old one.** Do not ask them to delete anything, unless a file must go.

## If your app needs the loader's newer parts

Check before you use them, so that an older loader gives a player less and not an error:

```js
if (ACEUIAppLoader.notify) { me.notify("Lap saved"); }
```

See [Reading which loader is installed](../existing-mods/reading-which-loader-is-installed.md).

## Optional: the loader's release tool

`python tools/release_app.py <folder>` builds exactly this zip, with the marker, after running the app's tests. It needs Python and a copy of the loader's repository.

## See also

- [Trying your app](trying-your-app.md)
- [What we promise](../existing-mods/what-we-promise.md)
