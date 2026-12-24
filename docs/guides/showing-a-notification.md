# Showing a notification

A short line of text in the game's own notifications, the place where the game says "vehicle repaired". Needs loader 0.30.0 or newer.

```js
const me = ACEUIAppLoader.app("myapp");

me.notify("Lap saved");
me.notify("Fuel for 3 laps", { ms: 9000 });
```

The app's title stands above the text, so the player sees who is speaking.

![What that code shows, for an app titled "My App": two notifications at the top right of the main menu](../images/notification.jpg)

Each kind has its own picture and code: see [Kinds of notification](kinds-of-notification.md).

## Options

| Option | What it does | Default |
| --- | --- | --- |
| `ms` | how long it stays, in milliseconds, between 1500 and 30000 | the game's 5 seconds |
| `label` | the line above the text; `""` for none | the app's title |
| `priority` | `"low"`, `"normal"`, `"high"` or `"maximum"` | none |

## What comes back

- `true`: the game's panel took the notification, or it is held because the panel is not ready yet.
- `false`: it was refused, or the player's filter hid it.

A held notification is shown when the panel is ready, within three seconds. After that it is dropped. The call never throws.

## Priority and the player's filter

The player chooses the lowest priority they want to see, in the game's settings.

- **With no priority** the notification is shown whatever the player chose. The game sends its own local notifications this way.
- **With a priority** the player's filter applies, and a notification below it is not shown.

Give a priority only for something the player can do without.

## Good to know

- **The text is shown as text.** Markup in it is not read.
- **It is cut at 120 characters.** The game does not wrap a notification, so a long one lies across the screen.
- **A notification that was shown is not shown again within a second.** One the player's filter hid does not count.
- **At most five notifications in five seconds**, all apps together. The rest are dropped, and the log says so.
- **It works on every page that has the game's panel**: the menus and the HUD.
- **Check for it** with `if (me.notify)` when the app also runs on older loaders.

## Without an app handle

```js
ACEUIAppLoader.notify.show("Lap saved", { label: "My App" });
```

The same call, with no label unless one is given.

## See also

- [Kinds of notification](kinds-of-notification.md)
- [notify reference](../reference/notify-reference.md)
- [The app handle](../getting-started/the-app-handle.md)
