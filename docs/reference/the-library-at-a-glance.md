# The library at a glance

One global, `ACEUIAppLoader` (also `window.ACEUIAppLoader`), with one part per source file. Apps only ever talk to `ACEUIAppLoader.*`.

| Part | What it is for | Reference |
| --- | --- | --- |
| `ACEUIAppLoader` | version, page name, logging and small helpers | [core](core-reference.md) |
| `.console` | the captured console, kept across HUD reloads | [console](console-reference.md) |
| `.dom` | making elements, listeners, pressing controls | [dom](dom-reference.md) |
| `.keys` | hotkeys and recognising keys | [keys](keys-reference.md) |
| `.scroll` | scrolling a list | [scroll](scroll-reference.md) |
| `.persist` | the three places to keep state | [persist](persist-reference.md) |
| `.panel` | a draggable panel that remembers its position | [panel](panel-reference.md) |
| `.loop` | the frame loop and fixed-rate sampling | [loop](loop-reference.md) |
| `.shared` | what one app offers another | [shared](shared-reference.md) |
| `.game` | asking the game something | [game](game-reference.md) |
| `.nav` | an app's own screen in the game's pad navigation | [nav](nav-reference.md) |
| `.dialog` | a question in the game's own dialog | [dialog](dialog-reference.md) |
| `.notify` | a line of text in the game's own notifications | [notify](notify-reference.md) |
| `.pages` | changing the game's own menus | [pages](pages-reference.md) |
| `.loader` | finding, loading and starting apps | [loader](loader-reference.md) |
| `.uiapps` | the loader's section on the UI APPS tab | [uiapps](uiapps-reference.md) |
| `.names` | noticing a different app under a name. Loader 0.31.0 (not released yet) | [names](names-reference.md) |
| `.input` | keeping typed keys out of the car | [input](input-reference.md) |
| `.drawer` | the app drawer | [drawer](../surfaces/drawer-reference.md) |
| `.window` | draggable windows | [window](../surfaces/window-reference.md) |
| `.settings` | an options window per app | [settings](../surfaces/settings-reference.md) |

Each part builds on ones that load before it. The exact load order is `LIB_ORDER` in `tools/build_loader.py`.

Looking for a part by what it does? See [Which part do I need](which-part-do-i-need.md).

## Where to start instead

Most apps need only the app handle and a few calls:

- [The app handle](../getting-started/the-app-handle.md): everything on `me`
- [What the library already does](../getting-started/what-the-library-already-does.md)
- [The app drawer](../surfaces/the-app-drawer.md), [Windows](../surfaces/windows.md) and [An options window for your app](../surfaces/an-options-window-for-your-app.md)
