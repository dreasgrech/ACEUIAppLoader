# Which part do I need

The reference pages are named after the parts of the library. This page goes the other way: from what you want to do, to the part and its page.

## On the screen

| I want to | Use | Read |
| --- | --- | --- |
| show a panel the player can drag | `me.panel` | [The app handle](../getting-started/the-app-handle.md) |
| run code every frame | `me.panel`, or `loop.start` with no panel | [loop](loop-reference.md) |
| do something at a fixed rate | `loop.sampler` | [loop](loop-reference.md) |
| open a window with a title bar | `window.open` | [Windows](../surfaces/windows.md) |
| scroll a long list | `scroll.attach` | [scroll](scroll-reference.md) |
| build a bar, a dial or a graph | plain elements moved with `transform` | [Building controls](../controls/building-controls.md) |
| let the player resize the panel | `me.scale` | [The app handle](../getting-started/the-app-handle.md) |

## The player's choices

| I want to | Use | Read |
| --- | --- | --- |
| give the app options | `settings.define` | [An options window for your app](../surfaces/an-options-window-for-your-app.md) |
| a show/hide key the player can change | a `key` option and `me.toggle` | [The app lifecycle](../getting-started/the-app-lifecycle.md) |
| any other hotkey | `keys.bind` | [keys](keys-reference.md) |
| a text box that does not drive the car | `input.bindFocus` | [Taking the keyboard](../guides/taking-the-keyboard.md) |
| start the app on one HUD only | `"show"` in `app.json` | [The app.json file](../getting-started/app-json.md) |

## Remembering

| I want to | Use | Read |
| --- | --- | --- |
| keep a small value across a pause | `me.remember`, `me.recall` | [The app handle](../getting-started/the-app-handle.md) |
| keep a save across restarts | `persist.updateStore` | [Keeping state](../guides/keeping-state.md) |
| keep a window open across a pause | `window.reopen` | [Windows that survive a reload](../surfaces/windows-that-survive-a-reload.md) |

## The game

| I want to | Use | Read |
| --- | --- | --- |
| read the car, the timing, the session | the game's `Model` objects | [Reading the game's data](../guides/reading-the-games-data.md) |
| ask the game for something | `game.request` | [Asking the game](../guides/asking-the-game.md) |
| tell the player something | `me.notify` | [Showing a notification](../guides/showing-a-notification.md) |
| ask the player a question | `me.dialog` | [Asking in a dialog](../guides/asking-in-a-dialog.md) |
| make a screen work with a controller | `nav.section` | [Working with a controller](../guides/working-with-a-controller.md) |
| add to one of the game's menus | `pages.after`, `pages.button` | [Changing the game's menus](../menus/changing-the-games-menus.md) |
| add a section to the UI APPS tab | `pages.settingsSection` | [A section on the UI APPS tab](../menus/a-section-on-the-ui-apps-tab.md) |

## Other apps

| I want to | Use | Read |
| --- | --- | --- |
| know whether another app is running | `loader.running`, inside `ready` | [loader](loader-reference.md) |
| offer something to other apps | `shared.register` | [shared](shared-reference.md) |
| ship several apps as one download | a pack | [A pack of apps](../getting-started/a-pack-of-apps.md) |

## See also

- [The library at a glance](the-library-at-a-glance.md): the same parts, by name
- [Recipes for a panel](../example/recipes-for-a-panel.md)
- [What the library already does](../getting-started/what-the-library-already-does.md)
