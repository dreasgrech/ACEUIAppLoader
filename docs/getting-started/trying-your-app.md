# Trying your app

How to see a change in the game quickly, and how to find out what went wrong when you do not.

## The loop

1. Change a file.
2. Copy the changed file into `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\<your app>\`.
3. In the car, press Escape and resume. The HUD page is loaded again, with your new file.

There is no need to restart the game for a change to an app's own files.

A change to `app.json`, or a new file, is picked up the same way.

## When nothing shows

Work down this list.

1. **Is it in the drawer?** If not, the loader did not find it: check the marker file in `Video` is there and is empty.
2. **Does its row give a reason?** An app that could not load says why, in the drawer and on the UI APPS tab. From loader 0.31.0 (not released yet) that includes a script that stopped with an error.
3. **Is there an error?** Open [the Dev Console](../tools/the-dev-console.md). An error in your script is there in red, with the line.
4. **Is it on the page but invisible?** In the console, type `document.getElementById("myapp").getBoundingClientRect()`. A size of zero means your stylesheet gave it none.

## Reading the log

Everything the page logs goes to the newest file in `Saved Games\ACE\Logs`. Search it for your app's title.

```
[ACEUIAppLoader] app myapp 0.1.0: loading 1 script(s), 1 stylesheet(s)
[myapp] script loaded, version 0.1.0, library 0.30.0, page hud.html
[ACEUIAppLoader] app myapp loaded
```

`me.log("...")` writes a line under your app's title. See [Reading the log](../existing-mods/reading-the-log.md).

## Things that work in a browser and not here

The game's engine is not a browser. Before you spend an evening on a layout:

- **Read [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md).** It is a short list, and each item cost somebody a release.
- **Try it in the console first.** One line tells you whether a call exists.

## Trying it on every HUD

An app that runs in the car runs on two HUDs: racing and free roam. Try both. See [Apps on the racing and free roam HUDs](../surfaces/apps-on-the-racing-and-free-roam-huds.md).

Then try it with the controls a player uses: drag it, right-click it, switch it off and on in the drawer, pause and resume.

## Optional: the loader's tools

These need Python and a copy of the loader's repository. None is required.

| Tool | What it does |
| --- | --- |
| `tools/install_app.py <folder>` | copies your app into the game and makes the marker |
| `tools/new_app.py <name>` | writes a starting app with a preview page and a test file |
| `tools/appkit.py` | checks an app's files for the engine's limits, without the game |
| `tools/check_ingame_log.py` | reads the newest log and says what loaded |

See [Testing your mod](../existing-mods/testing-your-mod.md).

## See also

- [When your app misbehaves](when-your-app-misbehaves.md): it shows, and something is wrong
- [Your first app](your-first-app.md)
- [Shipping your app](shipping-your-app.md)
