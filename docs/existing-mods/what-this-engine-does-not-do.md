# What this engine does not do

The game's UI is Coherent Gameface, not a browser. These work in Chrome and not here. Each was seen in a released mod.

| In Chrome | Here | Do this instead |
| --- | --- | --- |
| `text-transform` | ignored, with a warning in the log every time | write the text in the case you want |
| `display: inline-block`, `inline-flex` | not supported | use `flex` |
| `:not()` and `:empty` in selectors | not supported; the whole rule is dropped | |
| SVG rebuilt every frame | has crashed the game | build it once, move it with `transform` |
| tooltips (`title`) | do not show | |
| `overflow: auto` scrolling | ignored | `ACEUIAppLoader.scroll` |
| `element.click()` | elements have no `click()` | `ACEUIAppLoader.dom.press` |
| a width that leaves the padding out | a box's width includes its padding | size a child with `width: 100%`, not the parent's own figure |
| `height: 100%` on an unpositioned child | was not drawn | position it: `position: absolute; top: 0; height: 100%` |

## Your CSS is not scoped

Prefix your class names with your app's name.

## See also

- [Testing your mod](testing-your-mod.md): the test kit checks several of these
- [What the library already does](../getting-started/what-the-library-already-does.md)
