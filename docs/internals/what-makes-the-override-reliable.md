# What makes the override reliable

Two techniques move the odds of the loader's file winning the game's lookup from a coin toss to near certainty.

## Padding

`pack_kspkg.py` adds dummy directory entries to shift the sort until the override lands first.

It replays MSVC's introsort exactly, with `lookup_sim.py` in ACEGameInternals. That replay reproduced all seven layouts observed across 13 launches.

Padding is what made a single override work at all.

## Duplicate records

Padding decides where one record lands. Duplicates decide how many records the override has.

- **The entry format stores the lookup hash in its own field**, separate from the path.
- **The game reads it as written**, and keeps only `{hash, size, offset, flags, package index}` in memory. No path.

So extra records can carry the target's hash and data under a decoy path of their own. A decoy that wins a lookup cannot be told from the real record.

The decoys live under `uiresources\dup\`, outside every folder the startup preload walks. So the file is never read more than once.

## The count is not a dial

Measured against a population of package sets, 32, 64 and 96 behave well. 48 and 256 are ten times worse.

Certain counts make the loader's hash set couple the two ways in together, so they fail on the same folders.

The good values depend on the package's whole hash set. They move whenever the package gains a file.

`tune_dups.py` measures them and records the answer behind a fingerprint. The build refuses a measurement taken for a different set of files.

## Measuring other packages

`tune_dups.py` measures other people's packages too. Two arguments exist for that.

| Argument | What it is | Why it matters |
| --- | --- | --- |
| `package_name` | the file name to measure under | load order is by name, and load order decides who wins |
| `require` | what counts as a win: `"any"` or `"all"` | a package may need every override to land |

The loader has two independent ways into the page and needs either to land. So `"any"` is the truth for it.

ACEDOOM needs both of its overrides. Its sound bank without its table plays DOOM's samples on events nothing fires. Measured with `"all"`, it needs 128 records where one override needed 32.

## See also

- [Why an override is a coin toss](why-an-override-is-a-coin-toss.md)
- [How reliable the override is](how-reliable-the-override-is.md)
