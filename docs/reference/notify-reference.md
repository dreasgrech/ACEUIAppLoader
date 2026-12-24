# notify reference

`ACEUIAppLoader.notify` shows a line of text in the game's own notifications. Needs loader 0.30.0 or newer. Source: `src/ACEUIAppLoader.notify.js`.

For the idea and the pictures, start with [Showing a notification](../guides/showing-a-notification.md) and [Kinds of notification](../guides/kinds-of-notification.md).

## Calls

| Call | What it does |
| --- | --- |
| `show(text, options)` | shows a notification; `true` when the game's panel took it, or it is held for a panel that is still loading |
| `available()` | whether this page's notification panel can take a notification now |

`me.notify(text, options)` on the app handle is `show` with your app's title as the label.

## Options of `show`

| Option | Default | What it is |
| --- | --- | --- |
| `label` | none (`me.notify`: the app's title) | a bold line above the text; `""` for none. Cut at 40 characters |
| `ms` | 5000 | how long it stays, kept between 1500 and 30000 |
| `priority` | none | `"low"`, `"normal"`, `"high"` or `"maximum"`: the player's own filter then applies |

Nothing else in the object is read. The text is shown as text, cut at 120 characters.

## When `show` answers false

- **The call was wrong:** no text, options that are not an object, a label that is not text, a time that is not a number, a priority that is not one of the four. Said in the log, once a page.
- **The player's filter** hid a notification that has a priority.
- **A repeat:** the same notification within a second.
- **Too many:** more than five in five seconds, all apps together.

It never throws.

## Limits

| Name | Value | What it is |
| --- | --- | --- |
| `MAX_TEXT`, `MAX_LABEL` | 120, 40 | where the text and the label are cut |
| `DEFAULT_MS` | 5000 | how long the game shows one with no time given |
| `MIN_MS`, `MAX_MS` | 1500, 30000 | the limits of `ms` |
| `WAIT_MS` | 3000 | how long one is held for a page that is still loading |
| `MAX_IN_WINDOW`, `WINDOW_MS` | 5, 5000 | at most this many in this time |
| `REPEAT_MS` | 1000 | the same one is not shown again within this time |
| `PRIORITIES` | | the four names `priority` takes |

## A simple example

```js
// with the app's title above the text
me.notify("Lap saved");

// the same call without the app handle
ACEUIAppLoader.notify.show("Lap saved", { label: "My App" });
```

## An advanced example

A helper that falls back to the app's own panel, a notification that stays longer, one the player may filter, and several things said in one.

```js
const notify = ACEUIAppLoader.notify;

// tell the player; where the game will not show it, say it on the app's own panel
const tell = function (text, options) {
    if (notify.show(text, options)) { return true; }

    banner.textContent = text;          // refused, filtered by the player, or over the limit

    return false;
};

// stays twelve seconds, under a heading of its own
tell("Pit window opens in 2 laps", { label: "Strategy", ms: 12000 });

// something the player can do without: their own filter decides
tell("Tyres are up to temperature", { label: "Tyres", priority: "low" });

// at most five in five seconds, all apps together: say several things in one
const summary = ["P3", "gap +1.2", "fuel for 3 laps"].join("  -  ");

tell(summary, { label: "" });           // "" is no label at all

// a text over the limit is cut: check before, and put what matters first
const fits = function (text) { return text.length <= notify.MAX_TEXT; };
```

## How it reaches the game

The notification is handed to the panel's own function on the page. Nothing is sent through `engine.trigger`, which passes an event to the game itself when no listener on the page takes it.

## See also

- [Showing a notification](../guides/showing-a-notification.md)
- [Kinds of notification](../guides/kinds-of-notification.md)
- [The library at a glance](the-library-at-a-glance.md)
