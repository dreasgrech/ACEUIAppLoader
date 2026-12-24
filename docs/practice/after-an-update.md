# After an update

What can change under your app when the loader or the game is updated, and how to write an app that takes it calmly.

## A loader update

It is meant to change nothing for you.

- **No name is removed, renamed or retyped,** and behaviour that released apps rely on is kept. See [What we promise](../existing-mods/what-we-promise.md).
- **New things are added.** Test for the part you want before you use it:

```js
if (ACEUIAppLoader.nav && typeof ACEUIAppLoader.nav.section === "function") {
    joinNavigation();
}
```

- **Say "loader 0.30.0 or newer" in your readme,** never one exact version.

## A game update

The game promises an app nothing. Three things can change with a version:

- **The game's data.** A field of a `Model` can be renamed or go.
- **The game's pages.** A component, an id or a class on a menu can be renamed. Game 0.10.1 split the HUD in two, racing and free roam.
- **The game's commands.** What the game answers to, and with what.

A small patch, such as 0.10.1 to 0.10.2, has not broken apps so far.

## Writing for it

- **Check a thing is there before you read it.** A missing field should show "-", not throw every frame.
- **Find your place on a page by name, and do nothing when it is gone.** An app that is missing is better than one that breaks a menu.
- **Give every request to the game an answer for "no reply".**
- **Keep what you take from the game in one place in your code,** so a rename is one change.

```js
const car = window.ModelCurrentCar;
const speed = car && typeof car.display_speed_kmh === "number" ? Math.round(car.display_speed_kmh) + " km/h" : "-";
```

## After the game updates: a short check

1. **Start the game and read the log** for errors under your app's title.
2. **Drive on both HUDs,** racing and free roam.
3. **Pause and resume.** Is your state still there?
4. **Open each menu page you add to.** Is your part still where it was?
5. **Use each thing that asks the game something.**

The loader itself may need a new release after a larger game update. The player then sees a red strip on the HUD, and your app still loads. See [When the game updates](../internals/when-the-game-updates.md).

## See also

- [Reading the game's data](../guides/reading-the-games-data.md)
- [Changing the game's menus](../menus/changing-the-games-menus.md)
- [Testing your mod](../existing-mods/testing-your-mod.md)
