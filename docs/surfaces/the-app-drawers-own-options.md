# The app drawer's own options

OPTIONS in the drawer's header opens the drawer's own options window. Changes apply at once.

![The app drawer's options window on the HUD, with the red box down the right edge showing the zone that opens the drawer](https://github.com/user-attachments/assets/dd56d4e9-b7ad-4843-81a4-cd79b44df6f2)

## Opening

| Setting | Default | What it is |
| --- | --- | --- |
| `zone` | 2rem (1 to 10) | how near the edge the pointer must come |
| `extent` | full | the full edge, or its upper, middle or lower third |
| `trigger` | hover | hover, a left click at the edge, or the hotkey only |
| `dwell` | 0 ms | how long the pointer must stay in the zone |
| `closeDelay` | 350 ms | how long after the pointer leaves it closes |
| `toggleKey` | unbound | a key that opens and closes it |
| `pinned` | off | always open, at once and after every reload |
| `hint` | near | the hint line: off, when near, or always |

- With `trigger` on hotkey only and no key bound, hover applies.
- `dwell` is 0 because a flick to the edge has no dwell to give.
- Pressing Delete while the `toggleKey` control waits unbinds it.
- The header's PIN flips `pinned`. Closing a pinned drawer with the toggle key unpins it.

## Panel

| Setting | Default | What it is |
| --- | --- | --- |
| `side` | right | right or left |
| `triple` | off | experimental: the edge a third of the way in, for a spanned triple |
| `offset` | 0rem | further in from that edge |
| `width` | 15rem (10 to 30) | the panel's width |
| `top`, `bottom` | 4rem | insets from the top and bottom |
| `scale` | 1 | one font size on the panel |
| `opacity` | 0.92 | how solid the panel is |
| `motion` | slide | slide, fade, or none |

- `triple` assumes the HUD page spans all three screens. That is unconfirmed on a real rig.
- With `offset`, the edge line is clamped to the near 45% of the screen.
- `top` and `bottom` are clamped to leave 10rem of panel.
- `fade` moves nothing. It is for a machine where the slide stutters.

## Apps

| Setting | Default | What it is |
| --- | --- | --- |
| `rightClick` | on | a right-click on an app opens its options window, and shuts it |
| `highlight` | on | pointing at a row outlines that app on the screen; see [Highlighting your app from the drawer](highlighting-your-app-from-the-drawer.md) |
| `fastLoad` | off | loads apps faster, an experiment, from loader 0.31.0 (not released yet) |
| `developer` | off | lists the developer tools, from loader 0.31.0 (not released yet) |
| `gameApps` | on | lists the game's own apps below yours, from loader 0.31.0 (not released yet); see [The game's apps in the drawer](the-games-apps-in-the-drawer.md) |

Off switches it off for every app at once. See [Right-click and the options window](right-click-and-the-options-window.md).

## The red box

While the options window is open, the zone itself is drawn on the screen as a red box. Changing the zone, the extent, the side or the offset shows the area that opens the drawer, not a number.

## It cannot be lost

Every value is clamped again when applied, so no stored value can put the drawer where it cannot be reached.

`ACEUIAppLoader.drawer.resetSettings()`, from the dev console, is the escape hatch.

## For app authors

The drawer declares these through `ACEUIAppLoader.settings`, under the name `acedrawer`, like any app.

## See also

- [The app drawer](the-app-drawer.md)
- [How the drawer opens](how-the-drawer-opens.md)
