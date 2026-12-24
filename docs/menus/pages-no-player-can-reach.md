# Pages no player can reach

> [!WARNING]
> **Not released yet.** The keys used here come with the Capabilities Probe of loader 0.31.0, which is not out.

Five of the game's nineteen pages are in its files, and no button leads to them in game 0.10.2. They still matter: an app with `"pages": ["*"]` is loaded on them too.

## Opened by hand

From the main menu, with the keys of the [Capabilities Probe](../tools/the-capabilities-probe.md). The loader ran on every one.

| Page | What showed | Dialog | Notifications |
| --- | --- | --- | --- |
| `drivingacademy.html` | a "Driving Academy/Licences" header with Back and Assists, and no licences listed | yes | yes |
| `simgrid.html` | a "Livery Selection" screen with Back, Confirm, Configure and Connect to server | yes | yes |
| `paintshop_legacy.html` | the garage and an empty hint bar | yes | yes |
| `partshop.html` | the garage and an empty hint bar | no | yes |
| `empty.html` | nothing; Back does nothing | not looked at | not looked at |

- **`drivingacademy.html` is built from** `ks-page-academy`. Its entry on the main menu, Licences, is disabled in this version.
- **`simgrid.html` is built from** `ks-page-vehiclepresetselection`. Opened without an event, the game's own script logged two errors.
- **The two shops are shells.** Their pages name `ks-page-paintshoplegacy` and `ks-page-partshop`, and the game's script has neither. Nothing on them answers Back.
- **`partshop.html` has no `ks-modaldialog`**, so no dialog can be shown there.

An app with `"pages": ["*"]` runs on all of these. If the game one day opens one for players, try your app there before you say it works.

## See also

- [The game's pages](the-games-pages.md)
- [The menu pages](the-menu-pages.md)
- [The Capabilities Probe](../tools/the-capabilities-probe.md)
