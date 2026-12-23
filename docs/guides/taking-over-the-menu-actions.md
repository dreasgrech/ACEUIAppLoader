# Taking over the menu actions

> [!WARNING]
> **Not released yet.** This page describes loader 0.31.0, which is not out. The latest release, 0.30.0, does not have this.

One line on a navigation section, and the game does nothing with the menu controls while your screen shows. Needs loader 0.31.0 or newer.

An ordinary section takes Back, and the Escape key. The game still acts on everything else: Start on a controller pauses the car, and the game moves its own focus. A section that takes over stops that.

```js
screen = ACEUIAppLoader.nav.section("myapp", {
    selector: "#myapp .item",
    takeOver: true,
    onCancel: function () { close(); return true; },
    onAction: function (word) { return word === "menu" && openMyOwnMenu(); }
});
screen.focus();
```

Start with [Joining the game's navigation](joining-the-games-navigation.md): everything there still holds.

## What each control does

| Control | While your screen shows |
| --- | --- |
| Directions | move the focus between your elements, and never out of them |
| Confirm | presses the focused element of yours |
| Back | goes to `onCancel`; the game gets it unless you return `true` |
| Menu (Start) | goes to `onAction("menu")`; the game gets it unless you return `true` |
| Page up, page down, toggle HUD, open map, interact | go to `onAction`, and no further |

The game still draws its focus box, and goes into controller mode, as for its own menus.

## A player can always pause

Back and Menu reach the game unless your app says it dealt with them. So a screen with a mistake in it cannot leave a player on a controller unable to pause or go back.

Return `true` only for what you really handled.

## When it applies

All of these, checked each time a control is used:

- the section has not been left;
- one of its elements is on the page, with a size, and not `visibility: hidden`;
- the game's dialog is not open;
- the UI is not hidden by the game's own button.

So a screen that is gone cannot leave the game's controls off. Take it off the page, or set it to `display: none`, and the game has them back at once.

A screen hidden only with `opacity: 0`, or moved off the screen, still counts. Leave the section when you hide it that way.

It starts with the next control used, not the one that opened your screen.

## Is it in force?

```js
const taken = typeof screen.takenOver === "function" && screen.takenOver();
```

- **A loader before 0.31.0** ignores `takeOver`. The section is an ordinary one there: Back is yours, and Start still pauses.
- **After a game update** that changes how the game handles its controls, the loader stops taking over rather than guess. The log says why.
- **Ask when your screen opens,** not when your app loads: the answer is no until the game's own script has run.

## Good to know

- **`restrict` is always `"self-only"`** for a section that takes over.
- **In a text field,** Left and Right are the field's, and Back only leaves the field.
- **With two sections that take over,** the newest that shows has the controls.
- **The mouse is not taken.** Cover the game's controls if a click on them would be wrong.
- **Chat keeps its key** in the car.

## See also

- [Joining the game's navigation](joining-the-games-navigation.md)
- [Rules and limits of a navigation section](rules-and-limits-of-a-navigation-section.md)
- [nav reference](../reference/nav-reference.md)
