# The game's apps in the drawer

Needs loader 0.31.0 or newer.

The drawer lists the game's own HUD apps under **GAME APPS**, below yours: the speedometer, the tyres, the map and the rest, which the game calls widgets. Each row is a switch.

They are the game's switches, not the loader's. The same ones are in the game's Settings, under Gameplay, and either place changes both.

![The lower part of the drawer: a pack's apps, then GAME APPS with a switch for each of the game's own apps, then DEVELOPER APPS](../images/drawer-game-apps.jpg)

## Which ones

The list is the game's own: the drawer reads the rows the game's Settings offers, so one the game adds is listed without a loader update. If that list cannot be read, the drawer uses the one it was built with.

| On the racing HUD | On the free roam HUD |
| --- | --- |
| damage, delta, lap time, radar, session banner | damage, delta, activity timer, radar, session banner |
| speedometer, track map, tyres, chat | speedometer, mini map, tyres, chat |

The names in the drawer are the game's own, in the player's language. Pointing at a row outlines that one in red, as it does for an app of yours.

![Pointing at Speedometer under GAME APPS tints the game's speedometer red on the HUD](../images/game-app-highlight.jpg)

## What a switch does

- **One that is on the screen** is shown or hidden at once.
- **One the game has not made** is switched in the game's record only. Chat exists only in multiplayer, and the free roam timer only during an activity.
- **The radar and the chat**, when they started switched off, are not on the page at all: the game takes them off. Switched on then, they are back after the next pause, and the row says so.
- **The track map** comes back at the size it had.

The game saves the choice when it pauses, as it does for its own Settings.

## Switching it off

The drawer's options have **List the game's own apps**. Off, the group is gone; they stay as they are.

## From a script

| Call | What it does |
| --- | --- |
| `drawer.gameAppOn(id)` | whether the game has it on; `null` off the HUD, or for one this HUD does not have |
| `drawer.setGameApp(id, on)` | switches it as the game's Settings would; returns whether it is on, or `null` |
| `drawer.toggleGameApp(id)` | flips it; returns the same |
| `drawer.gameApps()` | the list in use: `id`, the game's `label`, a `title`, and the `huds` it is on |
| `drawer.GAME_APPS` | the list the drawer was built with, used when the game's cannot be read |

```js
const drawer = ACEUIAppLoader.drawer;

if (drawer.gameAppOn("tyres")) { drawer.setGameApp("tyres", false); }
```

An app that hides one of them its own way, with a stylesheet for instance, is not seen by these calls. They say what the game's own switch says.

## See also

- [The app drawer](the-app-drawer.md)
- [The app drawer's own options](the-app-drawers-own-options.md)
- [Names on the drawer's parts](names-on-the-drawers-parts.md)
