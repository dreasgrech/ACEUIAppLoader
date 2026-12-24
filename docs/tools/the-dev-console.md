# The Dev Console

A panel in the car that shows everything the game's UI logs, and runs JavaScript against the live page.

![The Dev Console on the HUD, with log lines and a prompt](https://github.com/user-attachments/assets/7b74e3bd-d816-45e8-bae2-c8802d1a6394)

Switch on DEVELOPER APPS in the drawer, switch on DevConsole, and press the key left of 1 (the backquote). See [The built-in tools](the-built-in-tools.md).

## What it shows

- **Every line the page logs:** your app's, the loader's, and the game's own.
- **Errors nobody caught**, in red.
- **What was logged before it opened.** It holds the last 500 lines, and the last 200 survive the HUD reload on Escape and resume.

So an error in your app's start-up is there to read after the fact.

## The controls

| Control | What it does |
| --- | --- |
| LOG, WARN, ERR | show or hide lines of that level; the number is how many it holds |
| the text box in the header | hides every line that does not contain what you type; Escape clears it |
| − and + | makes the whole panel smaller or larger |
| CLEAR | empties the log |
| LATEST | appears when you scroll up; brings you back to the newest line |
| × | closes the panel |

- **Scroll** with the wheel, by dragging the scrollbar, or by clicking its track.
- **Drag** the panel anywhere except its buttons and the prompt.
- **Its position, size and key** are remembered.

## The prompt

Type at the bottom and press Enter. What you type runs in the page, with everything the game and the loader have there.

```js
ModelCurrentCar.gas_percent
```

See [Running JavaScript in the Dev Console](running-javascript-in-the-dev-console.md) for what it can do, and [Dev Console commands](dev-console-commands.md) for `.run`, `.fields` and `.logtest`.

## Typing does not drive the car

While the prompt or the filter box has the focus, the game stops reading keys as car controls. Click outside, or press Escape, and the car has them back.

## Good to know

- **It runs in the car only**, not on the menu pages.
- **The log file has the same lines.** The newest file in `Saved Games\ACE\Logs` holds everything the console shows, and more.
- **Change its key** in its options, from its row in the drawer.

## See also

- [Running JavaScript in the Dev Console](running-javascript-in-the-dev-console.md)
- [Dev Console commands](dev-console-commands.md)
- [Reading the log](../existing-mods/reading-the-log.md)
