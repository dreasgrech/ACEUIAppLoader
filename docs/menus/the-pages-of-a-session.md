# The pages of a session

The four pages the game uses once you are at a track. Each entry says what the page is, what it is built from, and what an app can do there.

## `hud.html`: the HUD

What you see while driving and while sitting in the pits.

- **Built from** `ks-hud` (racing) or `ks-hud-freeroam` (free roam), and `ks-nameplates`.
- **It has** the game's dialog and notifications. It has no hint bar.
- **This is where apps live.** The app drawer is here and nowhere else.
- **It is reloaded every time the player pauses and resumes.** Your app starts again each time; what it must remember goes into storage.
- **In the car the keyboard sends no menu directions**, since the arrow keys move the seat. A controller's D-pad does.

An app with no `pages` in its `app.json` runs here.

## `ingame.html`: the menus of a session

Everything that opens over the session.

| The part showing (`ModelMenuState.path`) | What it is |
| --- | --- |
| `pause` | the pause menu |
| `pitlane/main` | the pit menu and the setup screens |
| `viewsettings/main` | the view settings |
| `freeroam-map` | the free roam map |
| `freeroam/help` | the free roam help |
| `event` | the event screen |

- **Built from** `ks-ingame`, `ks-pausemenu` and `ks-freeroam-tabs`.
- **It has** the dialog, notifications and the hint bar.
- **The HUD page is gone while this one is up.** An app that should show on the pause menu must list this page.

A button of your own in the pause menu:

```js
ACEUIAppLoader.pages.after("ks-pausemenu", "onTemplateLoaded", function (menu) {
    // find your spot by an id or a class, and do nothing when it is not there
});
```

The full example is on [Changing the game's menus](changing-the-games-menus.md).

## `replay.html`: the replay

- **Built from** `ks-page-replay`.
- **It has** the dialog and the hint bar.
- **Two parts:** `main/inpitlane` and `main/insession`.

Not yet watched in the game with the loader. Try your app there before you tell players it works.

## `driverlabels.html`: the name plates

Not a screen. It is a tall sheet of name plates, 768 by 4096 pixels, which the game draws over the other cars.

- **It has none of the game's components:** no dialog, no navigation, no hint bar.
- **The loader runs there**, because the page loads the same script as every other.
- **An app has no business on it**, unless changing the plates is what it is for. `"pages": ["*"]` puts your app there too.

## See also

- [The game's pages](the-games-pages.md)
- [The menu pages](the-menu-pages.md)
- [Apps on the racing and free roam HUDs](../surfaces/apps-on-the-racing-and-free-roam-huds.md)
