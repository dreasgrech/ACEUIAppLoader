# The game's widgets in the drawer

> [!WARNING]
> **Not released yet.** This page describes loader 0.31.0. In the loader you can download today the drawer lists apps only.

The drawer lists the game's own HUD widgets under **GAME WIDGETS**, below the apps. Each row is a switch.

They are the game's switches, not the loader's. The same ones are in the game's Settings, under Gameplay, and either place changes both.

## Which widgets

| On the racing HUD | On the free roam HUD |
| --- | --- |
| damage, delta, lap time, radar, session banner | damage, delta, activity timer, radar, session banner |
| speedometer, track map, tyres, chat | speedometer, mini map, tyres, chat |

The names in the drawer are the game's own, in the player's language. Pointing at a row outlines that widget in red, as it does for an app.

## What a switch does

- **A widget on the screen** is shown or hidden at once.
- **A widget the game has not made** is switched in the game's record only. Chat exists only in multiplayer, and the free roam timer only during an activity.
- **The radar and the chat**, when they started switched off, are not on the page at all: the game takes them off. Switched on then, they are back after the next pause, and the row says so.
- **The track map** comes back at the size it had.

The game saves the choice when it pauses, as it does for its own Settings.

## Switching it off

The drawer's options have **List the game's own widgets**. Off, the group is gone; the widgets stay as they are.

## From a script

| Call | What it does |
| --- | --- |
| `drawer.gameWidgetOn(id)` | whether the game has the widget on; `null` off the HUD, or for a widget this HUD does not have |
| `drawer.setGameWidget(id, on)` | switches it as the game's Settings would; returns whether it is on, or `null` |
| `drawer.toggleGameWidget(id)` | flips it; returns the same |
| `drawer.GAME_WIDGETS` | the list: `id`, the game's `label`, a `title`, and the `huds` it is on |

```js
const drawer = ACEUIAppLoader.drawer;

if (drawer.gameWidgetOn("tyres")) { drawer.setGameWidget("tyres", false); }
```

An app that hides a game widget its own way, with a stylesheet for instance, is not seen by these calls. They say what the game's own switch says.

## See also

- [The app drawer](the-app-drawer.md)
- [The app drawer's own options](the-app-drawers-own-options.md)
- [Names on the drawer's parts](names-on-the-drawers-parts.md)
