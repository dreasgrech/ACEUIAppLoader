# A complete app

One small app from start to finish: a panel with the speed, the top speed of the drive, and a throttle bar. It has options, remembers the top speed, and stops cleanly.

It uses nothing that the other pages do not explain. What it adds is how the pieces fit in one file.

> **Not seen in the game yet.** The script runs in the loader's tests as it stands on these pages, and it is built from pieces the other pages show. The app as a whole has not been tried in the game.

## What it does

- **Shows the speed** in km/h or mph, and the highest speed since the last reset.
- **Shows the throttle** as a bar, which an option can hide.
- **Has three options:** the unit, the bar, and a Reset button.
- **Remembers the top speed** across pause and resume, to within a second.
- **Can be dragged,** and stays where it was left.

## The files

```
my-topspeed/
  app.json
  topspeed.js
  topspeed.css
```

The folder's name is the app's name. `my-` stands for a prefix of your own: see [Naming your app](../getting-started/naming-your-app.md).

## app.json

```json
{ "version": "1.0.0", "title": "Top Speed", "scripts": ["topspeed.js"], "styles": ["topspeed.css"] }
```

No `pages`, so it runs in the car only. See [The app.json file](../getting-started/app-json.md).

## topspeed.css

```css
#my-topspeed { position: absolute; left: 2rem; top: 8rem; width: 10rem; padding: 0.5rem 0.75rem; background-color: rgba(0, 0, 0, 0.75); color: #ffffff; }
.topspeed-now { font-size: 1.5rem; }
.topspeed-best { font-size: 0.9rem; opacity: 0.7; }
.topspeed-bar { position: relative; height: 0.4rem; margin-top: 0.4rem; background-color: rgba(255, 255, 255, 0.15); overflow: hidden; }
.topspeed-fill { position: absolute; left: 0; top: 0; width: 100%; height: 100%; background-color: #44ea78; transform-origin: 0 50%; transform: scaleX(0); }
#my-topspeed.topspeed-nobar .topspeed-bar { display: none; }
```

- **The root is placed absolutely.** The loader's panel moves it from there.
- **The bar's fill is placed absolutely** and sized with `transform`. See [A readout and a bar](../controls/a-readout-and-a-bar.md) for why.
- **The hidden bar is `display: none`,** which costs the engine nothing.

## topspeed.js

The script is on the next page, in five parts: [A complete app, step by step](a-complete-app-step-by-step.md).

## Installing it

As for any app: the folder goes into `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\`, and an empty file named `ACEUIAppLoader-my-topspeed.settingspreset` into `Saved Games\ACE\Video`. See [Your first app](../getting-started/your-first-app.md).

## Where each part is explained

| In this app | Its page |
| --- | --- |
| the panel and its frame loop | [The app handle](../getting-started/the-app-handle.md) |
| reading the car | [Reading the game's data](../guides/reading-the-games-data.md) |
| the options | [An options window for your app](../surfaces/an-options-window-for-your-app.md) |
| the remembered top speed | [The app handle](../getting-started/the-app-handle.md) |
| starting and stopping | [The app lifecycle](../getting-started/the-app-lifecycle.md) |
| writing only on a change | [Keeping an app fast](../practice/keeping-an-app-fast.md) |

## See also

- [A complete app, step by step](a-complete-app-step-by-step.md)
- [Building controls](../controls/building-controls.md)
- [Shipping your app](../getting-started/shipping-your-app.md)
