# Working with a controller

Which page to read for what you want a controller to do with your app. Each is explained on its own page; this one only says where.

## What a controller does by itself

A panel in the car needs nothing: it is looked at, not operated. A screen of your own, with things to press, gets nothing from the game until the app asks.

| The player presses | The game hears |
| --- | --- |
| a direction | a move of its own focus |
| A | Confirm |
| B | Back |
| Start | Menu, which pauses the car on the HUD |

On the menus the keyboard's arrows, Enter and Escape are the same actions. In the car the arrows and Enter are not sent: they are the seat's. Escape is Back and Menu at once. See [How the game's navigation works](how-the-games-navigation-works.md).

## Which page for what

| You want | Use | Read |
| --- | --- | --- |
| the pad to move between your buttons and press them | `nav.section` | [Joining the game's navigation](joining-the-games-navigation.md) |
| B, or Escape, to close your screen and nothing more | `onCancel` on that section | [Joining the game's navigation](joining-the-games-navigation.md) |
| Start not to pause while your screen is open | `takeOver`, and `onAction` returning `true` for `"menu"` | [Taking over the menu actions](taking-over-the-menu-actions.md) |
| a question a pad can answer | `me.dialog` | [Asking in a dialog](asking-in-a-dialog.md) |
| to press one of the game's own controls from code | `dom.press` | [dom reference](../reference/dom-reference.md) |
| a button of yours on one of the game's menus | `pages.button` | [The game's own controls](../menus/the-games-own-controls.md) |
| text typed by the player | the keyboard; a pad cannot type | [Taking the keyboard](taking-the-keyboard.md) |

`takeOver` needs loader 0.31.0 (not released yet).

## Good to know

- **A button made with `pages.button` is the game's own.** The pad reaches it with no section of yours.
- **Never give your elements the class `focusable`.** That is the game's, and they would belong to its section.
- **A player must always be able to pause and go back.** Take Back or Menu only when your app really dealt with it.
- **Try it with a pad.** What the mouse does says nothing about it.

## See also

- [Rules and limits of a navigation section](rules-and-limits-of-a-navigation-section.md)
- [nav reference](../reference/nav-reference.md)
