# Where a window opens

The options that place a window, and what the loader does to keep it on the screen.

## Options of `open`

All are optional.

| Option | What it is |
| --- | --- |
| `title` | the text in the title bar |
| `width` | the window's width |
| `left`, `top` | the opening spot, from the near edges |
| `right`, `bottom` | the opening spot, measured from the far edges |
| `placed` | the spot was chosen on purpose |
| `onOpen(win)` | called when it opens |
| `onClose(id)` | called when it closes |
| `onRightClick(e)` | a right press on the window; return true when it acted |

`right` and `bottom` set the opening spot only. Once shown, the window keeps its left and top, and grows right and down.

## A stored position wins

A position stored for the window wins over all of these options.

## `placed`

Use `placed` when you chose the spot on purpose, such as beside the thing that opened it.

- Once laid out, the window is kept on screen and that spot is stored.
- The next `placed` open places it afresh.
- Only a position the player dragged it to wins over a `placed` spot.

## Staying on the screen

- **A window is hidden until it is laid out.** A read does not force layout in the game. Off the HUD page it does not wait for a HUD store.
- **It is moved back inside the screen** when its content grows past an edge.
- **It goes back to its own spot** when the content shrinks again.
- **After a resize of the game window**, it is put at the same share of the screen.

None of this happens while the UI is hidden. Nothing is stored then either, and a drag released then counts for nothing.

## After a reload

A restored, placed or dragged window comes back at the same share of the screen.

A window opened at a rem, px, `right` or `bottom` spot with nothing stored has that spot measured again.

## Dragging

Dragging and position come from `ACEUIAppLoader.panel`, which settles a restored position over a few frames. One shared frame loop runs while any window is open, and stops when the last one closes.

A window moved no more than two pixels is a click, and goes back where it was.

## If the store is not there

A write to the HUD store that throws is logged, and the change is kept in `localStorage` only. That is a store not there yet; its record is adopted when it arrives.

## See also

- [Windows](windows.md)
- [panel reference](../reference/panel-reference.md)
