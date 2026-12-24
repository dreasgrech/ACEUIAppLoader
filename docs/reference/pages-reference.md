# pages reference

`ACEUIAppLoader.pages` changes the game's own menus: the pause menu, Settings, the server list, any page. Source: `src/ACEUIAppLoader.pages.js`.

Start with [Changing the game's menus](../menus/changing-the-games-menus.md) and its rules: a game update can move anything you hook.

## Calls

| Call | What it does |
| --- | --- |
| `after(tag, method, fn, options)` | runs `fn(component)` after a method of one of the game's components; returns an unhook |
| `button(options)` | makes one of the game's buttons, which a controller can reach too |
| `slider(options)` | makes one of the game's sliders |
| `toggle(options)` | makes an Off and On slider |
| `setValue(slider, value)` | puts a value on a slider without a change event: its first value, or one put back |
| `setToggle(toggle, on)` | the same, for a toggle |
| `tooltip(node, text)` | shows `text` in the game's hint bar while `node` is under the pointer or the focus |
| `showTooltip(text)` | shows a text in the hint bar now |
| `settingsSection(options)` | adds a section to the UI APPS tab in Settings > Gameplay; returns a remove |

## `after`

- **It runs at once for components already drawn**, and on every later draw.
- **`fn` may return a function that undoes what it did.**
- **The unhook takes the hook off and calls every undo.** Call it in `detach`.
- **A hook that throws is switched off for the page**, and logged with its `owner`.

Options: `owner` (your app's name) and `existing` (`true` to also run at once for any method, `false` never to).

## Options of the controls

| Option | On | What it is |
| --- | --- | --- |
| `label` | all three | the text |
| `onPress(e)` | button | called on a click and on Confirm |
| `onChange(value, index)` | slider | called on every change the player makes |
| `onChange(on)` | toggle | the same, with `true` or `false` |
| `values`, `value` | slider | a list of texts, and the one that is set |
| `min`, `max`, `step`, `unit` | slider | a number slider, in place of `values` |
| `value` | toggle | `true` or `false` |
| `note` | slider, toggle | dimmer text beside the label |
| `tooltip` | all three | a text for the hint bar, or a function that returns one |
| `audio` | button | one of the game's sounds, such as `"GUI_CONFIRM"` |
| `id`, `className` | all three | for your stylesheet. Never one of the game's own ids |
| `owner` | all three | your app's name, for the log |

## Options of `settingsSection`

`{ owner, title, build }`. `build(body, ctx)` runs each time the page is drawn; `ctx` has `page`, `markDirty()`, `onApply(fn)` and `onCancel(fn)`. See [A section on the UI APPS tab](../menus/a-section-on-the-ui-apps-tab.md).

## Values

| Name | What it is |
| --- | --- |
| `LIFECYCLE` | the three methods every component runs as it is drawn: `onTemplateLoaded`, `bindControls`, `init` |
| `OFF_ON` | the game's own words for Off and On, which a toggle shows |
| `SETTINGS_TAG` | the component that is the Gameplay settings page |
| `APPS_MODE`, `APPS_LABEL`, `APPS_TAB_ID` | the UI APPS tab's mode, label and id |

## A simple example

A button of your own in the pause menu.

```js
const pages = ACEUIAppLoader.pages;

const unhook = pages.after("ks-pausemenu", "onTemplateLoaded", function (menu) {
    const exit = menu.querySelector("#btnExit");

    if (!exit) { return null; }                     // the game's markup changed: do nothing

    const button = pages.button({ label: "MY APP", onPress: openMine, owner: me.name });

    exit.parentNode.insertBefore(button, exit);

    return function () { button.remove(); };        // how to undo it
}, { owner: me.name });
```

Call `unhook()` in `detach`: it takes the hook off and removes the button.

## An advanced example

A section on the UI APPS tab with a list slider, a number slider and a toggle, each with a hint, and Cancel putting all three back.

```js
const pages = ACEUIAppLoader.pages;
const SIZES = ["SMALL", "MEDIUM", "LARGE"];

const remove = pages.settingsSection({ owner: me.name, title: "MY APP", build: function (body, ctx) {
    const saved = load();                           // { size: "MEDIUM", opacity: 80, sound: true }
    const pending = Object.assign({}, saved);
    const set = function (key) {
        return function (value) { pending[key] = value; ctx.markDirty(); };
    };

    const size = pages.slider({ label: "Size", values: SIZES, value: saved.size, owner: me.name,
        tooltip: "How big the panel is drawn", onChange: set("size") });
    const opacity = pages.slider({ label: "Opacity", note: "background only", min: 20, max: 100, step: 10, unit: "%",
        value: saved.opacity, owner: me.name, onChange: set("opacity") });
    const sound = pages.toggle({ label: "Sound", value: saved.sound, owner: me.name,
        tooltip: function () { return pending.sound ? "On: a beep on a new best lap" : "Off: silent"; },
        onChange: set("sound") });

    [size, opacity, sound].forEach(function (control) { body.appendChild(control); });

    ctx.onApply(function () {
        Object.assign(saved, pending);
        store(saved);
    });
    ctx.onCancel(function () {
        Object.assign(pending, saved);
        pages.setValue(size, saved.size);
        pages.setValue(opacity, saved.opacity);
        pages.setToggle(sound, saved.sound);
    });
} });
```

Call `remove()` in `detach`. List `"settings.html"` in your app's `pages`.

## See also

- [The game's own controls](../menus/the-games-own-controls.md)
- [How the game's menus are built](../menus/how-the-games-menus-are-built.md)
- [The library at a glance](the-library-at-a-glance.md)
