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

## See also

- [Useful things for an existing mod](useful-things-for-an-existing-mod.md)
