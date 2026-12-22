# notify reference

`ACEUIAppLoader.notify` shows a line of text in the game's own notifications. In loader releases after 0.29.1. Source: `src/ACEUIAppLoader.notify.js`.

Start with [Showing a notification](../guides/showing-a-notification.md).

| Name | What it is |
| --- | --- |
| `show(text, options)` | shows a notice; `true` when the panel took it or it is held |
| `available()` | whether this page's notification panel can take a notice now |
| `PRIORITIES` | the four names `priority` takes |
| `DEFAULT_MS` | how long the game shows a notice with no time given |
| `MIN_MS`, `MAX_MS` | the limits of `ms` |
| `MAX_TEXT`, `MAX_LABEL` | where the text and the label are cut |
| `WAIT_MS` | how long a notice is held for a page that is still loading |
| `MAX_IN_WINDOW`, `WINDOW_MS` | at most this many notices in this time |
| `REPEAT_MS` | a notice that was taken or held is not shown again within this time |

## Options of `show`

`{ label, ms, priority }`. Nothing else in the object is read.

`me.notify(text, options)` on the app handle is the same call with the app's title as the label.

## What `show` refuses

- a text that is not text, or is empty;
- options that are not an object;
- a label that is not text, a time that is not a number;
- a priority that is not one of the four names.

Each is said in the log once a page.

It also answers `false`, with nothing wrong in the call, for a repeat within `REPEAT_MS` and for a notice over the limit.

## How it reaches the game

The notice is handed to the panel's own function on the page. Nothing is sent through `engine.trigger`, which passes an event to the game itself when no listener on the page takes it.
