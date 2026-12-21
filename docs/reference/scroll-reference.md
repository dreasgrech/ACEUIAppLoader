# scroll reference

`ACEUIAppLoader.scroll` scrolls a list. The engine ignores `overflow: auto`, so a list needs this. Source: `src/ACEUIAppLoader.scroll.js`.

```js
const scroller = ACEUIAppLoader.scroll.attach({ body: body, track: track, thumb: thumb });
```

## Options of `attach`

`body`, `track`, `thumb`, `follow`, `nofitClass`, `draggingClass`, `onFollow`.

## What it handles

- **The wheel**, whose sign the engine inverts.
- **The thumb**, written only when its geometry changes.
- **Click to jump** on the track.
- **Drag** on the window. Click and drag are for the left button only.
- **Follow the newest**: staying at the bottom as lines arrive.

## Calls on what `attach` returns

`sync`, `scrollBy`, `toBottom`, `setFollow`, `invalidate`, `detach`.

Call `detach` when your app stops.

## See also

- [The library at a glance](the-library-at-a-glance.md)
