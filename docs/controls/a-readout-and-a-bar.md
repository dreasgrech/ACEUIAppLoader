# A readout and a bar

The two controls most apps start with: a number the player reads, and a bar that shows a level.

Both follow the same rule: build the elements once, and afterwards change only text and `transform`. See [Keeping an app fast](../practice/keeping-an-app-fast.md).

![The two examples of this page in the car: the readout says SPEED 69 km/h, and under it the bar is a third full and green, with a white marker where the throttle was a moment ago](../images/control-readout-bar.jpg)

## A simple example

A labelled number that is written only when it changes.

```js
const makeReadout = function (parent, label) {
    const box = document.createElement("div");
    const name = document.createElement("div");
    const value = document.createElement("div");
    let shown = "";

    box.className = "myapp-readout";
    name.className = "myapp-readout-name";
    value.className = "myapp-readout-value";
    name.textContent = label;
    box.appendChild(name);
    box.appendChild(value);
    parent.appendChild(box);

    return {
        set: function (text) {
            if (text === shown) { return; }         // the same as last time: touch nothing

            shown = text;
            value.textContent = text;
        }
    };
};
```

```css
.myapp-readout { display: flex; justify-content: space-between; padding: 0.25rem 0; }
.myapp-readout-name { color: rgba(255, 255, 255, 0.6); }
.myapp-readout-value { color: #ffffff; font-weight: 600; }
```

Use it: `const speed = makeReadout(root, "SPEED");` once, then `speed.set(Math.round(car.display_speed_kmh) + " km/h");` every frame.

## An advanced example

A level bar with a marker that holds the highest value for a moment, and a warning colour above a limit.

```js
const makeBar = function (parent, label, options) {
    const opts = options || {};
    const warnAt = typeof opts.warnAt === "number" ? opts.warnAt : 2;       // above 1: never warns
    const holdMs = opts.holdMs || 1000;
    const box = document.createElement("div");
    const fill = document.createElement("div");
    const peak = document.createElement("div");
    let shown = -1;
    let peakValue = 0;
    let peakAt = 0;
    let warned = false;

    box.className = "myapp-bar";
    fill.className = "myapp-bar-fill";
    peak.className = "myapp-bar-peak";
    box.setAttribute("data-label", label);
    box.appendChild(fill);
    box.appendChild(peak);
    parent.appendChild(box);

    return {
        set: function (value, now) {
            const level = ACEUIAppLoader.clamp(value, 0, 1);

            // the marker: up at once, down only after it has been held
            if (level >= peakValue || now - peakAt > holdMs) {
                peakValue = level;
                peakAt = now;
                peak.style.transform = "translateX(" + (level * 100).toFixed(1) + "%)";
            }

            if (Math.abs(level - shown) < 0.002) { return; }    // too small to see: write nothing

            shown = level;
            fill.style.transform = "scaleX(" + level.toFixed(3) + ")";

            if ((level >= warnAt) !== warned) {
                warned = level >= warnAt;
                box.classList.toggle("myapp-warn", warned);
            }
        }
    };
};
```

```css
.myapp-bar { position: relative; height: 0.5rem; margin: 0.25rem 0; background-color: rgba(255, 255, 255, 0.15); overflow: hidden; }
.myapp-bar-fill { position: absolute; left: 0; top: 0; width: 100%; height: 100%; background-color: #44ea78; transform-origin: 0 50%; transform: scaleX(0); }
.myapp-bar-peak { position: absolute; left: 0; top: 0; width: 100%; height: 100%; border-left: 2px solid #ffffff; }
.myapp-bar.myapp-warn .myapp-bar-fill { background-color: #bd0000; }
```

Use it: `const throttle = makeBar(root, "THR", { warnAt: 0.95 });` once, then `throttle.set(car.gas_percent, now);` every frame.

## Why it is built this way

- **The fill is as wide as the bar and scaled down,** not given a width. Scaling does not make the engine lay the page out again.
- **The marker is as wide as the bar too,** with only its left edge drawn. Sliding it by a percentage of its own width puts that edge at the level.
- **The colour is a class.** What "warning" looks like stays in the stylesheet.
- **The fill is positioned.** In the game, a child that is only given `height: 100%` was not drawn at all (seen 2026-12-24).

## See also

- [Building controls](building-controls.md)
- [A gauge](a-gauge.md)
