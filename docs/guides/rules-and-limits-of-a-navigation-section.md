# Rules and limits of a navigation section

What an app's elements must not do in a section made with `ACEUIAppLoader.nav`, where a section works, and what it cannot promise.

## Rules for your elements

- **Use a class of your own, not `focusable`.** That class is the game's own section, and an element belongs to the first section that matches it.
- **With the game's class on it, `restrict` does not hold for an element**, and Confirm is not pressed for it. The log says so when it finds one.
- **Do not also listen for `sn:enter-down`.** The loader turns Confirm into a click; an element that answers both acts twice.
- **Do not build your screen from `pages.button`, `slider` or `toggle`.** Those are for the game's own menus and carry the game's class.
- **Keep your selector to your own app**: `"#myapp .item"`, not `".item"`.

## Where it works

| Page | Directions and Confirm | Back and Escape |
| --- | --- | --- |
| the main menu and the pause menu | yes | yes |
| the HUD page in the pits, on the setup screen | yes | yes |
| the HUD while driving, on the keyboard | no: the arrow keys are the seat | yes |
| the HUD while driving, on a controller | the D-pad moves; A was not tried there | yes |

Seen in the game on each of these, with a test screen. Other menu pages use the same navigation, but were not tried.

## What it cannot promise

- **Back first was measured both ways the loader gets in**: with the game's `cohtml.js`, and by the HUD page alone, which is what a player gets when another mod replaces that file.
- **Another mod's own listeners may still come first.** A mod that replaces `cohtml.js` can add listeners before the loader's, and then acts on Back before your section.
- **An app that replaces the game's own function for actions stands in front of everything**, this included.
- **A dialog comes first.** While any dialog is open, the game's or an app's, a section's `onCancel` is not asked.
- **The hidden UI comes first.** While the game's own hide-UI button has hidden its menus, Back brings them back and `onCancel` is not asked. From loader 0.31.0 (not released yet); in 0.30.0 it is asked.
- **The game has already been told about the Back** before any page hears of it. On the pages tried it did nothing with that.

## See also

- [Joining the game's navigation](joining-the-games-navigation.md)
- [How the game's navigation works](how-the-games-navigation-works.md)
- [Changing the game's menus](../menus/changing-the-games-menus.md)
