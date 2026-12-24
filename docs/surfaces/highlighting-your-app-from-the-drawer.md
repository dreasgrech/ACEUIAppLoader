# Highlighting your app from the drawer

When the player points at an app's row in the drawer, the loader tints that app on the HUD in red, with its name. It answers "which of these panels is this one?".

![Pointing at a row in the drawer, on the right, tints that app's panel red on the HUD](../images/row-highlight.jpg)

The loader has to know which element on screen is your app. It looks in this order.

## 1. A panel made with `me.panel`

Nothing to do. A panel the loader made for you is highlighted.

```js
me.panel(root, onFrame);
```

## 2. A second panel of your own

A panel you attach yourself is found by its id. Start the id with your app's own, `me.hudId`.

```js
const second = ACEUIAppLoader.panel.attach(gauges, { hudId: me.hudId + "_gauges", storageKey: "myapp.gauges" });

// in your frame loop, every frame: it puts the panel back where the player left it
ACEUIAppLoader.panel.update(second, now);
```

## 3. Anything else: name it

For a widget that is not a panel, tell the loader what to highlight. Call this in your `attach`.

```js
me.widgets(function () { return [box, needle]; });
```

- Return the elements that are your app on screen. Each one is tinted.
- It is called about once a second while the pointer is on your row, so keep it cheap.
- Return an empty list to have nothing highlighted.

## 4. Otherwise: your root element

If your app has no panel and never calls `me.widgets`, the loader highlights your app's root element, the one `attach` is handed.

This works when your app made the root its widget, for example by positioning it:

```css
#myapp { position: absolute; left: 62%; top: 74%; }
```

The root is not highlighted when:

- it has no width or no height, which is what a root measures when everything in it is positioned on its own;
- it spans nine tenths of the screen or more, across or down;
- your app has called `me.widgets`, whatever it returned.

Needs loader 0.30.0 or newer. Before that, an app with no panel and no named widgets was not highlighted.

## Which one to use

| Your app | Do this |
| --- | --- |
| uses `me.panel` | nothing |
| draws its own box in its root | nothing, from 0.30.0; add `me.widgets` to cover older loaders |
| keeps its widget outside its root | `me.widgets` |
| has several widgets | `me.widgets`, returning all of them |
| changes the game's own HUD and shows nothing of its own | nothing: there is nothing to highlight |

## Good to know

- **Your options window is highlighted too**, while it is open.
- **An app that is switched off is not highlighted.**
- **A hidden element is skipped**: one with `display: none` or `visibility: hidden` set on it.
- **The player can turn highlighting off** in the drawer's own options.

## See also

- [The app drawer](the-app-drawer.md)
- [The app handle](../getting-started/the-app-handle.md)
- [drawer reference](drawer-reference.md)
