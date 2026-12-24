# Words for what you install

Part of the [Glossary](glossary.md).

## Mods and apps

- **Mod.** Anything a player adds to the game that the game did not come with. The loader is a mod, and so is every app.
- **Existing mod.** A mod that changes the game's interface by itself, by replacing one of the game's files. It was written without the loader, and may or may not work beside it.
- **Loader.** ACE UI App Loader: the mod that finds the installed apps and starts them on each of the game's pages. It does nothing visible alone, apart from the drawer and the UI APPS tab.
- **App.** A piece of interface that the loader loads: a folder holding an `app.json` and the files it lists. An app replaces none of the game's files, so many apps work side by side.
- **Player app.** An app meant for playing: a pedal graph, a delta bar. It is listed in the drawer for everyone.
- **Developer app.** An app meant for people who write apps. It stays hidden until DEVELOPER APPS is switched on, at the foot of the drawer.
- **Built-in tool.** A developer app that comes inside the loader: the Dev Console, the Capabilities Probe and the UI Profiler.
- **Pack.** Several apps shipped together under one marker. A pack is a folder with an `app.json` that lists its apps; each app keeps its own folder.

## Files and folders

- **App folder.** Where an app's files live: `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\<name>\`. The folder's name is the app's name.
- **`app.json`.** The file in an app folder that says what the app is: its version, title, scripts, styles and the pages it runs on.
- **Marker.** An empty file, `Saved Games\ACE\Video\ACEUIAppLoader-<name>.settingspreset`, that tells the loader an app or a pack is installed. No marker, no app: the game cannot list a folder.
- **Package.** A `.kspkg` file in `Saved Games\ACE\mods`: the game's own archive format. The loader is one package, `ACEUIAppLoader.kspkg`.
- **Override.** A file in a package that the game uses in place of its own file of the same path. The loader overrides two files; an app overrides none.

## The two downloads

- **Normal download.** The loader's zip that almost every player should take.
- **Alternate download.** The same loader, packed another way, for the few installs where the normal one does not start. Its name ends `-alternate`. It is not a newer or older version.

## See also

- [Installing the loader](../players/installing-the-loader.md)
- [Your first app](../getting-started/your-first-app.md)
- [A pack of apps](../getting-started/a-pack-of-apps.md)
