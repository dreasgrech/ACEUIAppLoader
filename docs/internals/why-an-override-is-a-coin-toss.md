# Why an override is a coin toss

Replacing a file the game already ships is not reliable by itself. This is the part that shapes everything else.

## One shared table, sorted unstably

The game keeps one shared file table for every package.

- **`AddPackage` appends each package's entries** to that vector, and sorts the whole thing again.
- **The sort is MSVC's `std::sort`**, an introsort, which is unstable.
- **A lookup hashes the path** (FNV-1a 64 over the lower-cased path as UTF-16LE) and does a `std::lower_bound` on the vector. It takes the first record it lands on.

## Two records with one hash

Ship a file the base package also has, and two records with the identical hash sit side by side.

Which one comes first is decided by where the sort happened to leave them. That depends on the position of every other record in the vector.

Unpadded, of 40 candidate layouts of the loader's package, 5 won.

## The game is tilted toward its own file

`content.kspkg` is added first, so its record starts at a lower index than the loader's.

The partition that gathers equal hashes moves lower-indexed equals to the front. The front is exactly what `lower_bound` returns.

## What the outcome depends on

Three things, and nothing else:

1. `content.kspkg`'s complete hash set, which is the game version.
2. The loader package's complete hash set.
3. Every other `.kspkg` in `mods\`, and the order they are added.

Nothing is machine-specific: no timestamps, no install path, no hardware.

Two players on the same game version with the same set of packages get identical vectors and the identical outcome.

That is why a package can be shipped at all, and why it has to be built for the set of packages it will land in.

## See also

- [What makes the override reliable](what-makes-the-override-reliable.md)
- [How reliable the override is](how-reliable-the-override-is.md)
