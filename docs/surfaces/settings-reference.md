# settings reference

`ACEUIAppLoader.settings` is an options window per app. Source: `src/ACEUIAppLoader.settings.js`.

Start with [An options window for your app](an-options-window-for-your-app.md).

## Declaring and reading

| Call | What it does |
| --- | --- |
| `define(app, specs, layout)` | declares the app's settings; returns the current values |
| `get(app, key)` | one value |
| `onChange(app, fn)` | calls `fn(key, value)` when a value changes |
| `stored(app)` | a copy of the app's stored values, key by key |

`stored` takes each key from the HUD store where it has it, and from `localStorage` for one it lacks.

## The layout argument of `define`

`{ width, hints, title, rightClick, rightClickCloses }`. See [Laying out the options window](laying-out-the-options-window.md) and [Right-click and the options window](right-click-and-the-options-window.md).

## The window

| Call | What it does |
| --- | --- |
| `open(app, near)` | opens the app's options window |
| `close(app)` | closes it |
| `toggle(app)` | opens or closes it |
| `isOpen(app)` | whether it is open |

## Right-click

| Call | What it does |
| --- | --- |
| `rightClick(app, near)` | what a panel calls; returns whether it opened or shut the window |
| `rightClickWindow(app)` | the window's own right-click |
| `rightClickable(app)` | whether a right-click on the app would act |
| `besideSpot(element, width)` | where a window goes beside an element |

`besideSpot` returns window options (`left` or `right`, `top` or `bottom`, in px), `BESIDE_GAP_REM` from the element. It returns null when there is nothing to go by:

- the app is hidden;
- there is no drawer to say what 1rem is;
- the width is not in rem.

So `define`'s `width` must be in rem for the window to open beside the app. `WINDOW_WIDTH` is used when it gives none.

## See also

- [Setting types](setting-types.md)
- [The library at a glance](../reference/the-library-at-a-glance.md)
