# Words in code

Part of the [Glossary](glossary.md).

## An app's own life

- **Library.** The code an app calls, all under the one name `ACEUIAppLoader`. It comes in the same file as the loader.
- **App handle.** What `ACEUIAppLoader.app("<name>")` returns: the app's own object, called `me` in these pages. It carries the app's name, version, log and folder.
- **Root.** The element the loader makes for an app, `<div id="<name>">`. An app draws inside it.
- **Mount.** How an app hands the loader its start and stop functions, with `me.mount`. The loader then starts and stops the app when the player switches it.
- **Attach, detach.** The start and stop functions themselves. `attach` builds the app and returns its state; `detach` takes everything down again.
- **Reload.** The game loading a page afresh. Scripts start from nothing, so what must survive goes into storage.

## Talking to the game

- **Engine.** The game's interface engine, Coherent Gameface, and the `engine` object it gives every page. It resembles a browser and lacks parts of one.
- **Model.** A block of live data the game keeps up to date, in a global whose name starts `Model`, such as `ModelCurrentCar`.
- **Command.** A named message sent to the game, such as a request for the list of tracks. Some have an answer and some do not.
- **Request.** Sending a command and waiting for its answer. The loader keeps each app's requests apart.
- **Storage.** The game's own saved store for interface values. The loader keeps switches, settings and positions in it.

## Menus and controllers

- **Navigation.** The game's way of moving a highlight between controls with a controller or the arrow keys.
- **Focus.** The control the highlight is on.
- **Section.** A group of an app's controls that takes part in navigation.
- **Menu action.** What the game hears from a controller or key on a menu: up, down, Confirm, Back, Menu.
- **Take over.** A section receiving every menu action itself while its screen is open, with the game doing nothing of its own. From loader 0.31.0 (not released yet).

## Keeping promises

- **Contract.** The behaviour that released apps rely on, pinned by tests so that it cannot change unnoticed.
- **Baseline.** The list of every public name in a past release. Each new build is compared against it, so no name disappears.

## See also

- [The app handle](../getting-started/the-app-handle.md)
- [Reading the game's data](../guides/reading-the-games-data.md)
- [Asking the game](../guides/asking-the-game.md)
- [What we promise](../existing-mods/what-we-promise.md)
