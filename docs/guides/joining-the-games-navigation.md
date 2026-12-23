# Joining the game's navigation

Let the pad and the keyboard's menu keys move between the elements of an app's own screen, press them, and close the screen with Back.

```js
let screen = null;

const open = function () {
    showMyScreen();
    screen = ACEUIAppLoader.nav.section("myapp", {
        selector: "#myapp .item",
        restrict: "self-only",
        onCancel: function () { close(); return true; }
    });
    screen.focus();
};

const close = function () {
    hideMyScreen();
    if (screen) { screen.leave(); screen = null; }
};
```

Make the section when your screen opens and leave it when it closes. `leave` is final: the next open makes a new one.

Needs loader 0.30.0 or newer.

## What you get

- **Up, Down, Left and Right move the focus** between the elements your selector names.
- **The game draws its focus box** round the focused one. You draw nothing.
- **Confirm presses the focused element**: whatever its `click` does, Confirm does.
- **Back comes to you before the game's page.** Return `true` from `onCancel` and the page does nothing.
- **Escape closes your screen and nothing more.** The game is not paused and the page does not go back.

The game still acts on the other controls: Start on a controller pauses the car. To stop that too, see [Taking over the menu actions](taking-over-the-menu-actions.md).

## Options

The first argument is your app's name. The second is the options.

| Option | What it does | Default |
| --- | --- | --- |
| `selector` | which elements, as a CSS selector | required |
| `restrict` | where a move may go: see below | `"self-first"` |
| `defaultElement` | a selector for the element entered at the first time | none |
| `id` | a second word for the section's name; no dot in it | none |
| `onCancel()` | called on Back; return `true` when you took it | none |
| `onConfirm(element)` | called on Confirm, in place of the press | none |

| `restrict` | A move |
| --- | --- |
| `"self-first"` | looks inside your section first, and leaves it when nothing is that way |
| `"self-only"` | never leaves your section: use it for a screen of its own |
| `"none"` | goes anywhere |

## The handle

| Field or call | What it is |
| --- | --- |
| `name` | the section's name in the game's navigation |
| `focus(target)` | focuses one of your elements, a selector, or (with nothing) the section |
| `refresh()` | after adding elements: makes the new ones able to take focus |
| `leave()` | takes the section away, for good |
| `held()` | whether the game's navigation holds the section right now |

`focus` returns whether the element has the focus now. Where the page has not laid a new element out yet, it tries again for two seconds, or until the player uses the menu controls. It only focuses your section's own elements.

## Good to know

- **`onCancel` is called on every Back while the section exists**, wherever the focus is.
- **The loader leaves your sections when it stops your app**, even if your `detach` forgot. Still call `leave` yourself.
- **A section on the screen is part of the page.** The game's own moves can enter it; `"self-only"` keeps the focus in once it is there.
- **It never throws.** With no name, no selector, or a selector the engine does not take, it says so in the log and hands back a handle whose calls all answer no.

## See also

- [Taking over the menu actions](taking-over-the-menu-actions.md)
- [Rules and limits of a navigation section](rules-and-limits-of-a-navigation-section.md): what your elements must not do, and where it works
- [How the game's navigation works](how-the-games-navigation-works.md)
- [nav reference](../reference/nav-reference.md)
