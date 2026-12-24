# How reliable the override is

Measurements of how often the loader's package wins the game's lookup, over thousands of simulated mods folders.

## Different record counts lose on different folders

Two packages that differ only in how many records each override carries lose on different folders.

Measured 2026-09-18 over the first 2,000 folders of the validation's stream (0 to 30 other mods, with the four published car mods in the population), for the release build's exact files:

| Records per override | Lost both ways in | `cohtml.js` lost alone | `hud.html` lost alone |
| --- | --- | --- | --- |
| 16 | 4 of 2,000 (0.20%) | 98 | 60 |
| 32 | 0 of 2,000 | 33 | 26 |
| 64 | 0 of 2,000 | 18 | 13 |
| 128 | 0 of 2,000 | 67 | 8 |

No folder was lost by two of the four counts.

## Why the release is two packages

- **The normal download** carries the count `tune_dups.py --release --stream=200` chooses.
- **The alternate download** carries the best other count.

For 0.24.0 those were 64 and 32 (0.30.0: 96 and 32). A player whose folder beats the normal one is handed the alternate: one swap.

The loader's first log line says which is installed: `loader 0.24.0 on /hud.html (64 records)`.

## The two packages over the whole stream

The two 0.24.0 packages, taken out of their release zips, over all 7,987 folders (2026-09-19, about five hours):

| Package | Lost both ways in | `cohtml.js` alone | `hud.html` alone |
| --- | --- | --- | --- |
| normal (64 records) | 1 of 7,987 (0.013%) | 70 | 69 |
| alternate (32 records) | 2 of 7,987 (0.025%) | 135 | 109 |
| both on the same folder | 0 | | |

| Other mods installed | Folders | Normal lost | Alternate lost |
| --- | --- | --- | --- |
| none | 495 | 0 | 0 |
| 1 to 2 | 1,895 | 0 | 0 |
| 3 to 5 | 1,867 | 1 | 0 |
| 6 to 10 | 1,406 | 0 | 1 |
| 11 to 20 | 1,421 | 0 | 0 |
| 21 to 30 | 903 | 0 | 1 |

A player who loses the normal package and swaps is, on this evidence, never lost twice.

## Swap, never stack

Installing both at once is not two draws. Both sets of records land in one vector and one sort.

## What was tried and rejected

| Idea | Result |
| --- | --- |
| one extra path in the package | changed nothing: the same folders lost at the same step |
| a file name that sorts first | fewer `cohtml.js` losses, but two folders lost outright |
| a file name that sorts last | lost 12% of folders |

A name that sorts last loses because the base package's record has the lower index, and the sort favours it.

## A folder that wins today can lose tomorrow

Tracing the losing folders showed the loss is decided by the packages added after the loader's. Its record was in front for twenty-five additions and pushed behind by the twenty-seventh.

So a folder that wins today can lose after the next car mod.

## None of it is a proof

The stream is a model of other people's mods folders, not a census. A folder nobody simulated can still lose.

A stock install of the matching game version is the only case that is certain, because it can be computed exactly before shipping.

## See also

- [The first measurement, and what two ways in are worth](the-first-measurement.md)
- [What makes the override reliable](what-makes-the-override-reliable.md)
