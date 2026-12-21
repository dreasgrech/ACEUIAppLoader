# Where switches and settings are kept

The stores the loader writes an app's switch, its settings and its open windows to, and which one wins.

## Three stores

| Store | Why it is used |
| --- | --- |
| `localStorage` | read at once, so a switched-off app is hidden instantly on the Escape and resume reload |
| The HUD layout | written to disk by the game, so it survives a restart |
| The game's storage | read on every page, the menus included, and saved to disk |

## App switches

Switches are written to all three. The game's storage key is `aceuiapploader.switches`.

- **The game's storage wins when it has a record.** A switch changed in Settings is what the HUD reads next.
- **The record carries `modes`** beside the on and off map: `{ <app>: "racing" | "freeroam" }`.
- **The on and off map stays booleans**, so an older loader reads it as before.
- **A stored switch with no mode is on both HUDs**, so a choice made with an older loader is kept.

## Settings and folded sections

Kept in the game's storage under `aceuiapploader.settings`, as `{ apps: { <app>: { values, folds } } }`. The HUD layout record and `localStorage` are still written.

## When the HUD store arrives late

The HUD store appears a little after app scripts run. It is adopted when it turns up, and mirrored back into `localStorage`.

A switch flipped in the meantime wins over the copy from disk.

## When the HUD store reaches disk

The game saves the HUD store when the HUD closes. So quitting through Escape is what commits it.

## On a menu page

An app switched off is not loaded at all. On the HUD it is loaded and not started, so the drawer can switch it on at once.

## See also

- [Apps on the racing and free roam HUDs](apps-on-the-racing-and-free-roam-huds.md)
- [Keeping state](../guides/keeping-state.md)
