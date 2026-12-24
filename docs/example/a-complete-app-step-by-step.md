# A complete app, step by step

The script of [A complete app](a-complete-app.md), in the order it is written. The five blocks, one after another, are the whole of `topspeed.js`.

The first block opens a function and the last closes it. Everything between is inside, so none of the app's names can meet another app's: every app's script runs in the same page.

## 1. Who the app is, and its options

```js
(function () {
    const me = ACEUIAppLoader.app("my-topspeed");
    const settings = ACEUIAppLoader.settings;
    const MPH_PER_KMH = 0.621371;
    const SAVE_EVERY_MS = 1000;
    let running = null;                                     // the state while the app is up

    const reset = function () {
        me.forget("top");

        if (running) { running.top = 0; running.saved = 0; }
    };

    settings.define(me.name, [
        { key: "unit", type: "choice", label: "Unit", value: "km/h", options: ["km/h", "mph"] },
        { key: "showThrottle", type: "toggle", label: "Throttle bar", value: true },
        { key: "reset", type: "action", label: "Top speed", button: "Reset", press: reset }
    ]);
```

- **The options are declared once, when the script loads,** not in `attach`. The loader draws them, stores them, and puts OPTIONS on the app's row.
- **`reset` works whether the app is up or not.** The player can open the options of an app that is switched off.

## 2. Building the panel

```js
    const line = function (parent, className) {
        const node = document.createElement("div");

        node.className = className;
        parent.appendChild(node);

        return node;
    };

    const build = function (root) {
        const top = Number(me.recall("top", 0)) || 0;
        const state = { root: root, now: line(root, "topspeed-now"), best: line(root, "topspeed-best"), bar: line(root, "topspeed-bar"), fill: null,
            top: top, saved: top, savedAt: 0, shownNow: "", shownBest: "", shownFill: -1, ui: null, stopOptions: null };

        state.fill = line(state.bar, "topspeed-fill");

        return state;
    };
```

- **Every element is made here, once.** Nothing is created while driving.
- **The top speed starts from what was remembered,** so a pause does not lose it.

## 3. Every frame

```js
    const speedText = function (kmh) {
        return settings.get(me.name, "unit") === "mph" ? Math.round(kmh * MPH_PER_KMH) + " mph" : Math.round(kmh) + " km/h";
    };

    const frame = function (state, now) {
        const car = window.ModelCurrentCar;

        if (ACEUIAppLoader.hudHidden() || !car || !car.has_focused_car) { return; }

        const kmh = car.display_speed_kmh || 0;
        const throttle = ACEUIAppLoader.clamp(car.gas_percent || 0, 0, 1);
        const nowText = speedText(kmh);

        if (kmh > state.top) { state.top = kmh; }

        const bestText = "Top " + speedText(state.top);

        if (nowText !== state.shownNow) {
            state.shownNow = nowText;
            state.now.textContent = nowText;
        }

        if (bestText !== state.shownBest) {
            state.shownBest = bestText;
            state.best.textContent = bestText;
        }

        if (Math.abs(throttle - state.shownFill) > 0.005) {
            state.shownFill = throttle;
            state.fill.style.transform = "scaleX(" + throttle.toFixed(3) + ")";
        }

        // kept at most once a second: a save every frame of a long straight would be sixty a second
        if (Math.round(state.top) !== state.saved && now - state.savedAt > SAVE_EVERY_MS) {
            state.saved = Math.round(state.top);
            state.savedAt = now;
            me.remember("top", state.saved);
        }
    };
```

- **Reading the car is cheap; writing to the page is not.** Each of the three writes happens only when what is shown would change.
- **Nothing is done while the HUD is hidden** or the player is not in a car.
- **The unit is read every frame,** so a change in the options shows at once with no code of its own.

## 4. Acting on an option

```js
    const showBar = function (state, on) {
        ACEUIAppLoader.dom.setClass(state.root, "topspeed-nobar", !on);
    };
```

One class on the root, and the stylesheet does the rest.

## 5. Starting and stopping

```js
    const attach = function (root) {
        const state = build(root);

        showBar(state, settings.get(me.name, "showThrottle"));
        state.stopOptions = settings.onChange(me.name, function (key, value) {
            if (key === "showThrottle") { showBar(state, value); }
        });
        state.ui = me.panel(root, function (now) { frame(state, now); });
        running = state;

        return state;
    };

    const detach = function (state) {
        running = null;
        state.ui.stop();
        state.stopOptions();
        me.remember("top", Math.round(state.top));
        showBar(state, true);
        state.now.remove();
        state.best.remove();
        state.bar.remove();
    };

    me.mount(attach, detach);
}());
```

- **`attach` returns the state, and `detach` gets it back.** The loader calls them when the player switches the app on and off.
- **`detach` undoes what `attach` did:** the frame loop, the listener, the class and the elements. Where the player dragged the panel to stays.
- **A pause does not call `detach`.** The page is simply loaded again, which is why the top speed is also saved while driving.
- **`me.panel` makes the root draggable** and remembers where it was left.

## Making it yours

- **More readings:** add a line in `build` and a write in `frame`. The fields are in [Reading the game's data](../guides/reading-the-games-data.md).
- **A better bar or a dial:** take one from [Building controls](../controls/building-controls.md).
- **A key that resets:** a `key` option and `ACEUIAppLoader.keys.bind`. See the [keys reference](../reference/keys-reference.md).
- **A value that must survive a restart of the game:** `persist.updateStore`. See [Keeping state](../guides/keeping-state.md).

## See also

- [A complete app](a-complete-app.md)
- [Trying your app](../getting-started/trying-your-app.md)
- [Keeping an app fast](../practice/keeping-an-app-fast.md)
