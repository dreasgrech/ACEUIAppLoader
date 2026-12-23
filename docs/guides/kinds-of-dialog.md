# Kinds of dialog

Five dialogs an app can show with `me.dialog`, each with its code and when to use it. Needs loader 0.30.0 or newer.

Every picture is what the code beside it shows, for an app titled "My App". For the options and the answers, see [Asking in a dialog](asking-in-a-dialog.md).

## A message

![A dialog with the app's title, one line of text and an OK button](../images/dialog-message.jpg)

```js
me.dialog({ message: "Your setup was saved.", confirm: "OK" });
```

- **Use it for** something the player must see before going on.
- **Do not use it for** news that needs no answer: [show a notification](showing-a-notification.md) instead.
- **Answer:** always `"confirm"`. With one button, Back and Escape confirm as well.

## A question

![A dialog asking "Delete this lap?" with the buttons DELETE and KEEP](../images/dialog-question.jpg)

```js
me.dialog({ message: "Delete this lap?", confirm: "DELETE", cancel: "KEEP" }).then(function (answer) {
    if (answer === "confirm") { deleteLap(); }
});
```

- **Use it** before doing something that cannot be undone.
- **Name the buttons after what they do.** DELETE and KEEP say more than YES and NO.
- **Answer:** `"confirm"` or `"cancel"`. Back and Escape answer `"cancel"`.
- **With a controller,** the cancel button is highlighted when the dialog opens.

## Three choices

![A dialog titled UNSAVED CHANGES with the buttons SAVE, DON'T SAVE and CANCEL](../images/dialog-three-choices.jpg)

```js
me.dialog({
    title: "UNSAVED CHANGES",
    message: "Save your setup before leaving?",
    confirm: "SAVE", discard: "DON'T SAVE", cancel: "CANCEL"
}).then(function (answer) {
    if (answer === "confirm") { save(); leave(); }
    if (answer === "discard") { leave(); }
});
```

- **Use it** when there are two ways to go on and one way to stay.
- **Answer:** `"confirm"`, `"discard"` or `"cancel"`. Back and Escape answer `"cancel"`.
- **The middle button is `discard`.** It is shown only when you give it a label or `true`.

## Several lines

![A dialog titled SESSION RESULT with three lines of figures and a CLOSE button](../images/dialog-several-lines.jpg)

```js
me.dialog({
    title: "SESSION RESULT",
    message: ["Best lap  1:23.456", "Laps  12", "", "Fuel used  18.4 L"],
    confirm: "CLOSE"
});
```

- **Use it for** a short summary: a result, a list of what changed.
- **Give `message` a list**, one entry per line. An empty entry is a blank line.
- **Limits:** twelve lines, 200 characters a line. Longer is cut.
- **Lines are centred**, and several spaces show as one. It is not a table.

## The game's own words

![A dialog with the app's title, the app's question, and the game's own CONFIRM and CANCEL buttons](../images/dialog-games-words.jpg)

```js
me.dialog({ message: "Reset all options to their defaults?", cancel: true });
```

- **Leave `confirm` out, and give `cancel: true`**, to get the game's own CONFIRM and CANCEL.
- **Use it** when the app has no words of its own for the buttons: the game shows its own in the player's language.
- **Your title and message are not translated.** They are shown as you wrote them.

## See also

- [Asking in a dialog](asking-in-a-dialog.md)
- [Kinds of notification](kinds-of-notification.md)
- [dialog reference](../reference/dialog-reference.md)
