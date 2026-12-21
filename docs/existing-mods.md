# Making an existing mod work with the loader

For authors of a UI mod that already works on its own, by replacing the game's HUD page or `cohtml.js`, and who want it to run beside ACE UI App Loader. If you are starting a new app, read [Your first app](getting-started/your-first-app.md) instead: it is shorter.

## Why the two clash

The loader gets into the game by shipping its own copy of two stock files: `uiresources\js\cohtml.js` and `uiresources\hud.html`. A mod that ships its own copy of either is competing for the same file. The game keeps one copy of each, picked by a sort over every package in the `mods` folder, so with both installed one of you loses that file, and which one can change when the player adds an unrelated car mod.

There is no setting that makes two copies of the same file coexist. The way out is for your mod to stop shipping those two files when the loader is there, and to let the loader load your script instead.

## What to change

1. **Ship your script as a loader app.** A folder named after your app, holding `app.json` and your files:

   ```
   Saved Games\ACE\mods\uiresources\ACEUIAppLoader\<name>\app.json
   Saved Games\ACE\mods\uiresources\ACEUIAppLoader\<name>\<name>.js
   Saved Games\ACE\Video\ACEUIAppLoader-<name>.settingspreset      (an empty file)
   ```

   ```json
   { "version": "1.0.0", "title": "My Mod", "scripts": ["mymod.js"] }
   ```

   The empty file in `Video` is how the loader finds the app; without it the folder is never looked at. `pages` in `app.json` lists the pages the app runs on (`["hud.html"]` by default, `["*"]` for every page).

2. **Leave the two stock files out when the loader is installed.** Either of these works; there is no third way:
   - an installer that looks for `Saved Games\ACE\mods\ACEUIAppLoader.kspkg` and installs the variant of your package without `hud.html` and `cohtml.js`. Tell players to run it again if they install the loader later, because your standalone package and the loader then fight over the same two files;
   - two downloads, "standalone" and "for ACE UI App Loader", and one sentence saying which to take.

