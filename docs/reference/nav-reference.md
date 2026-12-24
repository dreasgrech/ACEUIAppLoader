# nav reference

`ACEUIAppLoader.nav` puts an app's own screen into the game's pad and keyboard navigation. Needs loader 0.30.0 or newer. Source: `src/ACEUIAppLoader.nav.js`.

Start with [Joining the game's navigation](../guides/joining-the-games-navigation.md).

| Name | What it is |
| --- | --- |
| `section(owner, options)` | makes a section out of an app's elements; returns a handle |
| `available()` | whether this page has the game's navigation |
| `leaveOwner(owner)` | leaves every section of an app; the loader calls it when it stops one |
| `names()` | the names of the sections made and not left, oldest first |
| `takingOver()` | the name of the section that has the menu actions at this moment, or `""`. Needs loader 0.31.0 (not released yet) |
| `RESTRICTIONS` | the three values `restrict` takes |
| `SECTION_PREFIX` | what every section's name starts with |

## Options of `section`

`{ selector, restrict, defaultElement, id, onCancel, onConfirm }`. See [the guide](../guides/joining-the-games-navigation.md#options).

From loader 0.31.0 (not released yet) also `{ takeOver, onAction }`. See [Taking over the menu actions](../guides/taking-over-the-menu-actions.md).

## The handle

`{ name, focus(target), refresh(), leave(), held() }`, and from loader 0.31.0 (not released yet) `takenOver()`.

## A section's name

`aceuiapploader.<owner>`, or `aceuiapploader.<owner>.<id>` with the `id` option. `owner` is the app's name.

A section made again under the same name replaces the one before.

## What it adds to every page

One listener for the game's menu actions and two on the window, when the library loads. They do nothing until an app makes a section.

From loader 0.31.0 (not released yet): while a section that takes over exists, the game's `ksUI.spatialNavigationActive` is a property the loader answers for. It is an ordinary value again a moment after the last such section is left.

## See also

- [How the game's navigation works](../guides/how-the-games-navigation-works.md)
- [The library at a glance](the-library-at-a-glance.md)
