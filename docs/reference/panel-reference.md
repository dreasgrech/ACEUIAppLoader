# panel reference

`ACEUIAppLoader.panel` makes an element a draggable panel that remembers where it was. Source: `src/ACEUIAppLoader.panel.js`.

Most apps do not call it directly: `me.panel(root, onFrame)` does it for you.

```js
const panel = ACEUIAppLoader.panel.attach(root, { hudId: me.hudId, storageKey: me.storageKey, log: me.log });

// every frame, from your own loop: without this the stored position is never restored
ACEUIAppLoader.panel.update(panel, now);

// in detach
ACEUIAppLoader.panel.detach(panel);
```

## Options of `attach`

`{hudId, storageKey, log, onSaved, onRightClick, settle, placed}`.

| Option | What it is for |
| --- | --- |
| `settle` | for windows: shows the root once laid out, and keeps it on screen as it grows |
| `placed` | for a spot the owner chose: restores only a position the player dragged to |

- With `settle`, a window is also kept at its share of the screen when the screen is resized.
- With `placed`, anything but a dragged position is placed afresh.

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

- [The app handle](../getting-started/the-app-handle.md)
- [What the library already does](../getting-started/what-the-library-already-does.md#the-right-mouse-button)
