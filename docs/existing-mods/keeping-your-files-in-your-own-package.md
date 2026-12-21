# Keeping your files in your own package

Your app's folder does not have to be loose files. It can live inside your own `.kspkg`.

## How

Put the folder in your package at:

```
uiresources\ACEUIAppLoader\<name>\
```

The loader asks the game for `uiresources/ACEUIAppLoader/<name>/app.json`, and the game answers from any package in `mods`.

Only the empty marker file in `Video` has to be outside the package.

Confirmed in the game on 0.10.2.

## Ship one copy, not two

A packaged copy wins over a loose copy of the same app. Ship one or the other, not both.

## See also

- [Making an existing mod work with the loader](making-an-existing-mod-work-with-the-loader.md)
