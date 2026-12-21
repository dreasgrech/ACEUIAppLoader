# How the drawer opens

What decides when the app drawer slides in and out, and why it works this way.

## A zone, not an element

There is no element at the edge that opens the drawer. One `mousemove` listener on the window opens it when the pointer is within `zone` rem of the chosen edge.

It closes after a delay, once the pointer has been outside both the zone and the panel's box.

Both are worked out from the settings and the viewport, never measured, so the mouse handlers read no layout.

## Why not an element

The first release had a 10px `<div>` the pointer had to enter. A player with a second monitor reported flying past it (2026-09-23).

An element as wide as a player might now choose would swallow every click on the HUD under it. So it is a threshold.

## Why rem

The game sets `1rem = min(width / 120, height / 67.5) px`. So 2rem, the default and the HUD's own margin, is the same slice of any 16:9 screen.

| Screen | 2rem is |
| --- | --- |
| 1080p | 32px |
| 1440p | 43px |
| 4K | 64px |

## The hint line

A thin line fades in as the pointer nears the edge. It takes no clicks.

The game hides the cursor three seconds after the last move, and shows it again only after a 100px move. So the approach to the edge is usually blind.

For four seconds after every build the line shows at full strength, so the drawer can be found at all.

## When it stays shut

- **The HUD is hidden.** That closes the drawer and keeps it closed.
- **A mouse button is held**, such as a panel being dragged to the edge.
- **The pointer jumped.** A pointer sample that jumps more than a quarter of the screen from the previous one, or repeats it, never opens the drawer.

The jump rule exists because of a second monitor. With the drawer on the left edge and a monitor on the right, the pointer leaving the game window opened it (2026-09-23). The first few jumps are logged: `[drawer] pointer jumped from ... to ...`.

## When it stays open

- **It is pinned.**
- **Its own settings pane is open**, so the panel settings can be seen changing.
- **It was opened by the hotkey.** It does not close by itself until the pointer has reached it.

Otherwise a press outside the panel closes it.

## When it is closed

It is hidden as well as moved. A drawer set in from the edge leaves no invisible strip over the screen.

## What the log says

Once, when it is built:

```
[drawer] built: right, zone 2rem (43px), 1rem = 21.33px, viewport 2560x1440, trigger hover
```

## See also

- [The app drawer's own settings](the-app-drawers-own-settings.md)
