# How it works

The game serves every UI page (menu, in-game, HUD) from `content.kspkg`, and loads `uiresources/js/cohtml.js` first on each of them.

The loader ships one package containing its own copy of that file: the game's untouched script with the library appended. That is the whole injection mechanism. Everything else is a consequence of it.

## At a glance

```
the game opens a page (menu.html, hud.html, ...)
        |
        v
it asks for uiresources/js/cohtml.js
        |
        +-- the loader's copy wins the lookup ----> the game's script + the library     (every page)
        |
        +-- the game's own file wins -------------> no library on this page, unless:
                                                        |
                                    the page is hud.html, and the loader's copy of it won
                                                        |
                                                        v
                                    its one added <script> tag loads the library       (the HUD only)

once the library is on a page:
    it finds the installed apps  -->  loads each app's files  -->  starts each app
```

## Two ways into the page

The package holds two copies of the library, reached two different ways.

| What the package overrides | How the library gets in |
| --- | --- |
| `uiresources\js\cohtml.js` | the game's script with the library appended; runs on every page |
| `uiresources\hud.html` | the game's page with one `<script>` tag added |

The added tag points at `ACEUIAppLoaderBuiltIn/loader.js`.

## Why two

An override is not guaranteed to win, and two are far better than one. See [Why an override is a coin toss](why-an-override-is-a-coin-toss.md).

The script the page adds sits at a new path, which always resolves. So winning the page is enough on its own. That was proven in the game with the `cohtml.js` override deliberately left out.

## When both win

Both can win at once, so the second copy first checks whether the loader is already on the page, by the loader's own mark and shape and not by the name alone, and does nothing if it is.

`cohtml.js` runs first, above the added tag. When that route works, the second file does nothing at all.

## The cost of the second way

The loader's `hud.html` is the game's page with one line added. So it has to be extracted again for every game version.

If the game's page changes and the loader serves last version's copy, the whole HUD breaks, not merely the loader. The build checks for the anchor it edits, and fails if it is not there.

## See also

- [Why an override is a coin toss](why-an-override-is-a-coin-toss.md)
- [What makes the override reliable](what-makes-the-override-reliable.md)
- [Finding the apps](finding-the-apps.md)
- [When the game updates](when-the-game-updates.md)
