# Useful things for an existing mod

What the loader gives a mod once it runs as a loader app.

## Ask for a feature, not a version

```js
if (typeof me.running === "function") { ... }
if (ACEUIAppLoader.pages) { ... }
if (ACEUIAppLoader.game) { ... }
```

`ACEUIAppLoader.VERSION` is there when you need the number.

## In `app.json`

`"show"` says where the app is on by default: `"on"`, `"off"`, `"racing"` or `"freeroam"`. Loader 0.28.0 and later.

- A map for Free Roam wants `"freeroam"`.
- A set-once tool wants `"off"`.
- The player's own choice is kept afterwards.

## On the app handle

| Call | What it does | Since |
| --- | --- | --- |
| `me.options(open)` | an OPTIONS button on your drawer row; a right-click on your panel opens it too | 0.29.0 |
| `me.widgets(fn)` | tells the drawer which elements are yours, so it can tint them | 0.29.0 |
| `me.running()` | whether this app is up right now | 0.29.0 |

- Before 0.29.0, `ACEUIAppLoader.drawer.registerOpener(name, open)` gives the button.
- A panel made with `me.panel` is found by the drawer by itself. Use `widgets` if you draw somewhere else, such as into the game's map.
- `fn` is called about once a second while the pointer is on your row. Keep it cheap.

## On the library

| Call | What it does | Since |
| --- | --- | --- |
| `ACEUIAppLoader.ready(fn)` | calls `fn` once every app has had its turn to load | |
| `persist.storeLoaded()`, `readStore`, `writeStore` | the game's own storage file, which survives restarts | 0.28.0 |
| `persist.updateStore(key, change)` | changes one key of that storage safely | after 0.29.1 |
| `game.request(name, payload)` | asks the game something; a promise of its answer | after 0.29.1 |
| `dom.press(element)` | presses one of the game's own controls from code | after 0.29.1 |
| `nav.section(owner, options)` | lets the pad drive a screen of your own, with Back first | after 0.29.1 |
| `me.notify(text, options)` | shows a line in the game's own notifications | after 0.29.1 |
| `me.dialog(options)` | asks a question in the game's own dialog | after 0.29.1 |
| `ACEUIAppLoader.pages` | hooks into the game's menu pages | 0.28.0 |

Read the warning about payloads before using `game.request`: a field of the wrong type crashes the game.

## See also

- [Keeping state](../guides/keeping-state.md)
- [Asking the game](../guides/asking-the-game.md)
- [Joining the game's navigation](../guides/joining-the-games-navigation.md)
- [Showing a notification](../guides/showing-a-notification.md)
- [Asking in a dialog](../guides/asking-in-a-dialog.md)
- [Changing the game's menus](../menus/changing-the-games-menus.md)
- [Two mods that depend on each other](two-mods-that-depend-on-each-other.md)
