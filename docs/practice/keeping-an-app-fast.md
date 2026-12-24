# Keeping an app fast

The game's HUD is drawn by an engine that charges for different things than a browser does. An app that ignores this costs every player frames, in a racing game.

These are the rules our own apps keep. Each came from something measured in the game.

## Build once, then only move things

- **Make your elements once, in `attach`.** Never rebuild markup while driving.
- **Every frame, change only `transform`, a class, or text.** A change of `width`, `left` or `height` makes the engine lay the page out again.
- **Move and resize with `transform`:** `translateX`, `scaleY`, `rotate`. That is how the game's own gauges work.

```js
bar.style.transform = "scaleX(" + value.toFixed(3) + ")";      // good
bar.style.width = (value * 100) + "%";                          // makes the page lay out again
```

## Write only on a change

Reading the game's data every frame is cheap. Writing to the page is not, even with the same value.

```js
if (text !== state.shown) {
    state.shown = text;
    label.textContent = text;
}
```

Round before you compare. A value that differs in its sixth decimal is not a change anybody can see.

## Never rebuild a drawing every frame

**SVG changed every frame has crashed the game.** The engine works the shape out again on every change and runs out of memory within seconds.

Build a graph from plain elements and move them. See [A scrolling graph](../controls/a-scrolling-graph.md).

## Do the work at the rate it needs

- **A number a player reads** needs changing a few times a second, not sixty.
- **A graph's history** needs a fixed rate, whatever the frame rate: `ACEUIAppLoader.loop.sampler`.
- **Anything slow,** such as going through every car, can run every few frames.

## Do nothing while nobody can see

```js
if (ACEUIAppLoader.hudHidden()) { return; }
```

An app the player switched off is stopped by the loader, if it uses `me.mount`. That is the main reason to use it.

## Hidden is free

An element with `display: none` costs the engine nothing. So build every optional part at the start and hide it, instead of building and removing parts as options change.

## Measure, do not guess

Switch on [the UI Profiler](../tools/the-ui-profiler.md), press REC, and drive.

- **Look at your app's row beside the others.**
- **Name the parts of your work** with `ACEUIAppLoader.section`, so the table shows which part costs.
- **Look at the worst frame,** not the average.

## See also

- [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md)
- [Being a good neighbour](being-a-good-neighbour.md)
