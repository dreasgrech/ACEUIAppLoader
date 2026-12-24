# A gauge

A needle on a dial. It is one element, turned with `transform: rotate`.

![The advanced example of this page in the car: a dark round dial with a white needle a little left of upright, and 45% under it](../images/control-gauge.jpg)

## A simple example

A needle that follows a value between two angles.

```js
const makeNeedle = function (parent, minAngle, maxAngle) {
    const dial = document.createElement("div");
    const needle = document.createElement("div");
    let shown = "";

    dial.className = "myapp-dial";
    needle.className = "myapp-needle";
    dial.appendChild(needle);
    parent.appendChild(dial);

    return {
        set: function (fraction) {
            const angle = minAngle + (maxAngle - minAngle) * ACEUIAppLoader.clamp(fraction, 0, 1);
            const transform = "rotate(" + angle.toFixed(1) + "deg)";

            if (transform === shown) { return; }        // the same angle to a tenth of a degree: write nothing

            shown = transform;
            needle.style.transform = transform;
        }
    };
};
```

```css
.myapp-dial { position: relative; width: 6rem; height: 6rem; border-radius: 50%; background-color: rgba(0, 0, 0, 0.6); }
.myapp-needle { position: absolute; left: 50%; bottom: 50%; width: 2px; height: 45%; background-color: #ffffff; transform-origin: 50% 100%; }
```

Use it: `const revs = makeNeedle(root, -120, 120);` once, then `revs.set(car.rpm_percent);` every frame.

## An advanced example

A gauge whose needle eases towards the value at the same speed at any frame rate, with a number under it and a red zone.

```js
const makeGauge = function (parent, options) {
    const MIN_ANGLE = -120;
    const MAX_ANGLE = 120;
    const settleMs = options.settleMs || 120;           // how quickly the needle catches up
    const dial = document.createElement("div");
    const needle = document.createElement("div");
    const number = document.createElement("div");
    let angle = MIN_ANGLE;
    let shownAngle = "";
    let shownNumber = "";
    let red = false;

    dial.className = "myapp-dial";
    needle.className = "myapp-needle";
    number.className = "myapp-dial-number";
    dial.appendChild(needle);
    dial.appendChild(number);
    parent.appendChild(dial);

    return {
        update: function (value, elapsedMs) {
            const fraction = ACEUIAppLoader.clamp((value - options.min) / (options.max - options.min), 0, 1);
            const target = MIN_ANGLE + (MAX_ANGLE - MIN_ANGLE) * fraction;
            // ease towards the target by the time that passed, not by the frame
            const step = 1 - Math.exp(-elapsedMs / settleMs);
            const text = Math.round(value) + (options.unit || "");

            angle += (target - angle) * step;

            const transform = "rotate(" + angle.toFixed(1) + "deg)";

            if (transform !== shownAngle) {
                shownAngle = transform;
                needle.style.transform = transform;
            }

            if (text !== shownNumber) {
                shownNumber = text;
                number.textContent = text;
            }

            if ((value >= options.redline) !== red) {
                red = value >= options.redline;
                dial.classList.toggle("myapp-redline", red);
            }
        }
    };
};
```

```css
.myapp-dial-number { position: absolute; left: 0; right: 0; bottom: 18%; text-align: center; color: #ffffff; font-weight: 600; }
.myapp-dial.myapp-redline { background-color: rgba(189, 0, 0, 0.6); }
```

Use it: `const revs = makeGauge(root, { min: 0, max: 100, redline: 90, unit: "%" });` once, then `revs.update(car.rpm_percent * 100, now - last);` every frame. `rpm_percent` goes from 0 to 1.

## Why it is built this way

- **One element turns.** Nothing is drawn again: no SVG, no canvas.
- **`transform-origin` at the needle's foot** makes it turn about the dial's centre.
- **Easing by elapsed time** looks the same at 60 frames a second and at 144. Easing by a fixed share a frame does not.
- **The angle is compared as written,** to a tenth of a degree, so a needle that has settled costs nothing.

## See also

- [Building controls](building-controls.md)
- [A scrolling graph](a-scrolling-graph.md)
