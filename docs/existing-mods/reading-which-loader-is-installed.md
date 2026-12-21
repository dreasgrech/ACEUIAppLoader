# Reading which loader is installed

The loader's package says what it is, in a file of its own that no other mod replaces.

## Where

`uiresources\ACEUIAppLoaderBuiltIn\loader.js`, inside `ACEUIAppLoader.kspkg`.

Every release since 0.24.0 has these three lines, and a test holds the build to them:

```
/* ACEUIAppLoader 0.29.1 -- the library, loaded by our copy of hud.html.
ACEUIAppLoader.builtFor = "0.10.2+release.122";
ACEUIAppLoader.records = 96;
```

| Line | Where in the file | What it says |
| --- | --- | --- |
| `/* ACEUIAppLoader <version> -- ` | the first line | the loader's version |
| `ACEUIAppLoader.builtFor = "...";` | near the end | the game build it was made for |
| `ACEUIAppLoader.records = <n>;` | near the end | table records per replaced file |

The normal and the alternate download are the same version. They differ only in `records`.

## With the loader's own tool

```
python tools/loader_version.py <package or release zip>
```

It prints the three. It needs the ACEGameInternals repository checked out beside the loader's, for its package reader.

## In your own program

You need your own way of getting that file out of the package. After that it is the three line patterns at the top of the tool.

## See also

- [If your mod installs or carries the loader](if-your-mod-installs-or-carries-the-loader.md)
