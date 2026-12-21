# Windows that survive a reload

A window left open through Escape and resume is there when the HUD comes back. One open when the game was quit is there next launch.

## Tell the loader how to rebuild yours

The loader cannot rebuild a window's content. Register a `reopen` for each id your app uses:

```js
ACEUIAppLoader.window.reopen("doom.help", function (id) { openHelp(); });
```

- **Call it every time your script runs.**
- **If the loader remembers that window as open, `fn(id)` runs** on the next frame, or when the HUD store arrives.
- **It returns true** when the window is due to come back.

It runs a frame later, not at once, because owners register from inside the call that declares their content, before their own state exists.

## Settings windows need nothing

The settings module registers a `reopen` for every app's settings window. Those come back with no work by the app.

## What is remembered

Which windows are open is kept in both stores, like the drawer's switches.

A window has three separate memories:

| Memory | What it means |
| --- | --- |
| its page | the page it was opened over |
| its position | where the player left it |
| whether it is open | forgotten when the player closes it |

A window closed by the player forgets only that it was open. Opened again, it comes back where it was.

## It is kept per page

A window opened over the HUD comes back over the HUD. It does not come back over a menu page that the same app also runs on.

## An id nobody registers again

An id whose app has since been uninstalled is simply kept in the list. It opens nothing.

## Close and discard

| Call | What it does |
| --- | --- |
| `close(id)`, `closeAll()` | shuts the window and remembers it as closed |
| `discard(id)`, `discardAll()` | shuts it without forgetting, as a page going away does |

The tests use `discard` to play a reload.

## See also

- [Windows](windows.md)
- [Where switches and settings are kept](where-switches-and-settings-are-kept.md)
