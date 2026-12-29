# Reading the log

What the loader writes to the game's log about other mods, and what each line means. The log is in `Saved Games\ACE\Logs`.

## Which of the loader's files arrived

From loader 0.29.0, once per HUD load:

```
[ACEUIAppLoader] ways in: cohtml.js yes, hud.html no
[ACEUIAppLoader] other scripts on this page: evonav/evonav.js
```

- **One "no" is not a fault.** The loader runs if either file arrives.
- **A script of yours under "other scripts"** means your own copy of the HUD page is the one in use. The player has your standalone package installed beside the loader.

## Another mod took the loader's name

From 0.29.1:

```
[ACEUIAppLoader] another mod had put its own object under the name ACEUIAppLoader on this page (with: version, persist, scroll, input, app); the loader replaced it. ...
```

A mod's own loader took the name, and its `cohtml.js` is the one in use. The loader runs in the car only. See [Keeping the loader's name free](keeping-the-loaders-name-free.md).

## Two versions of the loader

From 0.29.1:

```
[ACEUIAppLoader] two versions of the loader are installed: this page runs 0.29.0 from another js/cohtml.js, and this package is 0.29.1 (...)
```

Some package holds an older copy of the loader's `cohtml.js`, and the game picked it.

From 0.30.0 the player is told as well:

- A red strip at the foot of the HUD names both versions and says what to do.
- When the copy that runs is the older one, it says to run the other mod's setup again, or delete the older package.
- It goes after 30 seconds or with a click, and is not shown again in that game session.

## An app that pushes the game's page

From loader 0.31.0 (not released yet), three seconds after the apps have loaded:

```
[ACEUIAppLoader] [layout] 1 app(s) take room beside the game's page and push it aside: myapp (188 x 24 px)
```

- **The app's root stands in the game's row.** Give the root `position: absolute` or `fixed` in the app's stylesheet. See [Where an app's root stands](../internals/where-an-apps-root-stands.md).

## An app whose script stopped

From loader 0.31.0 (not released yet), when a script of an app stops with an error while the app is loading:

```
[ACEUIAppLoader] app myapp: myapp.js:12 stopped with an error: SyntaxError: Identifier 'me' has already been declared. Another script on this page already declares "me": wrap the app's script in (function () { ... }()); so that its names are its own
[ACEUIAppLoader] app myapp FAILED
```

- **The app is marked as failed only when the game refused the script whole:** a name another script already declared, or any other mistake of syntax. Nothing of such a script runs.
- **Its row then says why** in the drawer and on the UI APPS tab: "did not start", with the name when a name is the cause.
- **A script that throws while it runs** has run in part, so its app stays loaded. Only the first line is written.
- **An app that had spoken to the loader before the error** stays loaded too.
- **An error thrown later,** once the app has loaded, is not the loader's to report. The Dev Console shows it.
- **In code,** the app's entry in `ACEUIAppLoader.loader.apps` has `error`, as `{ message, file, line, declared }`, and `problem`, the words on its row.

## See also

- [If your mod installs or carries the loader](if-your-mod-installs-or-carries-the-loader.md)
- [Testing your mod](testing-your-mod.md)
