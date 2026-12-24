# Building controls

How to build the things an app shows: a number, a bar, a button, a gauge, a graph. Each page has a simple version and an advanced one, with the stylesheet it needs.

| Page | Simple | Advanced |
| --- | --- | --- |
| [A readout and a bar](a-readout-and-a-bar.md) | a labelled number | a level bar with a peak marker and a warning colour |
| [A button and a switch](a-button-and-a-switch.md) | a button | a switch that remembers its state |
| [A gauge](a-gauge.md) | a needle | a needle that eases, with a number and a red zone |
| [A scrolling graph](a-scrolling-graph.md) | a sweep graph | a graph that scrolls smoothly at a fixed rate |

## The four rules

Every control here keeps them. They are what the game's engine asks for.

1. **Build the elements once.** Never while driving.
2. **Afterwards change only text, a class, or `transform`.**
3. **Write only when the value has changed.**
4. **Keep the look in the stylesheet.** The script changes classes.

The reasons are on [Keeping an app fast](../practice/keeping-an-app-fast.md).

## Each control is a function

Every page gives a function that builds one control and returns what you call to update it:

```js
const speed = makeReadout(root, "SPEED");       // once, in attach

speed.set("184 km/h");                          // every frame
```

Copy the function and its stylesheet into your app, and change the class names to your own.

## Putting them together

One app with all four advanced controls, reading the car every frame.

![The app in the car: a dark panel with the speed, a throttle bar, a rev dial, a scrolling graph, a switch and a button](../images/controls-panel.jpg)

```js
const me = ACEUIAppLoader.app("controls");

const attach = function (root) {
    const state = {
        speed: makeReadout(root, "SPEED"),
        throttle: makeBar(root, "THR", { warnAt: 0.95 }),
        revs: makeGauge(root, { min: 0, max: 100, redline: 90, unit: "%" }),
        graph: makeScrollingGraph(root, { samples: 120, hz: 30 }),
        graphOn: null,
        last: 0,
        ui: null
    };

    state.graphOn = makeSwitch(root, "Graph", "graph", true, function (on) {
        root.classList.toggle("controls-nograph", !on);
    });
    root.classList.toggle("controls-nograph", !state.graphOn.isOn());
    makeButton(root, "SHOW ALL", function () {
        state.graphOn.set(true);
        root.classList.remove("controls-nograph");
    });

    state.ui = me.panel(root, function (now) {
        const car = window.ModelCurrentCar;

        if (!car || !car.has_focused_car || ACEUIAppLoader.hudHidden()) { return; }

        state.speed.set(Math.round(car.display_speed_kmh || 0) + " km/h");
        state.throttle.set(car.gas_percent || 0, now);
        state.revs.update((car.rpm_percent || 0) * 100, state.last ? now - state.last : 16);
        state.graph.frame(car.gas_percent || 0, now);
        state.last = now;
    });

    return state;
};

const detach = function (state) {
    state.ui.stop();
};

me.mount(attach, detach);
```

```css
#controls { position: absolute; left: 2rem; top: 8rem; width: 12rem; padding: 0.75rem; background-color: rgba(0, 0, 0, 0.75); color: #ffffff; font-size: 1rem; }
#controls.controls-nograph .myapp-graph { display: none; }
```

The script file is `(function () {`, the six functions from the four pages, this, and `}());` to close. Wrapped like that, its names are its own: every app's script runs in the same page. The stylesheet is theirs, then this.

## Before you build your own

- **A handful of options?** Use [an options window](../surfaces/an-options-window-for-your-app.md): the loader draws and stores them.
- **A list that scrolls?** Use [`ACEUIAppLoader.scroll`](../reference/scroll-reference.md).
- **A second surface?** Use [a window](../surfaces/windows.md).
- **On the game's own menus?** Use [the game's own controls](../menus/the-games-own-controls.md).

## See also

- [Reading the game's data](../guides/reading-the-games-data.md)
- [Keeping an app fast](../practice/keeping-an-app-fast.md)
- [Your first app](../getting-started/your-first-app.md)
