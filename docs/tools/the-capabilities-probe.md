# The Capabilities Probe

A tool that answers one question before you build on it: what can JavaScript really do inside the game?

![The Capabilities Probe's panel: rows of checks with a coloured dot each](https://github.com/user-attachments/assets/1324479f-a5ae-416f-ab19-fadb0a6249b8)

The game's engine is not a browser. It has no WebAssembly, no Web Audio and no video, and some things a browser does it quietly ignores. The probe runs its checks in the real engine and says yes, no, or partly for each.

Switch on DEVELOPER APPS in the drawer, then switch on the Capabilities Probe. See [The built-in tools](the-built-in-tools.md).

## What it checks

Over 160 checks, in groups:

- **The language:** what the engine's JavaScript has and lacks.
- **Timing, storage and network:** timers, `localStorage`, the game's own storage, `fetch`, sockets.
- **Graphics:** canvas, images, SVG.
- **Audio and video.**
- **The game's own objects,** and what the page hears of the mouse and the keyboard.
- **Controls, requests and menu actions:** pressing the game's buttons from code, asking the game, the game's navigation.

## Reading the results

- **In the panel:** a coloured dot a row, grouped, with a search box.
- **In the log:** the same run, under the app's name. The line that begins `PROBE FINISHED` is the last of a run, with what is missing listed just above it.
- **Re-run** checks again. **Log to console** writes every row with its detail.

Some checks need you to do something first, such as use the menu controls. Their row says so.

## On the menus: listening only

On every page but the HUD the probe draws nothing and changes nothing. It writes what it hears to the log, under `listen:`: the game's menu actions, its navigation's events, and key presses.

To use it: with the probe on, open a menu, use the controls, and read the log.

## Recording the game's data

The **Record models** button writes what the game's live data does over a session to the log, under `rec:`: every change of the slow fields, a summary each lap, and more. It carries on through Escape and resume, which a snippet in the console cannot.

It is how to learn what a field does over a real lap before you draw it.

## Two tests by key

From loader 0.31.0 (not released yet):

| Key | What it does |
| --- | --- |
| Ctrl+Shift+K | switches the game's menu handling off for 12 seconds, and logs what it heard |
| Ctrl+Shift+J | opens a small test screen that takes the menu controls over |
| Ctrl+Shift+1 to 5 | on the main menu only: opens one of the game's pages that nothing else opens |
| Ctrl+Shift+B | on one of those pages: back to the main menu |

## See also

- [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md)
- [Running JavaScript in the Dev Console](running-javascript-in-the-dev-console.md)
