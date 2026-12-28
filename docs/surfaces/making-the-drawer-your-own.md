# Making the drawer your own

> [!WARNING]
> **Not released yet.** This page describes loader 0.31.0. In the loader you can download today the drawer cannot be restyled.

The drawer can be given colours of your own, each row can be added to, and a stylesheet can restyle any part. All three change the drawer only. The windows and panels of apps keep the library's look.

## Colours and font

```js
ACEUIAppLoader.drawer.theme({
    on: "#ffb000",
    title: "#ffb000",
    headerRgb: "40, 28, 0",
    edge: "#ffb000"
});
```

The drawer is built again with them at once. `theme()` with nothing given returns what it has now, and `resetTheme()` puts back what it came with.

| Key | What it colours |
| --- | --- |
| `ink`, `inkDim`, `inkOff` | text: a row that is on, the small print, a row that is off |
| `on` | the box of a row that is on |
| `title` | the word APPS |
| `panelRgb`, `headerRgb` | the panel, and the header and group titles, as `"r, g, b"` |
| `hoverBg`, `border` | the row under the pointer, and the lines between rows |
| `edge` | the line at the screen edge |
| `highlightBg`, `highlightBorder`, `highlightLabelBg` | the outline on an app pointed at |
| `zoneBg`, `zoneBorder` | the zone, drawn while one of its options is pointed at |
| `font` | the font |

Each value is a text, as CSS writes it. The two `Rgb` keys are three numbers, because the player's Opacity option supplies the fourth.

A key the drawer does not have is left out, and the log says so.

## Adding to a row

```js
const stop = ACEUIAppLoader.drawer.onRow(function (row) {
    if (row.kind === "app" && row.name === "my-app") { row.label.textContent = row.title + " (beta)"; }
});
```

The function is told of every row there now, and of each one made later. The drawer is built again with every HUD, so later comes often.

| Field | What it is |
| --- | --- |
| `kind` | `"app"`, or `"game"` for one of the game's |
| `name` | the app's name, or the game app's id |
| `title` | the text on the row |
| `developer` | whether it is a developer tool |
| `holder`, `row`, `box`, `label` | the row's elements |

`onRow` returns a function that stops the telling. Call it when your app is stopped, and `resetTheme()` if your app set one.

Leave the box's and the label's colours alone here. The drawer paints them again at every switch; they are `theme()`'s.

## A stylesheet

Every part has a class name, and says its state in attributes. See [Names on the drawer's parts](names-on-the-drawers-parts.md).

```css
.ace-drawer-app[data-on="false"] .ace-drawer-label {
    text-decoration: line-through !important;
}
```

The drawer draws itself with inline styles, so a rule needs `!important` to win over a value the drawer sets. Measured in the game: such a rule wins, on a class, an attribute and a child, and follows when the attribute changes.

## Good manners

- **One drawer, many apps.** The last `theme()` wins. An app that is not a theme should leave the drawer's colours alone.
- **Scope your rules** to the drawer's own names, so they touch nothing else on the HUD.

## See also

- [Names on the drawer's parts](names-on-the-drawers-parts.md)
- [drawer reference](drawer-reference.md)
- [Being a good neighbour](../practice/being-a-good-neighbour.md)
