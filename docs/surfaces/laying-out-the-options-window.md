# Laying out the options window

How to keep an options window with many rows from reading as a wall.

![The Better Delta Bar's options window: sections, two controls to a row, joined pills and a row of chips](https://github.com/user-attachments/assets/c4445eca-0d39-4944-ae6d-fcd206bff457)

The default layout is one control per row in a narrow window, with a hint under every row. That is right for a handful of options and wrong for twenty. Everything here is opt-in.

## Sections

```js
{ key: "inputs", type: "section", label: "Inputs", columns: 2 },
{ key: "showThrottle", type: "toggle", label: "Throttle", value: true },
...
{ key: "demo", type: "section", label: "Demo", collapsed: true },
```

| On a section | What it does |
| --- | --- |
| `columns: 2` or `3` | lays its rows out side by side |
| `collapsed: true` | starts it folded until the player opens it |
| `flow: "chips"` | draws its toggles as chips in a wrapping row |

Clicking a section's header folds the rows under it. The loader remembers which sections are folded, per app.

## Chips

With `flow: "chips"`, each toggle is a pill with its label inside, lit green when on.

- Anything in the section that is not a toggle is drawn as an ordinary row.
- A chip has no room for a hint under it. Its `hint` shows only with `hints: "footer"`.

## Width, footer hints and title

`define` takes a third argument:

```js
ACEUIAppLoader.settings.define("betterdeltabar", specs, { width: "36rem", hints: "footer" });
```

| Option | What it does |
| --- | --- |
| `width` | the width the window opens at |
| `hints: "footer"` | one hint line at the foot, for the row the pointer is over |
| `title` | names the window, for a surface that is not an app row |

With footer hints, the reset button sits beside the hint line.

## Options that come and go

Any spec, sections included, can carry `when`:

```js
{ key: "followFill", type: "toggle", label: "Follow the fill", value: true,
  when: function (app) { return ACEUIAppLoader.settings.get(app, "layout") === "compact"; } }
```

It is drawn only while `when` returns true, judged again on every change. A hidden option keeps its value.

## Swatches

Any row, and any `order` item, can carry a `swatch` drawn before its label.

| Form | Use it when |
| --- | --- |
| `swatch: "#44ea78"` | the colour is known in the script |
| `swatch: { className, attrs }` | the colour lives in the app's stylesheet |

A section of switches named after coloured things is skimmed by colour, not read.

## The reference

The Better Delta Bar's options window: four sections, two controls to a row, a row of chips that changes with the layout, and no hint text until you point at something.

## See also

- [Setting types](setting-types.md)
- [An options window for your app](an-options-window-for-your-app.md)
