# nav reference

`ACEUIAppLoader.nav` puts an app's own screen into the game's controller and keyboard navigation. Needs loader 0.30.0 or newer. Source: `src/ACEUIAppLoader.nav.js`.

Start with [Joining the game's navigation](../guides/joining-the-games-navigation.md).

## Calls

| Call | What it does |
| --- | --- |
| `section(owner, options)` | makes a section out of an app's elements; returns a handle. It never throws |
| `available()` | whether this page has the game's navigation |
| `leaveOwner(owner)` | leaves every section of an app; the loader calls it when it stops one |
| `names()` | the names of the sections made and not left, oldest first |
| `takingOver()` | the name of the section that has the menu actions now, or `""`. Loader 0.31.0 (not released yet) |
| `RESTRICTIONS` | the three values `restrict` takes |
| `SECTION_PREFIX` | what every section's name starts with: `"aceuiapploader."` |

## Options of `section`

| Option | What it is |
| --- | --- |
| `selector` | which elements, as a CSS selector. Required. Keep it to your own app: `"#myapp .item"` |
| `restrict` | `"self-first"` (the default), `"self-only"` for a screen of its own, or `"none"` |
| `defaultElement` | a selector for the element the section is entered at the first time |
| `id` | a second word for the section's name, for an app with more than one |
| `onCancel()` | called on every Back while the section exists. Return `true` when you took it |
| `onConfirm(element)` | called on Confirm on one of your elements, in place of the press the loader sends |
| `takeOver`, `onAction(word)` | loader 0.31.0 (not released yet): see [Taking over the menu actions](../guides/taking-over-the-menu-actions.md) |

## The handle

| Call | What it does |
| --- | --- |
| `name` | the section's name: `aceuiapploader.<owner>`, or `aceuiapploader.<owner>.<id>` |
| `focus(target)` | focuses one of your elements, or the section with nothing given; tries again for a moment while the page lays it out |
| `refresh()` | after adding elements: makes the new ones able to take focus |
| `leave()` | takes the section away, for good |
| `held()` | whether the game's navigation holds the section now |
| `takenOver()` | whether it takes the menu actions over on this page. Loader 0.31.0 (not released yet) |

A section made again under the same name replaces the one before.

## A simple example

A screen that opens, takes the focus, and closes on Back.

```js
let screen = null;

const close = function () {
    box.style.display = "none";

    if (screen) { screen.leave(); screen = null; }
};

const open = function () {
    box.style.display = "";
    screen = ACEUIAppLoader.nav.section(me.name, {
        selector: "#mybox .item",
        restrict: "self-only",
        onCancel: function () { close(); return true; }
    });
    screen.focus();
};
```

## An advanced example

A list whose rows change, a Confirm handled by the app, a second section under its own name, and a page without navigation coped with.

```js
const nav = ACEUIAppLoader.nav;

if (!nav.available()) { me.log("no navigation on " + ACEUIAppLoader.page + ": mouse only"); }

const list = nav.section(me.name, {
    selector: "#mybox .row",
    id: "list",
    defaultElement: "#mybox .row.current",       // entered here the first time
    onConfirm: function (row) { choose(row.getAttribute("data-id")); },
    onCancel: function () { return closeBox(); }  // closeBox returns true when it closed something
});

// a second section of the same app, under a name of its own
const buttons = nav.section(me.name, { selector: "#mybox .button", id: "buttons" });

// rows were added: let the new ones take focus, then go to the newest
const addRow = function (row) {
    box.appendChild(row);
    list.refresh();
    list.focus(row);
};

// in detach. The loader also leaves every section of an app it stops
const cleanUp = function () {
    list.leave();
    buttons.leave();
};
```

## What it adds to every page

One listener for the game's menu actions and two on the window, when the library loads. They do nothing until an app makes a section.

From loader 0.31.0 (not released yet): while a section that takes over exists, the game's `ksUI.spatialNavigationActive` is a property the loader answers for. It is an ordinary value again a moment after the last such section is left.

## See also

- [Rules and limits of a navigation section](../guides/rules-and-limits-of-a-navigation-section.md)
- [How the game's navigation works](../guides/how-the-games-navigation-works.md)
- [The library at a glance](the-library-at-a-glance.md)