3. **Start from `mount`.** Wherever your script started itself from your own copy of the HUD page, start from the loader instead:

   ```js
   const me = ACEUIAppLoader.app("mymod");

   const start = function (root) { /* build your UI */ return state; };
   const stop = function (state) { /* remove listeners, timers, elements */ };

   me.mount(start, stop);
   ```

   `start` is called with the element the loader made for your app (`<div id="mymod">` inside the HUD's positioning container); you are free not to use it. Return your state from `start`: `stop` is handed exactly that. With a `stop`, the app drawer and the UI APPS tab can really switch your mod off and on.

4. **Check it.** Run the app test kit over your app folder (below), then look at the game's log (`Saved Games\ACE\Logs`) for your app's `loading` and `loaded` lines.

## Your files can stay in your own package

The app folder does not have to be loose files. The loader asks the game for `uiresources/ACEUIAppLoader/<name>/app.json`, and the game answers from any package in `mods`, so the folder may live inside your own `.kspkg` at `uiresources\ACEUIAppLoader\<name>\`. Only the empty marker file in `Video` has to be outside it. Confirmed in the game on 0.10.2.

A packaged copy wins over a loose copy of the same app. Ship one or the other, not both.

## Do not put your own object under the loader's name

Some mods carry a small loader of their own, for players who do not have this one, and give it the same name so their app's code runs on either: `window.ACEUIAppLoader = { ... }`. Please use another name for it. Anything that asks "is the loader here?" by that name gets your object instead, and before 0.29.1 that included the loader itself: its copy on the HUD page saw the name taken and did not start, so every HUD app of every author was gone.

- **In your own loader:** put it under your own name (`window.MyModLoader`), and let your app pick: `const loader = window.ACEUIAppLoader || window.MyModLoader;`.
- **To tell the real loader from anything else:** `ACEUIAppLoader.BRAND === "dreasgrech/ACEUIAppLoader"` (loader 0.29.1+), or, for any release, `typeof ACEUIAppLoader.VERSION === "string" && ACEUIAppLoader.loader && typeof ACEUIAppLoader.app === "function"`.
- **If your package carries a copy of the loader's files, or your program installs the loader:** see the next section.

From 0.29.1 the loader also keeps the name once it is on the page: an assignment to `window.ACEUIAppLoader` does nothing. In 0.29.1 itself such an assignment throws in a strict script, even `window.ACEUIAppLoader = window.ACEUIAppLoader || stub`; later releases ignore it quietly in every script and say so once in the log. Check before you assign.

From 0.29.1 the loader starts on the HUD over such an object and says so in the log. It cannot help on the menus: there your `cohtml.js` is the only one the game loaded, so the UI APPS tab and menu apps of other authors are missing for as long as your file wins.

## If your mod installs the loader, or carries a copy of it

Both are yours to decide. Some programs put the loader in `mods` for the player so there is nothing to download, and some packages carry a copy of the loader's `cohtml.js` so the game uses the same file whichever package wins. Either way your program now decides which loader the player runs, for every other author's apps too. Four things keep that from going wrong; each one has gone wrong in a released mod.

**Read which loader is there before you touch it.** The package says what it is, in a file of its own that no other mod replaces: `uiresources\ACEUIAppLoaderBuiltIn\loader.js`. Every release since 0.24.0 has these lines, and a test holds the build to them:

```
/* ACEUIAppLoader 0.29.1 -- the library, loaded by our copy of hud.html.      <- the first line of the file: the version
ACEUIAppLoader.builtFor = "0.10.2+release.122";                              <- near the end: the game build it was made for
ACEUIAppLoader.records = 96;                                                 <- near the end: table records per replaced file
```

`python tools/loader_version.py <package or release zip>` prints the three (it needs the ACEGameInternals repo checked out beside this one, for its package reader). To read them in your own program you need your own way of getting that file out of the package; after that it is the three line patterns at the top of the tool.

- **Never put an older loader over a newer one.** Compare versions and install yours only when the one in `mods` is missing or older. "Not the exact package I ship" is the wrong test: it takes away an update the player installed themselves, and with it whatever a newer app needs.
- **The loader is built for one game build.** `builtFor` says which. Do not install one made for another build; the two stock files inside it would be the wrong game's.
- **The normal and the alternate download are the same version.** They differ only in `records`. A player who switched to the alternate did it because the normal one lost the game's lookup on their folder; do not switch them back.

**Notice a changed loader by what is in it, not by its size and file time.** The package is the same size in every release made for one game build. Up to 0.29.1 it also came out of every release zip with the same file time (1980-01-01), so a program watching name, size and time saw no change when the player updated or swapped zips, and went on using its older copy. Later releases give each zip a file time of its own. Those times differ from one another but are not in order, so a different time means another package, not a newer one. The version line above, or a hash of the package, is the dependable test.

**If you carry a copy of the loader's files, build your package again when the loader changes.** Your copy is the version you copied. If the game picks it after the player updated, the old loader runs: the log says "two versions of the loader are installed", and in releases after 0.29.1 a red strip on the HUD tells the player to run your setup again. If you plan your package's records against the other packages in `mods`, plan again as well: the alternate download has a different record count.

**Leave other packages alone.** Only the exact name `ACEUIAppLoader.kspkg` is the loader. A name that merely starts with it is another mod's package: `ACEUIAppLoader-doom.kspkg` is DOOM's sound pack, and deleting it as a "stray copy" removes that mod's sound. A real duplicate (`ACEUIAppLoader (1).kspkg`) is worth telling the player about; whether to delete it is their call.

Do all of it with the game closed, as you would for your own files.

## Useful things the loader gives you

| | |
|---|---|
| `"show"` in `app.json` | where the app is on by default: `"on"`, `"off"`, `"racing"` or `"freeroam"`. A map for Free Roam wants `"freeroam"`; a set-once tool wants `"off"`. The player's own choice is kept afterwards. Loader 0.28.0+ |
| `me.options(open)` | you have your own settings screen: this puts an OPTIONS button on your row in the app drawer and makes a right-click on your panel open it. Loader 0.29.0+ (before that: `ACEUIAppLoader.drawer.registerOpener(name, open)` for the button) |
| `me.widgets(fn)` | the app drawer tints an app's widgets while the pointer is on its row, so players can find them. A panel made with `me.panel` is found by itself; if you draw somewhere else (into the game's map, say), return your elements from `fn`; it is called about once a second while the pointer is on your row, so keep it cheap. Loader 0.29.0+ |
| `me.running()` | is this app up right now. For another app: `ACEUIAppLoader.app("other").running()`. Loader 0.29.0+ |
| `ACEUIAppLoader.ready(fn)` | calls `fn` once every app has had its turn to load: the moment to ask about another app |
| `ACEUIAppLoader.persist.storeLoaded()`, `readStore(key)`, `writeStore(key, value)` | the game's own storage file, which survives restarts. Never write before it has been filled from disk, through `writeStore` or `window.STORAGE` directly: the save then holds only your keys. Check `storeLoaded()` first, or wait with `persist.whenStoreReady(fn)` (loader 0.28.0+) |
| `ACEUIAppLoader.persist.updateStore(key, change)` | changes one key of that storage safely and hands back a promise: it waits until the contents are in, hands `change` a copy of what is stored, refuses a value that would stop every save on the page, and is done when the game has the save. See [`library.md`](library.md#three-places-to-keep-state). Releases after 0.29.1 |
| `ACEUIAppLoader.game.request(name, payload)` | asks the game something and hands back a promise of its answer, with a time limit counted from the call, an `error.code` that says why it failed, and without two of its requests of one name getting each other's answers (a question asked some other way is outside that). `game.send` for commands with no answer, `game.ok(answer)` for the verdict. See [`library.md`](library.md#asking-the-game), and read its warning about payloads first. Releases after 0.29.1 |
| `ACEUIAppLoader.dom.press(element)` | presses one of the game's own controls from code. Elements in this engine have no `click()`; this sends the click event the controls listen for. Releases after 0.29.1 |
| `ACEUIAppLoader.pages` | hooks into the game's menu pages (`pages.after`, `pages.button`), see [`pages.md`](pages.md). Loader 0.28.0+ |

Ask for a feature, not a version: `if (typeof me.running === "function")`, `if (ACEUIAppLoader.pages)`, `if (ACEUIAppLoader.game)`. `ACEUIAppLoader.VERSION` is there when you need the number.

## Two mods that depend on each other

Do not look for another mod's private variable. Ask the loader, once everything has loaded:

```js
ACEUIAppLoader.ready(function () {
    const map = ACEUIAppLoader.app("evonav");

    if (typeof map.running === "function" && map.running()) { /* leave the minimap to it */ }
});
```

`loaded` and `shown()` on the handle do not answer this: `loaded` is true for an app that failed or is switched off, and `shown()` is true for an app that is not installed.

## What this engine does not do

The game's UI is Coherent Gameface, not a browser. Things that work in Chrome and not here, each seen in a released mod:

- `text-transform`: ignored, with a warning in the log every time the rule is applied. Write the text in the case you want.
- `display: inline-block` and `display: inline-flex`: not supported. Use `flex`.
- `:not()` and `:empty` in selectors: not supported; the whole rule is dropped.
- SVG whose shapes are rebuilt every frame has crashed the game. Build it once and move it with `transform`.
- Tooltips (`title`) do not show.

Your CSS is not scoped: prefix your class names with your app's name.

## The test kit

`tools/appkit.py` in this repository checks an app folder for the rules above and for `app.json` mistakes, without the game. Some of its checks are the loader's own house rules (for example, reaching for `window.HUD` or `localStorage` directly instead of through the library): read a failure as a pointer, not a verdict. From a clone of the loader, with your app folder inside a folder of its own:

```python
# test_mymod.py, next to the folder "mymod" that holds app.json
import os, sys, unittest

