# If your mod installs or carries the loader

Some programs put the loader in `mods` for the player. Some packages carry a copy of the loader's `cohtml.js`. Both are yours to decide.

Either way, your program now decides which loader the player runs, for every other author's apps too. Each rule below has gone wrong in a released mod.

Do all of it with the game closed, as you would for your own files.

## 1. Read which loader is there before you touch it

See [Reading which loader is installed](reading-which-loader-is-installed.md) for where the version is written.

- **Never put an older loader over a newer one.** Install yours only when the one in `mods` is missing or older.
- **The loader is built for one game series.** A small patch (0.10.1 to 0.10.2) needs no new loader. Do not install one made for another series (0.9 against 0.10): the two game files inside it would be the wrong game's.
- **The normal and the alternate download are the same version.** Do not switch a player back from the alternate.

"Not the exact package I ship" is the wrong test. It takes away an update the player installed themselves, and with it whatever a newer app needs.

A player who switched to the alternate did it because the normal one lost the game's lookup on their folder.

## 2. Notice a changed loader by what is in it

Do not go by its size and file time.

- **The package is the same size in every release** made for one game build.
- **Up to 0.29.1 it also had the same file time** out of every release zip: 1980-01-01.

A program watching name, size and time saw no change when the player updated or swapped zips, and went on using its older copy.

Later releases give each zip a file time of its own. Those times differ, but are not in order: a different time means another package, not a newer one.

The version line, or a hash of the package, is the dependable test.

## 3. Build your package again when the loader changes

If you carry a copy of the loader's files, your copy is the version you copied. If the game picks it after the player updated, the old loader runs.

- The log says "two versions of the loader are installed".
- From 0.30.0, a red strip on the HUD tells the player to run your setup again.

If you plan your package's records against the other packages in `mods`, plan again as well. The alternate download has a different record count.

## 4. Leave other packages alone

Only the exact name `ACEUIAppLoader.kspkg` is the loader.

- **A name that merely starts with it is another mod's package.** `ACEUIAppLoader-doom.kspkg` is DOOM's sound pack. Deleting it as a "stray copy" removes that mod's sound.
- **A real duplicate**, such as `ACEUIAppLoader (1).kspkg`, is worth telling the player about. Whether to delete it is their call.

## See also

- [Reading which loader is installed](reading-which-loader-is-installed.md)
- [Keeping the loader's name free](keeping-the-loaders-name-free.md)
- [Reading the log](reading-the-log.md)
