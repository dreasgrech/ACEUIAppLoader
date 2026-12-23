# Asking in a dialog

A question in the game's own dialog: a title, a message, and up to three buttons. Needs loader 0.30.0 or newer.

```js
const me = ACEUIAppLoader.app("myapp");

me.dialog({ message: "Delete this lap?", confirm: "DELETE", cancel: "KEEP" }).then(function (answer) {
    if (answer === "confirm") { deleteLap(); }
});
```

![What that code shows, for an app titled "My App": the title, the question, and the buttons DELETE and KEEP](../images/dialog-question.jpg)

There are five kinds, each with a picture and its code: see [Kinds of dialog](kinds-of-dialog.md).

## Options

| Option | What it is | Default |
| --- | --- | --- |
| `title` | the heading | the app's title |
| `message` | a text, or a list of lines | none |
| `confirm` | the first button's label | the game's own word |
| `discard` | `true` or a label: shows a middle button | not shown |
| `cancel` | `true` or a label: shows a last button | not shown |

`true` gives a button the game's own word, in the player's language.

## The answer

The promise is always fulfilled, with one of these:

| Answer | Meaning |
| --- | --- |
| `"confirm"`, `"discard"`, `"cancel"` | the player's choice |
| `"closed"` | closed by code, or the app was stopped |
| `"taken"` | the game took the dialog for something of its own |
| `"busy"` | not opened: a dialog was already showing |
| `"unavailable"` | not opened: this page has no usable dialog yet |
| `"refused"` | not opened: the options were not right; the log says why |

Act only on the answer you asked for. Everything else means "not confirmed".

## Escape and Back

- **With one button**, Back answers `"confirm"`.
- **With more**, Back answers `"cancel"`, whether a Cancel button is shown or not.

This is the game's own rule for its dialogs.

## Good to know

- **Texts are shown as text.** Markup in them is not read.
- **The loader's drawer and windows step under it**, your options window included.
- **Your own elements above `z-index: 100` stay above it.** See the next section.
- **One dialog at a time.** The game has one dialog for everything, its loading screen included.
- **The dialog is closed when you hear the answer.** You can open the next one at once.
- **Escape on the HUD does not pause the game** while your dialog is open.
- **In the car the keyboard's arrow keys and Enter are the game's, not the dialog's.** The mouse, Escape and a controller work.
- **With a controller, a button of the dialog is highlighted when it opens**, so A answers at once.
- **Check for it** with `if (me.dialog)` when the app also runs on older loaders.

## Knowing when a dialog is open

The game's dialog sits at `z-index: 100`. An element of yours above that stays visible and clickable over any dialog, the game's loading screen included.

```js
me.dialog.watch(function (open) {
    myPanel.style.visibility = open ? "hidden" : "";
});
```

- `watch` tells of every dialog on the page: the game's own and any app's.
- It is not called for how things stand at the start; `ACEUIAppLoader.dialog.showing()` says that.
- Call it in your `attach`. The loader stops it when it stops your app, and it returns a function that stops it sooner.

## Closing it yourself

```js
ACEUIAppLoader.dialog.close();
```

The answer is then `"closed"`. It closes the loader's dialog whichever app opened it, so call it only for your own.

The loader closes your dialog for you when it stops your app.

## See also

- [Kinds of dialog](kinds-of-dialog.md)
- [dialog reference](../reference/dialog-reference.md)
- [Showing a notification](showing-a-notification.md)
