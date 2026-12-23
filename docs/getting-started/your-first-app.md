# Your first app

An app is one folder and an empty marker file. There is no registration step and nothing to rebuild.

## 1. Make the folder

```
myapp/
  app.json
  myapp.js
  myapp.css
```

`python tools/new_app.py myapp --title "My App"` writes this for you, with a preview page and a test file.

## 2. Describe it in app.json

```json
{ "version": "0.1.0", "styles": ["myapp.css"], "scripts": ["myapp.js"] }
```

The app's name is the folder's name: give it a prefix of your own, as [Naming your app](naming-your-app.md) explains. Every other key is optional: see [The app.json file](app-json.md).

## 3. Write the script

```js
const me = ACEUIAppLoader.app("myapp");

const attach = function (root) {
    const state = create(root);                                         // build your markup in root
    state.ui = me.panel(root, function (now) { tick(state, now); });   // draggable panel + frame loop
    return state;
};

const detach = function (state) {
    state.ui.stop();
};

me.mount(attach, detach);
```

The loader creates `<div id="myapp">` on the HUD before your script runs and hands it to `attach`. What `attach` returns is what `detach` gets.

## 4. Install it

```
python tools/install_app.py <repo>/myapp
```

This copies the folder into `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\` and writes the empty marker file.

## 5. See it in the game

Load into a car. To pick up a change, install again, then press Escape and resume: that reloads the HUD.

![The Pedal Graph app's panel at the foot of the HUD, in the car](https://github.com/user-attachments/assets/a36fa2b8-d63a-4fb0-a7e1-3d80d447fe4d)

## Good to know

- **`ACEPedalGraph` is the reference app.** `apps/devconsole` and `apps/profiler` in the loader's repository have the same shape.
- **Already have a mod that replaces the HUD page or `cohtml.js`?** Start at [Making an existing mod work with the loader](../existing-mods/making-an-existing-mod-work-with-the-loader.md).

## See also

- [The app lifecycle](the-app-lifecycle.md): when `attach` and `detach` run
- [The app handle](the-app-handle.md): everything on `me`
- [What the library already does](what-the-library-already-does.md): before you write a scroll bar or a hotkey
