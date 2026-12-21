# How keyboard capture works

What `ACEUIAppLoader.input` switches in the game, and how the player always gets the keyboard back.

## Two flags, and both are needed

The game's menu state, `UIMenuState`, carries two flags.

| `ksUI.menuState` method | Flag | Covers |
| --- | --- | --- |
| `toggleKeyboardInput` | `is_chat_active` (field 10) | the text path: letters |
| `ignoreInputActions` | `ignore_gameplay_input_actions` (field 7) | bound gameplay actions |

The game's own chat box only flips the first. That is why letters stop toggling car functions there, but the arrow keys still move the seat. Anyone copying the chat box inherits that gap.

## Why a stuck capture is serious

`ignore_gameplay_input_actions` suppresses bound actions, and the pause action is one of them. A capture that is never released leaves the game with no way to open the pause menu.

The flags live in the game's menu state, so they survive the HUD reload. This happened once, from a `blur` event that never fired.

## The ways out

Getting the keyboard back never depends on one key.

- **The player's own menu or cancel binding.** The engine sends `UIExInputsAction`, and `InputAction_UI_Menu` and `InputAction_UI_Cancel` arrive under those names whatever key produced them.
- **The raw Escape key.**
- **Losing window focus**, such as alt-tab.
- **A fresh HUD page**, which clears the flags a page of ours left held.
- **A click outside the element.** `bindFocus` releases on that, and does not trust `blur`.

The first one matters most. A player who moved pause off Escape would be stranded by a hardcoded Escape check.

## Holders are counted

The flags are not a simple on and off. Each holder is counted, and the flags drop only when the last holder lets go.

If the console released on blur, it would otherwise take the keyboard out from under DOOM.

## See also

- [Taking the keyboard](taking-the-keyboard.md)
