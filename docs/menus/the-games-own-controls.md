# The game's own controls

`ACEUIAppLoader.pages` makes buttons, sliders and toggles in the game's own style, for an app's additions to a menu.

All of them carry `tabindex="-1"` and the `focusable` class, so the controller and the keyboard reach them.

## A button

```js
pages.button({ label: "MY APP", onPress: openMine, owner: "myapp" });
```

Options: `label`, `onPress`, `id`, `className`, `tooltip`, `audio`, `owner`.

- It is one of the game's `ks-btnbasic` buttons.
- `onPress` runs on a click and on the game's confirm.
- `audio` is one of the game's sounds, such as `"GUI_CONFIRM"`. A plain button plays the select sound.

## A slider

```js
pages.slider({ label: "Mode", values: ["OFF", "RACING ONLY", "ALWAYS"], value: "OFF", onChange: changed });
```

Options: `label`, `values`, `value`, `onChange`, `unit`, `min`, `max`, `step`, `id`, `className`, `tooltip`, `note`, `owner`.

- It is one of the game's `ks-slider` controls.
- `values` is a list of strings. The game's own keys are translated.
- `onChange(value, index)` runs on the player's changes.
- `value` is set once the slider can take it, without an `onChange`.

**A value with a space in it is fine.** The game shows slider values through its translation, which turned "RACING ONLY" into "RACING_ONLY".

So such a value is handed over as a key, and the loader answers it with your text. `onChange` and `setValue` still use the value you gave.

## A toggle

```js
pages.toggle({ label: "Show the thing", value: true, onChange: function (on) { ... } });
```

An Off and On slider. `onChange(on)` gets a boolean.

## Notes and tooltips

| Option or call | What it does |
| --- | --- |
| `note` on a slider or toggle | dimmer text beside the label |
| `tooltip` on a control | text in the game's hint bar |
| `tooltip(node, text)` | the same, for any element |

- **Keep a `note` to a few words.** The game's rows sit flush, and a note that wraps runs into the next row.
- **Anything longer belongs in `tooltip`.**
- **The hint bar is at the bottom of a menu page**, shown while the pointer or the focus is on the element. The HUD has none.

## Putting a value back

`setValue(slider, value)` and `setToggle(node, on)` put a value back without a change event. That is what Cancel needs.

## See also

- [A section on the UI APPS tab](a-section-on-the-ui-apps-tab.md)
- [pages reference](../reference/pages-reference.md)
