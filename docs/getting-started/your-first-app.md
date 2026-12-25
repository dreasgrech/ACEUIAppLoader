# Your first app

An app is one folder and an empty marker file. There is no registration step and nothing to rebuild.

All you need is a text editor. The loader's repository has Python tools that save some typing; each is marked **Optional** below, and nothing here depends on them.

## 1. Make the folder

```
myapp/
  app.json
  myapp.js
  myapp.css
```

Three empty text files to begin with.

> **Optional:** `python tools/new_app.py myapp --title "My App"` writes a starting app for you, with a preview page and a test file.

## 2. Describe it in app.json

```json
{ "version": "0.1.0", "styles": ["myapp.css"], "scripts": ["myapp.js"] }
```

The app's name is the folder's name: give it a prefix of your own, as [Naming your app](naming-your-app.md) explains. Every other key is optional: see [The app.json file](app-json.md).

## 3. Write the script

`myapp.js`, a panel that shows the throttle:

```js
(function () {
    const me = ACEUIAppLoader.app("myapp");

    const attach = function (root) {
        const state = { value: document.createElement("div"), shown: "", ui: null };

        root.appendChild(state.value);                      // build your markup once

        state.ui = me.panel(root, function () {             // draggable, remembers its place, runs every frame
            const car = window.ModelCurrentCar;
            const text = car && car.has_focused_car ? "Throttle " + Math.round((car.gas_percent || 0) * 100) + "%" : "-";

            if (text !== state.shown) {                     // touch the page only when something changed
                state.shown = text;
                state.value.textContent = text;
            }
        });

        return state;
    };

    const detach = function (state) {
        state.ui.stop();
        state.value.remove();
    };

    me.mount(attach, detach);
}());
```

`myapp.css`:

```css
#myapp {
    position: absolute;
    left: 2rem;
    top: 5rem;
    padding: 0.5rem 1rem;
    background-color: rgba(0, 0, 0, 0.75);
    color: #ffffff;
    font-size: 1.25rem;
}
```

The loader creates `<div id="myapp">` on the HUD before your script runs and hands it to `attach`. What `attach` returns is what `detach` gets.

The script is wrapped in `(function () { ... }());` so that its names are its own. Every app's script runs in the same page, and of two that both declared `me` at the top, the second would not start.

## 4. Install it

Close the game, then:

1. Copy the `myapp` folder into `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\`.
2. Make an empty file named `ACEUIAppLoader-myapp.settingspreset` in `Saved Games\ACE\Video`. That is the marker.

```
Saved Games\ACE\
    mods\uiresources\ACEUIAppLoader\myapp\    app.json  myapp.js  myapp.css
    Video\ACEUIAppLoader-myapp.settingspreset
```

> **Optional:** `python tools/install_app.py <path to>/myapp` does both steps.

## 5. See it in the game

Load into a car. A small dark box near the top left shows the throttle, and you can drag it anywhere. The game remembers where you left it.

To pick up a change, copy the changed files over again, then press Escape and resume: that reloads the HUD.

![What the code on this page shows in the car: a small dark box reading "Throttle 90%"](../images/first-app.jpg)

## Good to know

- **`ACEPedalGraph` is the reference app.** `apps/devconsole` and `apps/profiler` in the loader's repository have the same shape.
- **Already have a mod that replaces the HUD page or `cohtml.js`?** Start at [Making an existing mod work with the loader](../existing-mods/making-an-existing-mod-work-with-the-loader.md).

## See also

- [A complete app](../example/a-complete-app.md): the next step, with options and remembered state
- [The app lifecycle](the-app-lifecycle.md): when `attach` and `detach` run
- [The app handle](the-app-handle.md): everything on `me`
- [What the library already does](what-the-library-already-does.md): before you write a scroll bar or a hotkey
