# An options window for your app

Declare what your app has. The loader stores the values, draws the controls in a window, and tells the app when something changes.

The player opens that window with **OPTIONS** on the app's row in the drawer. In code the part is called `ACEUIAppLoader.settings`, and one value in it is a setting.

![Pedal Graph's options window: sections of switches, buttons and a reset](https://github.com/user-attachments/assets/7761c2d8-4e9e-4ae9-aa3a-b8d716583d90)

```js
const opts = ACEUIAppLoader.settings.define("devconsole", [
    { key: "toggleKey", type: "key",    label: "Toggle key",    value: "Backquote" },
    { key: "scale",     type: "range",  label: "Panel scale",   value: 1, min: 0.6, max: 2, step: 0.1 },
    { key: "follow",    type: "toggle", label: "Follow newest", value: true },
    { key: "theme",     type: "choice", label: "Theme", value: "dark", options: ["dark", "light"] }
]);

opts.scale;                                    // the stored value, already merged over the default
```

The app never touches storage or builds a form.

## Reading and following a value

```js
ACEUIAppLoader.settings.get("devconsole", "scale");
ACEUIAppLoader.settings.onChange("devconsole", function (key, value) { ... });
```

## How the player gets to it

- **An OPTIONS button appears on your row in the app drawer.** Declaring settings is all it takes.
- **A right-click on your app opens the same window.** See [Right-click and the options window](right-click-and-the-options-window.md).

The window is an ordinary loader window: draggable, with an [X], and its position is remembered per app.

Settings do not unfold inside the drawer. With more than a couple of apps, an inline pane pushes every row below it down the list.

## Opening it from code

| Call | What it does |
| --- | --- |
| `settings.open(app, near)` | opens the window; `near` is an element to open it beside |
| `settings.close(app)` | closes it |
| `settings.toggle(app)` | opens or closes it |
| `settings.isOpen(app)` | whether it is open |

## Where the values are kept

In more than one store, so a value is there the moment the app asks and also survives a restart. See [Where switches and settings are kept](where-switches-and-settings-are-kept.md).

If the HUD store is not loaded yet when the app declares its settings, its contents are adopted when it appears:

- Stored values replace the defaults, and `onChange` listeners hear about it, exactly as if the player had just moved them.
- A value the player changed before that moment is newer than the disk, and is written to the store instead.

`me.remember` and `me.recall` behave the same way.

## See also

- [Setting types](setting-types.md)
- [Laying out the options window](laying-out-the-options-window.md)
- [settings reference](settings-reference.md)
