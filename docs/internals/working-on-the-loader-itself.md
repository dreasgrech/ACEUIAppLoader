# Working on the loader itself

For anyone who wants to build the loader, run its tests or send a change. Writing an app needs none of this: an app is loose files and no build step.

The full notes are in the repository, where they change with the code. This page says what there is and where.

## What you need

- **Python 3.12.**
- **The game installed.** The build reads the game's own files; they are never committed.
- **[ACEGameInternals](https://github.com/dreasgrech/ACEGameInternals) checked out next to the loader's repository.** The tools use its reader for the game's packages.

## The commands you will use

```
python tools/build_loader.py --dups=auto --install   # build and install for this machine
python tools/run_tests.py                            # every test, the bundled apps' included
python tools/check_ingame_log.py                     # after a launch: what loaded, what failed
python tools/post_update.py --install                # after the game has been patched
python tools/publish_wiki.py                         # write these pages from docs/ into a clone of the wiki
```

Build and install with the game closed.

## Where the rest is

| Document | What is in it |
| --- | --- |
| [Working on the loader](../building.md) | every command, releasing, the repository's layout |
| [Testing](../testing.md) | what each test suite covers, and the check made in the game |
| [Style](../style.md) | how the code is written, and the engine's rules it keeps |
| [Mod or app](../naming.md) | why the words changed, and what is still called a mod |

## Before you send a change

- **Nothing an app calls may be removed, renamed or change type.** Tests compare every public name with past releases. See [What we promise](../existing-mods/what-we-promise.md).
- **Run every test.** A change to one part has broken a test of another before.
- **Try it in the game.** The tests run in a browser, and the game's engine is not one.
- **A page of these docs changes in the same commit** as the code it describes.

## See also

- [How it works](how-it-works.md)
- [When the game updates](when-the-game-updates.md)
- [How we write our code](../practice/how-we-write-our-code.md)
