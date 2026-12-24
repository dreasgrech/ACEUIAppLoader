# What we promise

What an author can rely on when building on the loader.

## Names do not go away

No name in the loader's public interface is removed, renamed or changes type.

Tests in the loader's repository compare every name of releases 0.28.0 and 0.29.1 against each new build.

## Behaviour that released apps rely on is kept

What released apps rely on is pinned by tests (`tests/lib/contract.html`). It changes only with the old behaviour kept working beside the new.

## A small game patch does not break you

A small game patch, such as 0.10.1 to 0.10.2, does not need a new version of your mod or of the loader.

Say "loader 0.28 or newer" in your readme, not one exact version.

## Names and lines outside the game stay too

Tools that install the loader or read the game's log rely on these. Tests pin each one.

| What | Stays as |
| --- | --- |
| The normal download | `ACEUIAppLoader-<loader version>-<game build>.zip` |
| The alternate download | the same name ending `-alternate.zip` |
| The package inside both | `mods/ACEUIAppLoader.kspkg` |
| The loader's first log line on a page | `[ACEUIAppLoader] loader <version> on /<page>`, then `(<number> records)` on a release build |
| The log line after a game update | `[ACEUIAppLoader] built for game <build> but running on <version>` |

The alternate download is the same loader, packed another way for installs where the normal one does not start. It is not a build for a newer game: see [Installing the loader](../players/installing-the-loader.md).

## See also

- [Useful things for an existing mod](useful-things-for-an-existing-mod.md)
