# Naming your app

An app's name is its folder's name. Pick one that no other author will pick, and never change it.

```
mods\uiresources\ACEUIAppLoader\ringmate-laps\
Video\ACEUIAppLoader-ringmate-laps.settingspreset
```

The example is an app of [RingMate](https://github.com/Kwaarckmoon/RingMate) by Kwaarckmoon.

## What the name is used for

| Where | Example for `ringmate-laps` |
| --- | --- |
| the app's folder | `ACEUIAppLoader\ringmate-laps\` |
| its marker file | `ACEUIAppLoader-ringmate-laps.settingspreset` |
| its root element's id | `#ringmate-laps` |
| the handle you ask for | `ACEUIAppLoader.app("ringmate-laps")` |
| everything the loader stores for it | its position, its switch, its options, what it `remember`s |

## Put your own prefix on it

Start the name with something that is yours: your handle, or the name of your pack.

| Instead of | Use |
| --- | --- |
| `laps` | `ringmate-laps` |
| `tyres` | `ringmate-tyres` |
| `map` | `yourname-map` |

A plain word is the first name the next author will think of as well.

## What happens when two apps share a name

The loader cannot tell them apart. To it, the second one is the first at a new version.

- **The second zip is merged into the same folder.** Its files replace the first app's where the names match.
- **The player ends up with one app**, usually the second.
- **It inherits the first app's saved state**: where its panel was, whether it was switched on, and stored values with the same key.
- **Nothing is reported** up to loader 0.30.0. The log shows an ordinary load.

From loader 0.31.0, an app that names its author lets the loader tell the player. See [When an app takes over a name](when-an-app-takes-over-a-name.md).

## Rules for a name

- Letters, digits, `_`, `.` and `-`, starting with a letter or a digit. Anything else is ignored, with a line in the log.
- Lower case. Windows treats `MyApp` and `myapp` as one folder.
- Not `capabilities`, `devconsole` or `profiler`: the loader's own tools use those, and an installed app of that name replaces them.

## Do not rename a released app

Everything a player has saved for your app is kept under its name. Rename the folder and they start again from your defaults.

If `app.json` has a `name` key, it must equal the folder's name, or the app is skipped. That catches a folder renamed by accident.

## See also

- [The app.json file](app-json.md)
- [A pack of apps](a-pack-of-apps.md)
- [Your first app](your-first-app.md)
- [Keeping state](../guides/keeping-state.md)
