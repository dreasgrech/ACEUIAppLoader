# Names on the drawer's parts

> [!WARNING]
> **Not released yet.** This page describes loader 0.31.0. In the loader you can download today the drawer's parts have no names.

Every part of the app drawer carries a class name, and says its state in attributes. A script or a stylesheet can find a part by them.

They style nothing. The drawer still draws itself with inline styles, so it looks as it always did.

## The parts

| Part | Class | Attributes |
| --- | --- | --- |
| the panel | `ace-drawer` | `data-open`, `data-pinned`, `data-side` |
| its header | `ace-drawer-header` | |
| in the header | `ace-drawer-title`, `ace-drawer-count`, `ace-drawer-button` | |
| the list | `ace-drawer-body`, `ace-drawer-list` | |
| its scrollbar | `ace-drawer-track`, `ace-drawer-thumb` | |
| an app | `ace-drawer-app` | `data-drawer-app`, `data-on`, `data-status`, `data-developer` |
| its row | `ace-drawer-row` | |
| in the row | `ace-drawer-box`, `ace-drawer-label`, `ace-drawer-gear` | |
| why it did not load | `ace-drawer-status` | |
| a pack | `ace-drawer-group` | `data-group`, `data-folded` |
| its title row | `ace-drawer-group-head` | |
| in the title row | `ace-drawer-group-mark`, `ace-drawer-group-title`, `ace-drawer-group-count` | |
| its apps | `ace-drawer-group-body` | |
| one of the game's widgets | `ace-drawer-widget` | `data-widget`, `data-on` |
| a line under its row | `ace-drawer-note` | |
| the edge line | `ace-drawer-edge` | |
| the zone, drawn while its options are open | `ace-drawer-zone` | |

The same names are in `ACEUIAppLoader.drawer.PART` and `ACEUIAppLoader.drawer.ATTR`.

## What the attributes say

- **`data-drawer-app`** is the app's name, and **`data-group`** the pack's.
- **`data-on`**, **`data-open`**, **`data-pinned`**, **`data-folded`** and **`data-developer`** are `"true"` or `"false"`.
- **`data-status`** is what the loader made of the app, `"loaded"` or `"failed"` for instance.
- **`data-side`** is `"left"` or `"right"`.
- **`data-widget`** is the game's id for the widget, `"tyres"` for instance. The game's widgets sit in a group whose `data-group` is `"game widgets"`, and the developer tools in one whose `data-group` is `"developer apps"`.

## Finding a part

The row's attribute is not `data-app`: that one marks the app's own root on the page.

```js
const row = document.querySelector(".ace-drawer-app[data-drawer-app=\"my-app\"]");
const on = row && row.getAttribute("data-on") === "true";
```

To switch an app, call the drawer. Do not click its row from a script. See [drawer reference](drawer-reference.md).

## Packs

A pack's apps are listed under the pack's title. A click on the title folds them away, and the drawer remembers it until the game closes.

`ACEUIAppLoader.drawer.setFolded(name, folded)` does the same from a script, and returns whether the pack is folded.

## See also

- [The app drawer](the-app-drawer.md)
- [Making the drawer your own](making-the-drawer-your-own.md)
- [drawer reference](drawer-reference.md)
- [A pack of apps](../getting-started/a-pack-of-apps.md)
