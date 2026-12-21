# pages reference

`ACEUIAppLoader.pages` changes the game's own menus: the pause menu, Settings, the server list, any page. Source: `src/ACEUIAppLoader.pages.js`.

Start with [Changing the game's menus](../menus/changing-the-games-menus.md).

## The hook

`after(tag, method, fn, {owner, existing})` runs `fn(component)` after a method of one of the game's components. It returns an unhook.

- It runs at once for what is already drawn, and on every later draw.
- A hook that throws is switched off for the page.
- Unhooking undoes what `fn` returned.

## The game's own controls

| Call | What it makes |
| --- | --- |
| `button` | one of the game's buttons |
| `slider` | one of the game's sliders |
| `toggle` | one of the game's toggles |
| `tooltip(node, text)` | a tooltip on an element |
| `note` | a note beside a label |

The button, slider and toggle can be focused by controller and keyboard.

`setValue` and `setToggle` put a value back without a change event.

## The UI APPS tab

`settingsSection({owner, title, build})` adds a section to the shared UI APPS tab in Settings > Gameplay.

## See also

- [Changing the game's menus](../menus/changing-the-games-menus.md)
- [The library at a glance](the-library-at-a-glance.md)
