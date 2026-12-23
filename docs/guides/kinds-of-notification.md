# Kinds of notification

The notifications an app can show with `me.notify`, each with its code and when to use it. Needs loader 0.30.0 or newer.

Every picture is what the code beside it shows, for an app titled "My App". For the options and the limits, see [Showing a notification](showing-a-notification.md).

## Plain

![A notification with "My App" in bold above "Lap saved"](../images/notification-plain.jpg)

```js
me.notify("Lap saved");
```

- **Use it for** news that needs no answer.
- **Your app's title stands above the text**, so the player sees who is speaking.
- **It stays five seconds**, the game's own time.

## Your own label

![A notification with "Strategy" in bold above "Pit window opens in 2 laps"](../images/notification-label.jpg)

```js
me.notify("Pit window opens in 2 laps", { label: "Strategy" });
```

- **Use it** when a part of your app speaks, and its name says more than the app's.
- **Keep the label short.** It is cut at 40 characters.

## No label

![A notification with only the text "Best lap 1:23.456"](../images/notification-no-label.jpg)

```js
me.notify("Best lap 1:23.456", { label: "" });
```

- **Use it** when the text needs no sender, and a smaller notification suits better.
- **Only `""` means none.** A label that is not set is your app's title.

## Staying longer

```js
me.notify("Fuel for 3 laps", { ms: 9000 });
```

- **Use it for** something the player may not look at straight away.
- **`ms` is between 1500 and 30000.** A value outside that is brought inside it.
- **It looks the same** as a plain notification.

## With a priority

```js
me.notify("Tyres are up to temperature", { priority: "low" });
```

- **Use it for** something the player can do without.
- **The player's own filter then applies.** A notification below the priority they chose in the game's settings is not shown, and `notify` returns `false`.
- **Without a priority it is always shown**, as the game's own local notices are.
- **The four names:** `"low"`, `"normal"`, `"high"`, `"maximum"`.

## Several at once

![Three notifications stacked at the top right: one with no label, one labelled Strategy, one labelled My App](../images/notification-three.jpg)

```js
me.notify("Lap saved");
me.notify("Pit window opens in 2 laps", { label: "Strategy" });
me.notify("Best lap 1:23.456", { label: "" });
```

- **The newest is on top.**
- **At most five in five seconds**, counting every app's. More than that are dropped.
- **The same notification twice within a second is shown once.**

## See also

- [Showing a notification](showing-a-notification.md)
- [Kinds of dialog](kinds-of-dialog.md)
- [notify reference](../reference/notify-reference.md)
