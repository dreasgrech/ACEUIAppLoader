# keys reference

`ACEUIAppLoader.keys` recognises keys and binds hotkeys. Source: `src/ACEUIAppLoader.keys.js`.

| Call | What it does |
| --- | --- |
| `is(e, name)` | whether a key event is the key called `name` |
| `nameOf(e)` | the name of the key in an event |
| `isTyping(e)` | whether the player is typing in a text box |
| `bind(keyOrGetter, handler)` | a hotkey; returns an unbind |
| `CODES`, `ALIASES` | the key names it knows |

## `is`

The engine may report a key three ways. `is` matches all of them: `code`, the character `key` sends, and the legacy `keyCode` the game's own script reads.

```js
if (ACEUIAppLoader.keys.is(e, "Backquote")) { ... }
```

## `bind`

A hotkey that follows a key kept in settings, and never fires while the player is typing.

Pass a function as the first argument when the key can change: it is asked for the current key each time.

## See also

- [The library at a glance](the-library-at-a-glance.md)
