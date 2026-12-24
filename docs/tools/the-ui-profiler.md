# The UI Profiler

A panel that shows what each app, and the game's own HUD, costs every frame: a graph of the last frames on top, a table of what cost what underneath.

![The UI Profiler on the HUD: a stacked graph of frame times above a table of apps](https://github.com/user-attachments/assets/dcac9bed-6c51-4f1e-89f9-4045464cae2f)

Switch on DEVELOPER APPS in the drawer, switch on the Profiler, and press F11. See [The built-in tools](the-built-in-tools.md).

## Using it

It records nothing until you ask, since measuring has a small cost of its own.

| Control | What it does |
| --- | --- |
| REC | starts and stops recording |
| CLEAR | empties the graph and the table |
| WINDOW | the table shows the last few seconds |
| TREE | the table shows each app with what it called inside it |
| WORST | the table shows the slowest frame of the window, and what was in it |
| a column header | sorts by that column; again turns it round |
| a legend entry | hides that category, in the graph and the table |
| LOG | writes the table to the game's log |

## Reading the table

- **total** is everything a row did, with what it called. **self** is the row's own work.
- **An app at 2 ms total and 0.05 ms self is not slow.** It is calling something slow, and TREE names it.
- **calls** finds what runs hundreds of times a frame.
- **layout** finds what makes the engine measure the page again.
- **`engine`**, in grey, is frame time no script accounts for: style, layout and paint. It is usually the biggest slice. Hide it to see what the scripts did.

## Seeing inside your own app

By itself the Profiler sees an app as one row. Name the parts of your work and they appear under your app in TREE:

```js
ACEUIAppLoader.section("read model", function () { read(state); });
ACEUIAppLoader.section("render", function () { draw(state); });
```

See [Naming work for the profiler](../getting-started/naming-work-for-the-profiler.md).

## Options

From its row in the drawer:

- **Panel scale**, and the key that shows it.
- **Profile stock widgets:** also measures the game's own HUD parts, by name. Off by default.

## Good to know

- **Look at spikes, not averages.** The clock is coarse, so one ordinary frame is mostly zeroes. A 40 ms frame is 40 ms however it is measured, which is what WORST is for.
- **Read it from the log.** A table is hard to read while driving: press LOG and read the file afterwards.

## See also

- [Naming work for the profiler](../getting-started/naming-work-for-the-profiler.md)
- [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md)
