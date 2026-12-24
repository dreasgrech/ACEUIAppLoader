# keys reference

`ACEUIAppLoader.keys` recognises keys and binds hotkeys. Source: `src/ACEUIAppLoader.keys.js`.

Reading a key in this engine takes more than `e.key === "x"`: the engine reports a key three ways, and a hotkey must not fire while the player is typing. This part does both.

## Calls

| Call | What it does |
| --- | --- |
| `bind(key, handler, options)` | a hotkey on the window; returns a function that unbinds it |
| `is(e, name)` | whether a key event is the key called `name` |
| `nameOf(e)` | the name of the key in an event, `""` for none |
| `isTyping(e)` | whether the event is aimed at a text box the player is typing in |
| `CODES` | every key name it knows, with the number the game's own script uses for it |
| `ALIASES` | the characters that are keys with a name: `` ` `` is `Backquote`, a space is `Space` |

## `bind`

- **`key`** is a key name, or a function that returns one. A function is asked on every key press, so a key the player can change is followed without binding again.
- **`handler(e)`** gets the key event.
- **It never fires while the player is typing**, unless you ask for that.

| Option | Default | What it does |
| --- | --- | --- |
| `event` | `"keydown"` | the event to listen for; `"keyup"` for a release |
| `typing` | `false` | `true` to fire inside a text box as well |
| `capture` | `false` | listen in the capture phase |

## Key names

A key is named by a word. That word is what you pass to `bind` and `is`, what `nameOf` answers, and what a `key` option in the options window holds: `keys.bind("Insert", ...)`.

| Keys | Their names |
| --- | --- |
| the key left of 1 | `Backquote` |
| editing | `Backspace`, `Tab`, `Enter`, `Escape`, `Space`, `Insert`, `Delete` |
| moving | `Home`, `End`, `PageUp`, `PageDown`, `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` |
| punctuation | `Comma`, `Period`, `Slash`, `Minus`, `Equal` |
| function keys | `F1` to `F12` |
| modifiers | `Shift`, `Control`, `Alt`, and each with `Left` or `Right` after it: `ShiftLeft` |
| letters and digits | the character itself: `"k"`, `"5"` (and `"K"` while Shift is held) |

The words are the standard names browsers give those keys. You rarely type one: a `key` option stores the right name when the player presses the key.

## A simple example

A fixed key that shows and hides the app.

```js
const attach = function (root) {
    const state = { hidden: false, unbind: null };

    state.unbind = ACEUIAppLoader.keys.bind("Insert", function (e) {
        state.hidden = !state.hidden;
        root.style.display = state.hidden ? "none" : "";
        e.preventDefault();
    });

    return state;
};

const detach = function (state) {
    state.unbind();
};
```

## An advanced example

A key the player can change in the app's options window, and a second key that shows a panel only while it is held.

```js
const keys = ACEUIAppLoader.keys;
const settings = ACEUIAppLoader.settings;

settings.define(me.name, [
    { key: "toggleKey", type: "key", label: "Show or hide", value: "Insert" }
]);

// the function is asked on every press: the player's new key works at once
state.unbindToggle = keys.bind(
    function () { return settings.get(me.name, "toggleKey"); },
    function (e) { toggle(state); e.preventDefault(); }
);

// hold to show: one binding for the press, one for the release
state.unbindDown = keys.bind("Tab", function () { peek(state, true); });
state.unbindUp = keys.bind("Tab", function () { peek(state, false); }, { event: "keyup" });

// reading a key yourself, in your own listener
const onKey = function (e) {
    if (keys.isTyping(e)) { return; }

    if (keys.is(e, "Escape")) { close(state); }

    me.log("key " + keys.nameOf(e));
};
```

Call every unbind function in `detach`.

## Good to know

- **Make a hotkey an option, not a constant.** A fixed key collides with whatever the player has bound in the game. See [Setting types](../surfaces/setting-types.md).
- **A key with the value `""` is unbound** and never fires.
- **To stop the game reading typed keys as car controls,** see [Taking the keyboard](../guides/taking-the-keyboard.md).

## See also

- [The library at a glance](the-library-at-a-glance.md)
