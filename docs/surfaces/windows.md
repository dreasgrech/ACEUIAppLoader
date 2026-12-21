# Windows

Any app that needs a second surface (settings, help, a picker, a report) gets a draggable window without building one.

![A loader window on the HUD: a title bar with an X, and content below it](../images/window.jpg)

```js
const win = ACEUIAppLoader.window.open("doom.help", { title: "DOOM help" });

win.body.appendChild(myContent);      // fill it with whatever you like
win.setTitle("DOOM help (page 2)");
win.close();
```

You do not wire dragging, remember where the player put it, or run a frame loop.

## The handle

`open` returns `{ id, root, header, body, close(), setTitle(text), isOpen() }`. Put your content in `body`.

Opening a window that is already open returns the same handle. It does not stack a copy.

## The id

- **The id is per window, not per app.** An app can have several windows.
- **It is also the storage key**, so each window remembers its own position.
- **Prefix it with your app's name** to keep them apart: `"doom.help"`, `"telemetry.laps"`.

## Other calls

```js
ACEUIAppLoader.window.toggle("doom.help", { title: "DOOM help" });
ACEUIAppLoader.window.isOpen("doom.help");
ACEUIAppLoader.window.get("doom.help");
ACEUIAppLoader.window.closeAll();
ACEUIAppLoader.window.ids();
```

## Good to know

- **A window closed by the player stays closed.** Shutting it with its [X] or with `close` is remembered.
- **A window left open comes back** after Escape and resume, and after a game restart, if you tell the loader how to rebuild it. See [Windows that survive a reload](windows-that-survive-a-reload.md).
- **A hook that throws is logged and ignored.** It does not break the window.

## See also

- [Where a window opens](where-a-window-opens.md)
- [Windows that survive a reload](windows-that-survive-a-reload.md)
- [window reference](window-reference.md)
