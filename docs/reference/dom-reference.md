# dom reference

`ACEUIAppLoader.dom` makes elements, keeps track of listeners and presses controls. Source: `src/ACEUIAppLoader.dom.js`.

## Making and changing elements

| Call | What it does |
| --- | --- |
| `make(tag, props, text)` | makes an element |
| `div` | the same, for a `div` |
| `css` | sets style properties on an element |
| `setClass` | puts a class on or takes it off |
| `clear` | empties an element |

## Listeners

| Call | What it does |
| --- | --- |
| `on(target, type, fn)` | adds a listener; returns the function that removes it |
| `listeners()` | a bag: its `off()` drops every listener it added |

Use a bag in `attach` and call its `off()` in `detach`.

## Pressing a control from code

`press(element)` presses one of the game's controls from code. In loader releases after 0.29.1.

- **It sends the `click` event the game's controls listen for.** Elements in this engine have no `click()`.
- **It returns false, and presses nothing, for a disabled control**: disabled by attribute, property or class.
- **True means the event was sent**, not that the control did anything.

## The palette

`THEME` is the one palette every surface the loader draws uses.

## See also

- [The library at a glance](the-library-at-a-glance.md)
