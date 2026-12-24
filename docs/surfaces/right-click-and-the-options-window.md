# Right-click and the options window

A right-click on an app opens its options window beside it. A right-click on the app or on the window shuts it again.

## When it applies

It comes with every panel made by `me.panel`.

- **In an app that declares settings,** it opens the options window.
- **In an app that gave its own opener with `me.options(open)`** and declares no settings, it calls that opener.
- The log says `[settings] <app>: opened by a right-click on the app`.

## Where the window goes

It opens beside the app, on the side with room for it.

- Once laid out, it is kept on screen and that spot is stored. The reopen after a reload brings it back there.
- The next right-click places it afresh, beside the app wherever the app is by then.
- A position the player drags it to wins from then on.

## Switching it off

From the widest to the narrowest:

| Who | How | What it stops |
| --- | --- | --- |
| the player | the drawer's *Right-click an app for its options* | every app's right-click |
| the app | `define(app, specs, { rightClick: false })` | this app's right-click |
| the app | `me.panel(root, onFrame, { rightClick: false })` | a right-click on that panel |
| the app | `define(app, specs, { rightClickCloses: false })` | only the right-click on the window shutting it |
| a part of the app | a `data-noright` attribute on an element | a right-click inside it |

- With `me.panel`'s option, the window's own right-click still follows `define`.
- `data-noright` on the panel's root covers all of it. DOOM's screen has it, where right-click is "use".
- A later `define` that does not name `rightClick` or `rightClickCloses` keeps them as they were.

## Using the right button yourself

A right-click is a press that reports `e.button === 2`. The `contextmenu` event is not used. An app that wants a right-click uses the press, as DOOM does.

The loader leaves a right press alone when:

- a listener inside the panel handled it with `preventDefault`;
- it was tapped while the left button is held anywhere on the page.

A listener added on the root after `me.panel` runs too late for that; use a child or a capture listener.

## The click after a right or middle press

The click that follows the release of a middle or right press on a panel presses nothing inside it. Only `data-noright` exempts a part.

An engine that sends that click would otherwise press the control under the pointer too.

## Only the left button drags

Only the left button drags a panel, a window, a scrollbar or an order row. A middle or right release does not end a left drag.

## A panel you attach yourself

A panel built with `ACEUIAppLoader.panel.attach` gets the behaviour by passing `onRightClick`:

```js
const panel = ACEUIAppLoader.panel.attach(root, {
    hudId: me.hudId,
    storageKey: me.storageKey,
    onRightClick: function () { return ACEUIAppLoader.settings.rightClick(me.name, root); }
});
```

## See also

- [settings reference](settings-reference.md)
- [panel reference](../reference/panel-reference.md)
