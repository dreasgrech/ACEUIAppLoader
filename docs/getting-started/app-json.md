# The app.json file

The one file that describes an app. It holds only what cannot be worked out from the folder.

```json
{ "version": "0.4.0", "styles": ["myapp.css"], "scripts": ["myapp.js"] }
```

## Keys

| Key | What it is | Default |
| --- | --- | --- |
| `version` | the app's version | |
| `scripts` | script files, run in order | |
| `styles` | stylesheets | none |
| `title` | the app's name as players see it: in the drawer, on the UI APPS tab, on its notifications and dialogs | the folder's name |
| `author` | who made the app; see [When an app takes over a name](when-an-app-takes-over-a-name.md). Needs loader 0.31.0 (not released yet); older loaders ignore it | none |
| `pages` | the pages to load on; `"*"` means every page | `["hud.html"]` |
| `files` | other files the app fetches itself, such as a `.wasm`. Read by the install tool only: the loader ignores it | none |
| `show` | where the app shows until the player chooses: `"on"`, `"off"`, `"racing"`, `"freeroam"`; see [the two HUDs](../surfaces/apps-on-the-racing-and-free-roam-huds.md) | `"on"` |
| `root` | `false` for no root element | a root is made |
| `developer` | `true` for a tool, shown only with developer apps switched on | `false` |
| `apps` | a list of app names: makes the folder [a pack of apps](a-pack-of-apps.md), not an app | |
| `name` | must equal the folder's name if given; see [Naming your app](naming-your-app.md) | the folder's name |

## Good to know

- **Scripts are classic scripts.** They run in the order listed, and the loader waits for each before adding the next.
- **`files` are copied by the install tool and never loaded for you.** Fetch them yourself from `me.base`.

## Never request a URL that could be a folder

The game accepts a folder as a file and then crashes opening it. Three launches proved it.

- Fetch `me.base + "name.ext"` and nothing else.
- Never build a path from anything a player could have typed.
- Never ask for a name without an extension.

A missing file is harmless: one warning in the log. A folder is fatal. The loader itself only ever asks for the plain file names an `app.json` lists, and refuses any name with a separator in it.

## See also

- [Your first app](your-first-app.md)
- [Naming your app](naming-your-app.md)
- [A pack of apps](a-pack-of-apps.md)
- [Changing the game's menus](../menus/changing-the-games-menus.md) for apps that run on pages other than the HUD
