# The app handle

`ACEUIAppLoader.app("<name>")` tells an app who it is. Everything on this page is on that object, called `me` here.

```js
const me = ACEUIAppLoader.app("myapp");

me.log("hello");            // [My App] hello
```

## Who the app is

| Field | Value |
| --- | --- |
| `name`, `title`, `version` | from the folder and `app.json` |
| `root` | the `#<name>` element |
| `log`, `prefix` | a logger that writes `[Title] ...` |
| `base` | the app folder's URL, wherever it was loaded from |
| `loaded` | whether this loader loaded the app on this page |
| `developer` | whether `app.json` calls it a developer tool |
| `hudId`, `storageKey`, `key(suffix)` | `hud_<name>`, `ace<name>.pos`, `ace<name>.<suffix>` |

`version` is `"dev"` on a page the loader did not load the app on, such as a preview page.

## Starting, stopping, showing

| Call | What it does |
| --- | --- |
| `mount(attach, detach)` | starts the app once its root is on the page |
| `show(on)` | switches the app on or off, exactly as the drawer's switch does |
| `shown()` | whether it is switched on |
| `running()` | whether it is up on this page right now |
| `toggle(getKey)` | binds a key that shows and hides the app; returns an unbind |

`running()` works for any app: `ACEUIAppLoader.app("other").running()` is how one app asks about another, from `ACEUIAppLoader.ready(fn)` on. `loaded` and `shown()` do not answer that question: `loaded` is true for an app that failed or is off, and `shown()` is true for one that is not installed.

## A panel

| Call | What it does |
| --- | --- |
| `panel(root, onFrame, options)` | a draggable panel that remembers its position, plus the frame loop that drives it |
| `scale(root, {min, max, step, onScale})` | panel scale: one `font-size` in rem on the root, everything inside in em |
| `scaleSpec({label, value, min, max, step})` | the settings entry for that scale |

- `panel` returns a handle with `panel`, `loop` and `stop()`. `stop()` is safe to call twice.
- `panel` options: `onSaved(position)`, `rightClick: false`.
- `scale` returns `{ value, set, nudge, bounds, stop }`. It follows the app's own `scale` setting when one is declared.

## Small values that survive Escape and resume

| Call | What it does |
| --- | --- |
| `remember(key, value)` | keeps a small value under the app's own key |
| `recall(key, fallback)` | reads it back |
| `forget(key)` | removes it |

## Telling the player something

| Call | What it does |
| --- | --- |
| `notify(text, options)` | a line in the game's own notifications, with the app's title above it |
| `dialog(options)` | a question in the game's own dialog; a promise of the answer |

See [Showing a notification](../guides/showing-a-notification.md) and [Asking in a dialog](../guides/asking-in-a-dialog.md). In loader releases after 0.29.1.

## For apps with their own options screen or widgets

| Call | What it does |
| --- | --- |
| `options(open)` | puts the OPTIONS button on the app's drawer row; a right-click on its panel calls `open` |
| `widgets(fn)` | `fn` returns the app's widget elements, so the drawer can tint them |

- An app that declares settings with `settings.define` does not need `options`.
- `widgets` is for an app whose widget is neither a `me.panel` nor its own root element: the drawer finds those two by itself. See [Highlighting your app from the drawer](../surfaces/highlighting-your-app-from-the-drawer.md).
- It is called about once a second while the pointer is on the app's row, so keep it cheap. Return an empty list to have nothing highlighted.

## See also

- [The app lifecycle](the-app-lifecycle.md)
- [The library at a glance](../reference/the-library-at-a-glance.md) for everything that is not on `me`
