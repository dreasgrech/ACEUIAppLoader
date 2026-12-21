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

In releases after 0.29.1 the player is told as well:

- A red strip at the foot of the HUD names both versions and says what to do.
- When the copy that runs is the older one, it says to run the other mod's setup again, or delete the older package.
- It goes after 30 seconds or with a click, and is not shown again in that game session.

## See also

- [If your mod installs or carries the loader](if-your-mod-installs-or-carries-the-loader.md)
- [Testing your mod](testing-your-mod.md)
