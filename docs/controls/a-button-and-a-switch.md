# A button and a switch

Controls the player clicks, inside a panel they can also drag.

The one thing to get right: a press on a control must not start a drag of the panel. `data-nodrag` on the element says so.

![The switch and the button of this page in the car, as the app on Building controls uses them: a switch labelled Graph that says ON, and a button SHOW ALL](../images/control-button-switch.jpg)

## A simple example

A button.

```js
const makeButton = function (parent, text, onPress) {
    const button = document.createElement("div");

    button.className = "myapp-button";
    button.textContent = text;
    button.setAttribute("data-nodrag", "");             // a press here is not the start of a drag

    button.addEventListener("click", function (e) {
        if (ACEUIAppLoader.otherButton(e)) { return; }  // the left button only

        ACEUIAppLoader.safely("[MyApp] " + text, function () { onPress(); });
    });
    parent.appendChild(button);

    return button;
};
```

```css
.myapp-button { padding: 0.35rem 0.75rem; margin: 0.25rem 0; background-color: #262626; color: #ffffff; text-align: center; cursor: pointer; }
.myapp-button:hover { background-color: #bd0000; }
```

Use it: `makeButton(root, "RESET", function () { laps.length = 0; });`

## An advanced example

A switch that remembers its state across a restart, shows it, and can be set from code.

```js
const makeSwitch = function (parent, label, key, initial, onChange) {
    const box = document.createElement("div");
    const name = document.createElement("div");
    const knob = document.createElement("div");
    let on = me.recall(key, initial) === true;          // what the player chose last time

    const paint = function () {
        box.classList.toggle("myapp-on", on);
        knob.textContent = on ? "ON" : "OFF";
    };
    const set = function (value, tell) {
        if (value === on) { return; }

        on = value;
        me.remember(key, on);
        paint();

        if (tell) { ACEUIAppLoader.safely("[MyApp] " + label, function () { onChange(on); }); }
    };

    box.className = "myapp-switch";
    name.className = "myapp-switch-name";
    knob.className = "myapp-switch-knob";
    name.textContent = label;
    box.setAttribute("data-nodrag", "");
    box.appendChild(name);
    box.appendChild(knob);
    box.addEventListener("click", function (e) {
        if (ACEUIAppLoader.otherButton(e)) { return; }

        set(!on, true);
    });
    parent.appendChild(box);
    paint();

    return {
        isOn: function () { return on; },
        set: function (value) { set(value === true, false); }      // from code: stored and shown, nobody told
    };
};
```

```css
.myapp-switch { display: flex; justify-content: space-between; padding: 0.35rem 0; cursor: pointer; }
.myapp-switch-knob { min-width: 2.5rem; text-align: center; background-color: #262626; color: rgba(255, 255, 255, 0.6); }
.myapp-switch.myapp-on .myapp-switch-knob { background-color: #44ea78; color: #000000; }
```

Use it: `const sound = makeSwitch(root, "Sound", "sound", true, function (on) { mute(!on); });`

## Why it is built this way

- **`data-nodrag`** keeps a press on the control from dragging the panel.
- **The left button only.** A right-click on your panel opens its options window.
- **The player's code runs inside `safely`,** so a mistake in a handler is a line in the log, not a dead control.
- **The state is a class and a word,** changed in one place, `paint`.

## Before you build many of these

A handful of switches is what [an options window](../surfaces/an-options-window-for-your-app.md) is for: the loader draws them, stores them, and puts an OPTIONS button on your row.

On the game's own menus, use the game's controls: [The game's own controls](../menus/the-games-own-controls.md).

## See also

- [Building controls](building-controls.md)
- [panel reference](../reference/panel-reference.md)
