# The game's pages

The game's whole interface is nineteen web pages. The loader runs on all but one, and an app runs on the pages its `app.json` lists.

This is the list for game 0.10.2, taken from the game's own files. "Seen" means the loader has been watched running there in the game (last on 2026-12-24). "By hand" means no player can reach the page, and it was opened with the Capabilities Probe.

## In a session

| Page | What it is | Seen |
| --- | --- | --- |
| `hud.html` | the HUD, in the car and in the pits | yes |
| `ingame.html` | the pause menu, the pit menu, view settings, the free roam map | yes |
| `replay.html` | the replay | yes |
| `driverlabels.html` | not a screen: the name plates drawn over other cars | yes |

Details: [The pages of a session](the-pages-of-a-session.md).

## The menus

| Page | What it is | Seen |
| --- | --- | --- |
| `intro.html` | the splash screen at start-up | yes |
| `menu.html` | the main menu | yes |
| `singleplayer.html` | single player: the event, assists, garage rental | yes |
| `multiplayer.html` | multiplayer: the server lists | yes |
| `settings.html` | Settings, in the menus and in a session alike | yes |
| `vehicles.html` | your cars and the dealership | yes |
| `paintshop.html` | the paint shop | yes |
| `drivercenter.html` | the driver's profile | yes |
| `gallery.html` | the gallery of replays | yes |
| `drivingacademy.html` | licences; its entry on the main menu is disabled in this version | by hand |
| `simgrid.html` | choosing a livery before joining a SimGrid event | by hand |
| `paintshop_legacy.html` | an older paint shop; an empty shell now | by hand |
| `partshop.html` | a part shop; an empty shell that nothing opens | by hand |

Details: [The menu pages](the-menu-pages.md) and [Pages no player can reach](pages-no-player-can-reach.md).

## Not screens

| Page | What it is | Seen |
| --- | --- | --- |
| `empty.html` | an empty page the game shows between others | by hand |
| `blank.html` | a file with nothing in it; the one page the loader is not on | |

## Choosing your pages

```json
{ "version": "1.0.0", "scripts": ["myapp.js"], "pages": ["hud.html", "ingame.html"] }
```

- **Leave `pages` out for the HUD alone.** That is what most apps want.
- **List a menu page by its file name** to run there.
- **`"*"` is every page, `driverlabels.html` and `empty.html` included.** An app that draws something should name its pages.
- **An app is started afresh on each page.** Nothing in memory carries over; see [Keeping state](../guides/keeping-state.md).

## Which page am I on?

```js
ACEUIAppLoader.page                 // "ingame.html"
window.ModelMenuState.path          // "pause", "pitlane/main": the part of the page that is showing
```

One page file holds several screens. `ingame.html` is the pause menu and the pit menu both: `ModelMenuState.path` says which.

## See also

- [Changing the game's menus](changing-the-games-menus.md)
- [The app.json file](../getting-started/app-json.md)
