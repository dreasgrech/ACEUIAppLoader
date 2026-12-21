# Apps on the racing and free roam HUDs

The HUD page carries one of two HUDs: racing or free roam. An app can be shown on both, or limited to one.

## Where an app shows

Each app has a place: `off`, `on`, `racing` or `freeroam`.

- **The app's default** is `show` in its `app.json`: `on`, `off`, `racing` or `freeroam`.
- **The player's choice replaces it.** Once the player changes an app's switch, that is its place.

## The drawer's switch is for the HUD it is on

| In the drawer | Result |
| --- | --- |
| off | off on this HUD; still on for the other one |
| on | this HUD is added; an app that was fully off shows here only |

So an off and on in the drawer puts back what UI APPS set. Fully off is set in UI APPS.

## Before the game has said which HUD it is

Every switched-on app starts. Every switch is applied again the moment the mode is known.

## Settings are shared by both HUDs

App settings and folded sections are kept in the game's storage, which every page reads.

The first time the game's storage has no record for an app, the HUD layout's record is carried over, the racing layout's first.

## Positions are per HUD

A panel's position is kept per HUD. On a HUD that has never placed a panel, it starts where the other HUD has it.

## For app authors

| Name | What it is |
| --- | --- |
| `drawer.placeOf(name)` | the app's place, one of `PLACES` |
| `drawer.setSwitches(...)` | takes places as well as booleans |
| `drawer.currentMode()` | the HUD this page is, or null |
| `loader.defaultShow(name)` | the app's `show` from its `app.json` |

- `currentMode()` is null off the HUD, and before the game has said.
- The game tells the page which HUD it is in `ModelUIState.gamemode`: `timing` or `freeroam`.

## See also

- [Where switches and settings are kept](where-switches-and-settings-are-kept.md)
- [The app drawer](the-app-drawer.md)
