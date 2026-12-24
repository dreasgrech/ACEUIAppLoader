# dialog reference

`ACEUIAppLoader.dialog` asks a question in the game's own dialog. Needs loader 0.30.0 or newer. Source: `src/ACEUIAppLoader.dialog.js`.

Start with [Asking in a dialog](../guides/asking-in-a-dialog.md).

| Name | What it is |
| --- | --- |
| `open(options)` | opens a dialog; a promise of the answer, always fulfilled |
| `close()` | closes the loader's dialog; `true` when it closed one |
| `isOpen()` | whether a dialog of the loader's is waiting for an answer |
| `busy()` | whether a dialog is showing now, the loader's or the game's |
| `available()` | whether this page has a usable dialog |
| `showing()` | whether any dialog is open on the page, the game's or an app's |
| `watch(fn, owner)` | calls `fn(true)` when a dialog opens and `fn(false)` when it has closed; returns a function that stops it |
| `leaveOwner(owner)` | closes an app's dialog and stops its watching; the loader calls it when it stops one |
| `ANSWERS` | every answer `open` can give |
| `MAX_TITLE`, `MAX_LINE`, `MAX_LINES`, `MAX_LABEL` | where the texts are cut |
| `WATCH_MS` | how often it checks that the dialog is still the loader's |

## Options of `open`

| Option | What it is |
| --- | --- |
| `title` | the heading, cut at 80 characters. `me.dialog` uses the app's title when none is given |
| `message` | the text: one text, or a list with a line each (twelve at most, 200 characters a line) |
| `confirm` | the confirm button's label, cut at 30 characters |
| `discard` | a middle button: its label, or `true` for the game's own word |
| `cancel` | a cancel button: its label, or `true` for the game's own word |
| `owner` | the app's name, so the loader can close the dialog when it stops the app. `me.dialog` gives it |

Nothing else is read. Texts are shown as text.

`me.dialog(options)` on the app handle is the same call with the app as `owner`. `me.dialog.watch(fn)` is `watch` with the app as `owner`, so the loader stops it when it stops the app.

## The answer

The promise is always fulfilled, never rejected, with one of `ANSWERS`.

| Answer | What happened |
| --- | --- |
| `"confirm"`, `"discard"`, `"cancel"` | the player pressed that button. Back and Escape answer `"cancel"`, or `"confirm"` when that is the only button |
| `"closed"` | closed by code, or the app was stopped |
| `"taken"` | the game took the dialog for something of its own |
| `"busy"` | not opened: a dialog was already showing |
| `"unavailable"` | not opened: this page has no usable dialog yet |
| `"refused"` | not opened: the options were not right; the log says why |

## What it does to the page

- While a dialog of the loader's is open, Back is answered by the loader and Menu is kept from the page.
- A section made with [nav](nav-reference.md) does not take Back while any dialog is open.
- The loader's drawer and windows stand under any open dialog, and return to their own layer when it closes.

If another mod's own listeners are called before the loader's, the game's handling answers Back by the same rule, and the page may hear Menu.

## A simple example

```js
me.dialog({ message: "Delete this lap?", confirm: "DELETE", cancel: "KEEP" }).then(function (answer) {
    if (answer === "confirm") { deleteLap(); }
});
```

## An advanced example

Three choices with every answer dealt with, and the app stepping back while any dialog is open.

```js
const askToSave = function () {
    return me.dialog({
        title: "UNSAVED CHANGES",
        message: ["Your setup has changes.", "", "Save it before leaving?"],
        confirm: "SAVE",
        discard: "DON'T SAVE",
        cancel: "CANCEL"
    }).then(function (answer) {
        if (answer === "confirm") { save(); return true; }                      // leave
        if (answer === "discard") { return true; }                              // leave, and lose the changes
        if (answer === "cancel" || answer === "closed") { return false; }       // stay

        // "busy", "unavailable", "taken" or "refused": the player was never asked. Keep their work.
        me.log("could not ask (" + answer + "): saving to be safe");
        save();

        return true;
    });
};

// step back while any dialog is open, the game's own included
const stopWatching = me.dialog.watch(function (open) {
    root.classList.toggle("under-dialog", open);
});

// the loader stops the watching and closes your dialog when it stops your app; by hand it is:
const cleanUp = function () {
    stopWatching();

    return ACEUIAppLoader.dialog.close();       // true when it closed one
};
```

## What it never passes to the game

The game's dialog takes more options than these. Some put markup on the page and one starts a timer that is never stopped, so the loader passes a fixed set.

## See also

- [Asking in a dialog](../guides/asking-in-a-dialog.md)
- [Kinds of dialog](../guides/kinds-of-dialog.md)
- [The library at a glance](the-library-at-a-glance.md)
