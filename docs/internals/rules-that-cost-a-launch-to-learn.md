# Rules that cost a launch to learn

Three things about the game's file loading and its log, each learned by crashing or by looking.

## Never request a URL that could be a folder

The game's loose-file lookup only checks that the path exists. A folder passes. A worker thread then throws opening it, and the game dies.

The loader only ever requests plain file names listed in an `app.json`.

## A missing file is harmless

One warning line, about 5 ms. A folder is fatal.

The difference is worth remembering when adding anything that fetches.

## Where the log lines go

- **Everything the loader logs starts with `[ACEUIAppLoader]`.**
- **It lands in the game's log as `[gameface]` lines.**
- **Each app's own lines start with its title.**

`check_ingame_log.py` reads the newest log and reports what loaded, what failed, and whether the game crashed.

## See also

- [The app.json file](../getting-started/app-json.md)
- [Reading the log](../existing-mods/reading-the-log.md)
