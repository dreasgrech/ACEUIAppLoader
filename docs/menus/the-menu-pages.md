# The menu pages

The pages of the game outside a session. Each entry says what the page is built from, which is the name to hook, and what is known of it.

Every one of them has the game's hint bar, with its "hide UI" button, and all but the part shop have the game's dialog.

## Seen with the loader running

| Page | Built from | Parts (`ModelMenuState.path`) |
| --- | --- | --- |
| `intro.html` | `ks-page-intro` | `main/main`; `firststart/tutorial` on a first start |
| `menu.html` | `ks-page-main`, `ks-page-playermodeselection`, `ks-page-freeroam-help` | `main/main`, `main/playermodeselection` |
| `singleplayer.html` | `ks-page-singleplayer` | `singleplayer/main`, `singleplayer/assists`, `singleplayer/garagerental` |
| `settings.html` | `ks-page-settings`, and `ks-pausemenu` in a session | `settings/main`, `settings/gameplay-hud` |

- **`intro.html` lasts about a second** on a normal start. It has no notifications: one shown there is never seen.
- **`menu.html` is the main menu.** A notification on start-up belongs here, not on the intro.
- **`settings.html` serves Settings everywhere**, from the main menu and from a session. The UI APPS tab is on it: see [A section on the UI APPS tab](a-section-on-the-ui-apps-tab.md).

## Known from the game's files

| Page | Built from | Parts |
| --- | --- | --- |
| `multiplayer.html` | `ks-page-multiplayer` | `main/serverlist` |
| `vehicles.html` | `ks-page-vehicles` | `dealership/brandselection` |
| `paintshop.html` | `ks-page-paintshop` | |
| `paintshop_legacy.html` | `ks-page-paintshoplegacy` | |
| `partshop.html` | `ks-page-partshop` | |
| `drivercenter.html` | `ks-page-playerinfo` | |
| `drivingacademy.html` | `ks-page-academy` | |
| `gallery.html` | `ks-page-gallery` | |
| `simgrid.html` | `ks-page-vehiclepresetselection` | |

The loader's script is on these pages like on the others, but nobody has yet watched an app on them. Try yours there, and read the log, before you tell players it works.

## Running on a menu page

List the page in `app.json`, then hook the component it is built from:

```js
const pages = ACEUIAppLoader.pages;

const unhook = pages.after("ks-page-singleplayer", "onTemplateLoaded", function (page) {
    const back = page.querySelector("#btnBack");    // the game's own Back button

    if (!back) { return null; }                     // the game changed: do nothing

    const button = pages.button({ label: "MY APP", onPress: openMine, owner: me.name });

    back.parentNode.insertBefore(button, back.nextSibling);

    return function () { button.remove(); };
}, { owner: me.name });
```

`#btnBack` is the id of the game's Back button on its menu pages. This placement has not been tried in the game on this page: check how it looks, and look for a better spot in the page's elements.

## Good to know

- **An app switched off is not loaded at all on a menu page.**
- **There is no drawer on the menus.** Apps are switched on the UI APPS tab.
- **A game update can rename any of this.** Find your spot by name and do nothing when it is gone.

## See also

- [The game's pages](the-games-pages.md)
- [Changing the game's menus](changing-the-games-menus.md)
- [How the game's menus are built](how-the-games-menus-are-built.md)
