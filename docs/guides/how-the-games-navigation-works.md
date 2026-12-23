# How the game's navigation works

What `ACEUIAppLoader.nav` is built on, and the traps it keeps an app out of.

## Sections

The game's menus are driven by a library of its own, `window.SpatialNavigation`.

- **Every screen registers a section**, which is a selector. The game's own sections all select by the class `focusable`.
- **The library moves the focus** between the elements of the sections.
- **An element belongs to the first section whose selector it matches**, in the order the sections were added.

That last rule is why an app's elements must not carry the class `focusable`: wherever the game's section was added first, they belong to it, not to the app's.

## What the game sends

| The player presses | The page gets |
| --- | --- |
| a direction | a move in the library, then the window event `ui.action` |
| Confirm | `sn:enter-down` on the focused element, then `ui.action` with `confirm` |
| Back | `ui.action` with `cancel` |
| Escape | Back and Menu at once, in the same millisecond |
| B on a controller | Back, alone |
| Start on a controller | Menu, alone |

On the HUD, the Menu half of an Escape is what pauses the game.

## The traps

**The game wipes its sections on some page changes**, an app's with them. The loader puts a section back before the game acts on the next menu action, where it hears that action first.

**A new element cannot be focused until the page has laid it out.** `focus` tries again for a moment.

**The game's library gives buttons, links and inputs no `tabindex`**, and focuses only what has one. The loader gives a section's elements one.

**A press at the edge of a section makes the game focus "the section".** Without the right setting that jumps to the section's default element. The loader's sections are entered where the focus last was, as the game's own are.

**Back cannot be taken by listening for it.** Listeners on the window are called in the order they were added, and a later one cannot stop the event for the game's own.

One app replaces a function of the game's for that reason. Two apps doing so would undo each other.

## How the loader takes Back first

The loader is loaded before the game's own script. The listener it adds stands in front of every listener the game's pages add, so it can hand Back to an app first and stop the event.

Where the loader got in by the HUD page alone, and not by `cohtml.js`, it is still in front: its script runs before the HUD's own parts add their listeners. That was measured in the game.

An app that has replaced the game's own function for actions stands in front of it all the same.

## What it does not do

- **It does not switch the game's own navigation off.** `restrict: "self-only"` keeps the focus inside a section once it is there; the game's moves can still enter it.
- **It cannot stop what the game itself does with an action** before the page hears of it.
- **Pausing the game's library does not stop moves.** It only silences the focus events. That was measured in the game.

## How this was checked

- Against a verbatim copy of the game's library, with presses handled as the game handles them. That copy is the game's and is not in the repository; the tests use a stand-in written after it.
- In the game, with the Capabilities Probe and with a test screen on the main menu, the pause menu, and the HUD page in the pits and in the car.

## See also

- [Joining the game's navigation](joining-the-games-navigation.md)
- [How the game's menus are built](../menus/how-the-games-menus-are-built.md)
