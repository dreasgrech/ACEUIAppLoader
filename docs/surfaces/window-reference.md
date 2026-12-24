# window reference

`ACEUIAppLoader.window` opens draggable windows with a title bar and a close button. Source: `src/ACEUIAppLoader.window.js`.

Use one for a second surface of your app: help, a picker, a report. Start with [Windows](windows.md).

## Calls

| Call | What it does |
| --- | --- |
| `open(id, options)` | opens a window and returns its handle; one that is open already is returned as it is |
| `close(id)` | shuts it and forgets it was open; false if it was not open |
| `closeAll()` | shuts every window |
| `toggle(id, options)` | opens or shuts it; true when it ended up open |
| `isOpen(id)` | whether it is open |
| `get(id)` | its handle, or `null` |
| `ids()` | the ids of the open windows |
| `reopen(id, fn)` | says how to open `id` again when it was open as the page went away |
| `discard(id)`, `discardAll()` | shut without forgetting, as a page going away does |
| `adopt()` | takes the list of open windows from the game's HUD store, and returns the ids it brings back; the loader calls it |
| `container()` | the element windows are placed in |

| Value | What it is |
| --- | --- |
| `BORDER_PX` | the width of a window's frame, a side: 2 |
| `WINDOW_ATTR`, `CLOSE_ATTR` | the attributes that mark a window and its close button |
| `OPEN_HUD_ID`, `OPEN_STORE_KEY` | where the list of open windows is kept |
| `remembered` | the loader's own record of which windows were open, page by page |

## The id

Yours to choose, one per window. It is also the key its position is kept under, so start it with your app's name: `"myapp.help"`.

## Options of `open`

| Option | What it is |
| --- | --- |
| `title` | the text in the title bar |
| `width` | its width, such as `"20rem"`; `"17rem"` unless given |
| `left`, `top` | where it opens; or `right`, `bottom`, measured from the other edge |
| `placed` | `true` when you chose that spot on purpose; see [Where a window opens](where-a-window-opens.md) |
| `onOpen(win)` | called when it has opened |
| `onClose()` | called when it shuts, however it was shut |
| `onRightClick(e)` | called on a right-button press; return `true` when you acted |

A position the player dragged the window to wins over where you asked for it.

## The handle

| Name | What it is |
| --- | --- |
| `id` | the id |
| `root`, `header`, `body` | the window, its title bar, and the element you fill |
| `setTitle(text)` | changes the title |
| `close()` | shuts it |
| `isOpen()` | whether it is still open |

## A simple example

A help window that opens and shuts with one call.

```js
const showHelp = function () {
    const win = ACEUIAppLoader.window.open(me.name + ".help", { title: "My App help" });

    win.body.textContent = "Drag the panel to move it. Right-click it for its options.";

    return win;
};

const toggleHelp = function () {
    if (ACEUIAppLoader.window.isOpen(me.name + ".help")) {
        ACEUIAppLoader.window.close(me.name + ".help");
    } else {
        showHelp();
    }
};
```

## An advanced example

A report window that opens beside the app, comes back after a reload, updates its title, and tidies up when it is shut.

```js
const windows = ACEUIAppLoader.window;
const ID = me.name + ".laps";
let timer = 0;

const showLaps = function () {
    if (windows.isOpen(ID)) { return windows.get(ID); }

    const win = windows.open(ID, {
        title: "Laps",
        width: "22rem",
        left: "60%",
        top: "15%",
        onOpen: function () { me.log("laps window opened"); },
        onClose: function () {
            window.clearInterval(timer);            // stop the work the window was for
            timer = 0;
        }
    });
    const list = document.createElement("div");

    win.body.appendChild(list);
    timer = window.setInterval(function () {
        const laps = lapTimes();

        list.textContent = laps.join("\n");
        win.setTitle("Laps (" + laps.length + ")");
    }, 1000);

    return win;
};

// it was open when the player pressed Escape, or quit the game: open it again
windows.reopen(ID, showLaps);

// in detach: shut what is yours, and only that
const cleanUp = function () {
    windows.close(ID);
};
```

## See also

- [Windows](windows.md)
- [Where a window opens](where-a-window-opens.md)
- [Windows that survive a reload](windows-that-survive-a-reload.md)
