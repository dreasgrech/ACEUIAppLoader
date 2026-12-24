# The menu pages

The pages of the game outside a session. Each entry says what the page is built from, which is the name to hook, and what is known of it.

Every page seen has the game's dialog, its notifications, its hint bar with the "hide UI" button, and its navigation, all usable. Each also has a `ks-pageheader`.

## Seen with the loader running

| Page | Built from | Parts seen (`ModelMenuState.path`) |
| --- | --- | --- |
| `intro.html` | `ks-page-intro` | `main/main` |
| `menu.html` | `ks-page-main` | `main/main` |
| `singleplayer.html` | `ks-page-singleplayer` | `singleplayer/main` |
| `multiplayer.html` | `ks-page-multiplayer`, with `ks-page-serverlist` or `ks-page-specialevents` | `multiplayer/serverlist`, `multiplayer/serverlist/freeroam`, `multiplayer/specialevents` |
| `vehicles.html` | `ks-page-vehicles`, `ks-page-vehicleselection` | `garage/vehicleselection`, `dealership/vehicleselection`, `main/main` |
| `paintshop.html` | `ks-page-paintshop` | `main/main` |
| `drivercenter.html` | `ks-page-playerinfo` | `drivercenter/main` |
| `gallery.html` | `ks-page-gallery`, `ks-page-replaygallery` | `gallery/replays` |
| `settings.html` | `ks-page-settings`, `ks-page-settings-gameplay-hud` | `settings/main`, `settings/gameplay-hud` |

- **A page is built from an outer component and often an inner one.** The inner one is the screen itself: hook `ks-page-serverlist` for the server list, not `ks-page-multiplayer`.
- **`intro.html` lasts about a second** on a normal start. It has no notifications: one shown there is never seen.
- **`menu.html` is the main menu.** A notification on start-up belongs here, not on the intro.
- **`multiplayer.html` is several screens.** The server lists and the special events are different inner components on the same page.
- **`vehicles.html` is two screens.** `garage/...` is your cars and `dealership/...` is the dealership, with the same components.
- **The paint shop opens with the game's own loading dialog up.** Wait for it before you open one of yours.
- **`settings.html` serves Settings everywhere**, and in a session it has the pause menu's component too. The UI APPS tab is on it: see [A section on the UI APPS tab](a-section-on-the-ui-apps-tab.md).

## Not reached

| Page | Built from | Why |
| --- | --- | --- |
| `drivingacademy.html` | `ks-page-academy` | its entry on the main menu, Licences, is disabled in this version |
| `simgrid.html` | `ks-page-vehiclepresetselection` | opens from a SimGrid event |
| `paintshop_legacy.html` | `ks-page-paintshoplegacy` | an older paint shop; no way to it was found |
| `partshop.html` | `ks-page-partshop` | nothing in the game's script opens it |

These are known from the game's files alone. If the game opens one of them for you, try your app there and read the log before you tell players it works.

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
