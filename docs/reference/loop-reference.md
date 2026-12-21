# loop reference

`ACEUIAppLoader.loop` is the frame loop, and fixed-rate sampling on top of it. Source: `src/ACEUIAppLoader.loop.js`.

Most apps do not call it directly: `me.panel(root, onFrame)` starts and stops a loop for you.

## The frame loop

| Call | What it does |
| --- | --- |
| `start(onFrame)` | calls `onFrame` every frame; returns a handle |
| `stop(handle)` | stops it |

Always stop the loop in `detach`. An app switched off in the drawer otherwise keeps running.

## Sampling at a fixed rate

| Call | What it does |
| --- | --- |
| `sampler(hz, maxGapMs)` | a sampler that runs at `hz`, whatever the frame rate |
| `advance(sampler, now, onSample)` | takes the samples that are due |

`advance` returns a fraction from 0 to 1: how far the current moment is towards the next sample. Use it to draw between samples.

## See also

- [The app lifecycle](../getting-started/the-app-lifecycle.md)
- [The library at a glance](the-library-at-a-glance.md)
