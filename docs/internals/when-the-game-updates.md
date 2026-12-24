# When the game updates

A game patch breaks the loader's package in two ways, and neither says anything. The symptom of either is the same: nothing appears.

## What breaks

- **The package carries copies of two of the game's files**, `cohtml.js` and `hud.html`. The patch has moved on from them.
- **Which record the lookup finds is decided against `content.kspkg`'s whole hash set**, which the patch has changed.

So the padding and the record counts were measured for a game that no longer exists.

## What the build does about it

**It refuses a game page it does not recognise.** `hud.html` is the game's file plus one script tag. If the rest has changed, the build stops. It does not ship the previous version's copy of their page over their new one.

**It stamps the game build it was made for.** `ACEUIAppLoader.builtFor` goes into the package.

**It refuses a measurement taken for a different set of files.** `dups.json` records the count behind a fingerprint of the package's paths and the game build.

## What the player sees

At start-up the loader compares `builtFor` with `ModelUIState.game_version`.

- **The same release:** nothing.
- **A small patch in the same series** (0.10.1 to 0.10.2): a line in the log, and the version line on the UI APPS tab turns amber. No strip.
- **Another series** (0.10 to 0.11): on the HUD a red strip across the top says which build the package was made for, and tells the player to get the matching release.
- Apps still load in every case. They do not depend on those two files.

The player can switch the strip off: "Game update warning", on the UI APPS tab and in the drawer's options.

It compares the release only (`0.10.2`), because that is all the game publishes to the UI. A hotfix that changes just the build number (`+release.122`) cannot be told apart from inside the page.

The strip is the one thing a stale package can still do for the player. Its two game files are the old game's. If the HUD around the strip looks wrong, that is why.

## Recovering

`tools/post_update.py`:

1. rebuilds, reading the game's files again;
2. measures again when the fingerprint or the game build has moved;
3. reinstalls;
4. replays the lookup over the packages actually in the mods folder.

The last step says whether both ways in still resolve to the loader's files.

## What a patch cannot break

Everything rests on the sort being unstable, not on the replay of MSVC's introsort being right.

Score the same package assuming nothing about the algorithm, only that a run of equal hashes ends up in some arbitrary order. 32 records across two ways in still wins 99.908% of the time. The measured figure was 99.91%.

The one change that would be fatal is a stable sort. That would take every override mod in the game with it.

## See also

- [How it works](how-it-works.md)
- [How reliable the override is](how-reliable-the-override-is.md)
