# How a panel behaves

What a panel made with `me.panel` or [`ACEUIAppLoader.panel`](panel-reference.md) does with the mouse, and where it keeps its position.

## Dragging

- **Left button, inside the HUD container, clamped.**
- **A small move is a click.** A window moved within `DRAG_SLOP_PX` goes back.
- **`data-nodrag`** on a descendant keeps it from starting a drag.

## Where the position is kept

- **As fractions of the screen.**
- **In `localStorage` at once, and in the HUD store.** The HUD store has the last word, in `update(panel, now)`.
- **The panel is hidden until its stored position is applied.**
- **A window prefers a position the player dragged it to**, from either store.

`savePosition(panel, dragged)` marks a position as `dragged`. While the container has no size (the UI is hidden) it stores nothing and returns null.

`moveTo` returns the `{ x, y }` it wrote.

## The right mouse button

A right-button press calls `onRightClick(e)`, except:

- inside `data-noright` (`NO_RIGHT_ATTR`), the root included;
- after a `preventDefault` inside the panel;
- while the left button is held (`leftHeld()`).

A browser's own menu is kept off only when `onRightClick` returned true, or the left button is held.

## The click after a right or middle press

The click that follows the release of a middle or right press made on the panel presses nothing inside it, outside `data-noright`.

`guardClicks(root)` gives another element that rule, as the app drawer uses. It returns a release that works once.

## Stopping

`detach` releases the panel's listeners.

## See also

- [panel reference](panel-reference.md)
- [Right-click and the options window](../surfaces/right-click-and-the-options-window.md)