sys.path.insert(0, r"C:\path\to\ACEUIAppLoader\tools")
from appkit import AppTests

class Tests(AppTests):
    ROOT = os.path.dirname(os.path.abspath(__file__))

if __name__ == "__main__":
    unittest.main()
```

`python tools/check_ingame_log.py` reads the newest game log and says which apps loaded, which did not, and why.

`python tools/check_with.py <your.kspkg>` replays the game's file lookup for a stock install holding the loader's release packages and yours, and says who ends up with each stock file you both replace. It needs the game installed.

## Reading the log

From loader 0.29.0 the log says, once per HUD load, which of the loader's two files reached the page and which scripts on the page belong to neither the game nor the loader:

```
[ACEUIAppLoader] ways in: cohtml.js yes, hud.html no
[ACEUIAppLoader] other scripts on this page: evonav/evonav.js
```

One "no" is not a fault: the loader runs if either file arrives. A script of yours under "other scripts" means your own copy of the HUD page is the one in use, so the player has your standalone package installed beside the loader.

From 0.29.1 two more lines can appear, and both mean another package is interfering:

```
[ACEUIAppLoader] another mod had put its own object under the name ACEUIAppLoader on this page (with: version, persist, scroll, input, app); the loader replaced it. ...
[ACEUIAppLoader] two versions of the loader are installed: this page runs 0.29.0 from another js/cohtml.js, and this package is 0.29.1 (...)
```

The first: a mod's own loader took the name and its `cohtml.js` is the one in use; the loader runs in the car only. The second: some package holds an older copy of the loader's `cohtml.js` and the game picked it. In releases after 0.29.1 the player is told as well: a red strip at the foot of the HUD names both versions and says what to do: when the copy that runs is the older one, to run the other mod's setup again or delete the older package. It goes after 30 seconds or with a click, and is then not shown again in that game session.

## What we promise

- No name in the loader's public interface is removed, renamed or changes type. A test in this repository compares every name of release 0.28.0 against each new build.
- What released apps rely on is pinned by tests (`tests/lib/contract.html`) and changes only with the old behaviour kept working beside the new.
- A small game patch (0.10.1 to 0.10.2) does not need a new version of your mod or of the loader. Say "loader 0.28 or newer" in your readme, not one exact version.
