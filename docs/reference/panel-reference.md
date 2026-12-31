# panel reference

`ACEUIAppLoader.panel` makes an element a draggable panel that remembers where it was. Source: `src/ACEUIAppLoader.panel.js`.

Most apps do not call it directly: `me.panel(root, onFrame)` does it for you.

## Calls

| Call | What it does |
| --- | --- |
| `attach(root, options)` | makes `root` a draggable panel; returns the panel |
| `update(panel, now)` | call it every frame: it puts the panel back where the player left it |
| `detach(panel)` | takes the listeners off and shows the root |
| `moveTo(panel, x, y)` | places it at a point of the screen, in pixels, kept fully on screen; returns the `{ x, y }` it wrote |
| `savePosition(panel, dragged)` | stores where it is and returns it; `dragged` true marks a spot the player chose |
| `currentPosition(panel)` | where it is: `{ fx, fy }` as fractions of its container, with `x` and `y` as written |
| `isPosition(value)` | whether a stored value is a position |
| `attached()` | every panel attached now: `[{ root, hudId, owner, window }]` |
| `leftHeld()` | whether the left button is held anywhere on the page |
| `guardClicks(root)` | gives another element the rule that a right-click never also presses a control |
| `gameDrag()` | `{ live, carried, healed, edge }`: game widget drags carried across apps or the HUD's edge; from loader 0.32.0 (not released yet) |

| Value | What it is |
| --- | --- |
| `NO_DRAG_ATTR` | `data-nodrag`: on an element that must not start a drag, such as a button |
| `NO_RIGHT_ATTR` | `data-noright`: on a part that uses the right button itself |
| `DRAGGING_CLASS` | `dragging`: the class on the root while it is dragged |
| `DRAG_SLOP_PX` | how far a window may move and still count as a click |
| `RESTORE_WAIT_MS` | how long a panel waits for the game's HUD store before using what it has |

## Options of `attach`

| Option | What it is for |
| --- | --- |
| `hudId` | the panel's id in the game's HUD layout. Start it with `me.hudId` |
| `storageKey` | its key in `localStorage`. Start it with `me.storageKey` |
| `log` | a logger for its lines, such as `me.log` |
| `owner` | your app's name, so the drawer can outline the panel as yours |
| `onSaved(position)` | called when a position has been stored |
| `onRightClick(e)` | called on a right-button press; return `true` when you acted on it |
| `settle` | for windows: shows the root once laid out, and keeps it on screen as it grows |
| `placed` | for a spot the owner chose: restores only a position the player dragged to |

- With `settle`, a window is also kept at its share of the screen when the screen is resized.
- With `placed`, anything but a dragged position is placed afresh.

## How it behaves

Dragging, where the position is kept, and what the right button does are on their own page: [How a panel behaves](how-a-panel-behaves.md).

## A simple example

A panel attached by hand, with a loop of its own.

```js
const panel = ACEUIAppLoader.panel;

const attach = function (root) {
    const state = { panel: null, loop: null };

    state.panel = panel.attach(root, { hudId: me.hudId, storageKey: me.storageKey, log: me.log, owner: me.name });
    state.loop = ACEUIAppLoader.loop.start(function (now) {
        panel.update(state.panel, now);         // every frame: without it the stored position is never restored
    }, me.name);

    return state;
};

const detach = function (state) {
    ACEUIAppLoader.loop.stop(state.loop);
    panel.detach(state.panel);
};
```

`me.panel(root, onFrame)` is these lines, written for you.

## An advanced example

Two panels in one app, a right-click that opens the options window, and a button that puts the panel back.

```js
const panel = ACEUIAppLoader.panel;

const main = panel.attach(root, {
    hudId: me.hudId,
    storageKey: me.storageKey,
    log: me.log,
    owner: me.name,
    onSaved: function (position) { me.log("now " + Math.round(position.fx * 100) + "% across the screen"); },
    onRightClick: function () { return ACEUIAppLoader.settings.rightClick(me.name, root); }
});

// a second panel of the same app, under ids of its own
const second = panel.attach(gauges, {
    hudId: me.hudId + "_gauges",
    storageKey: me.storageKey + ".gauges",
    owner: me.name
});

// a button inside the panel must press, not start a drag
resetButton.setAttribute(panel.NO_DRAG_ATTR, "");
resetButton.addEventListener("click", function () {
    panel.moveTo(main, 100, 100);               // a point of the screen, in pixels
    panel.savePosition(main, false);            // keep it; true would mark it as the player's own choice
});

const tick = function (now) {
    panel.update(main, now);
    panel.update(second, now);
};

const where = function () { return panel.currentPosition(main); };

const cleanUp = function () {
    panel.detach(main);
    panel.detach(second);
};
```

## See also

- [How a panel behaves](how-a-panel-behaves.md)
- [Highlighting your app from the drawer](../surfaces/highlighting-your-app-from-the-drawer.md)
- [Right-click and the options window](../surfaces/right-click-and-the-options-window.md)
- [The library at a glance](the-library-at-a-glance.md)
