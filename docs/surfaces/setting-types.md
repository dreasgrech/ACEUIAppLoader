# Setting types

The kinds of row an options window can have.

| Type | What the player sees |
| --- | --- |
| `toggle` | a switch |
| `range` | a number with − and + buttons |
| `choice` | one of several options |
| `key` | a hotkey the player can rebind |
| `text` | a text box |
| `order` | a list the player reorders by dragging |
| `action` | a button the app handles |
| `info` | a line of text the app computes |
| `section` | a header for the rows after it |

Types are limited to controls this engine is known to draw. `<input type="range">` and `<select>` are unproven here.

## `range`

A pair of − and + buttons. Takes `min`, `max` and `step`. With `unit` it shows the unit after the number: "2 rem", "350 ms".

## `choice`

Cycles through its `options` on click.

It shows the value as it is, so give values a player can read.

With `segmented: true` it shows every option at once as a row of joined pills, the current one lit. Keep that for a handful of short options.

There, options are shown with a capital: `full` reads "Full". `labels: { full: "Full layout" }` names them otherwise.

## `key`

A hotkey the player can rebind. Clicking the control waits for a key.

- **Escape or a click anywhere else cancels.**
- **The value `""` is unbound.** The control says so, or shows the spec's own `empty` word, and the hotkey never fires.
- **Delete while the control waits** stores `""`.

This type is why the options window exists. Apps that hardcode hotkeys collide with whatever the player has bound in the game.

## `text`

A plain text box. It takes the keyboard while focused, so typing a value cannot drive the car.

## `order`

```js
{ key: "stack", type: "order", label: "Draw order", value: ["gas", "brake"],
  items: [{ key: "gas", label: "Throttle" }, { key: "brake", label: "Brake" }] }
```

- **Its value is the array of item keys**, top first. It is stored and reset like any other value.
- **A stored list is made whole on load.** Unknown keys are dropped, and an item the app added since is appended.
- **The drag is mouse events**, not HTML5 drag and drop, which this engine is not known to support.

## `action` and `info`

These two carry no value. They still need a `key`, like every row.

```js
{ key: "demo", type: "action", label: "Demo", button: "Run", press: function () { ... } }
{ key: "status", type: "info", label: "Status", text: function () { return "recording"; } }
```

`info` is computed again on every repaint, so it can show live state.

## `section`

A header that every spec after it belongs to, until the next section. See [Laying out the options window](laying-out-the-options-window.md).

## See also

- [An options window for your app](an-options-window-for-your-app.md)
