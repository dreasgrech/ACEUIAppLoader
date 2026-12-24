# A scrolling graph

A graph of a value over the last few seconds, like Pedal Graph's. This is the control that is easiest to get wrong: a graph redrawn every frame as SVG has crashed the game.

The way that works is plain elements, built once, and moved with `transform`.

![The advanced example of this page in the car: a green graph of the throttle over the last four seconds](../images/control-graph.jpg)

## A simple example

A sweep graph: a row of bars, and a cursor that writes one bar a frame and wraps round, like a heart monitor.

```js
const makeSweepGraph = function (parent, count) {
    const box = document.createElement("div");
    const bars = [];
    let at = 0;
    let i;

    box.className = "myapp-graph";

    for (i = 0; i < count; i += 1) {
        const bar = document.createElement("div");

        bar.className = "myapp-graph-bar";
        bar.style.left = (i * 100 / count) + "%";           // placed once, never again
        bar.style.width = (100 / count) + "%";
        box.appendChild(bar);
        bars.push(bar);
    }

    parent.appendChild(box);

    return {
        add: function (value) {
            bars[at].style.transform = "scaleY(" + ACEUIAppLoader.clamp(value, 0, 1).toFixed(3) + ")";
            at = (at + 1) % count;
            bars[at].style.transform = "scaleY(0)";         // the gap ahead of the cursor
        }
    };
};
```

```css
.myapp-graph { position: relative; width: 100%; height: 4rem; overflow: hidden; background-color: rgba(0, 0, 0, 0.6); }
.myapp-graph-bar { position: absolute; bottom: 0; height: 100%; background-color: #44ea78; transform-origin: 50% 100%; transform: scaleY(0); }
```

Use it: `const graph = makeSweepGraph(root, 120);` once, then `graph.add(car.gas_percent);` every frame. One write a frame, whatever the size of the graph.

## An advanced example

A graph that scrolls smoothly, newest value at the right, at a fixed rate whatever the frame rate.

```js
const makeScrollingGraph = function (parent, options) {
    const loop = ACEUIAppLoader.loop;
    const count = options.samples || 120;
    const clock = loop.sampler(options.hz || 30, 500);
    const box = document.createElement("div");
    const strip = document.createElement("div");
    const bars = [];
    let slot = 0;
    let shownShift = "";
    let i;

    box.className = "myapp-graph";
    strip.className = "myapp-graph-strip";

    // two identical halves, side by side: the window always shows one whole history across the join
    for (i = 0; i < count * 2; i += 1) {
        const bar = document.createElement("div");

        bar.className = "myapp-graph-bar";
        bar.style.left = (i * 100 / (count * 2)) + "%";
        bar.style.width = (100 / (count * 2)) + "%";
        strip.appendChild(bar);
        bars.push(bar);
    }

    box.appendChild(strip);
    parent.appendChild(box);

    const write = function (index, value) {
        const transform = "scaleY(" + ACEUIAppLoader.clamp(value, 0, 1).toFixed(3) + ")";

        bars[index].style.transform = transform;
        bars[index + count].style.transform = transform;        // and its twin in the other half
    };

    return {
        frame: function (value, now) {
            // a reading for each tick that is due: thirty a second at any frame rate
            const between = loop.advance(clock, now, function () {
                write(slot, value);
                slot = (slot + 1) % count;
            });
            // slide by the readings taken, and by how far it is to the next: no steps
            const shift = "translateX(" + (-(slot + between) * 100 / (count * 2)).toFixed(3) + "%)";

            if (shift !== shownShift) {
                shownShift = shift;
                strip.style.transform = shift;
            }
        }
    };
};
```

```css
.myapp-graph-strip { position: absolute; left: 0; top: 0; width: 200%; height: 100%; }
```

Use it: `const graph = makeScrollingGraph(root, { samples: 120, hz: 30 });` once, then `graph.frame(car.gas_percent, now);` every frame.

## How the scrolling works

- **The strip is twice as wide as the window** and holds every reading twice.
- **Each reading is written to one bar and its twin.** That is two writes a reading, thirty times a second.
- **The whole strip slides left,** one bar a reading, and wraps back unseen, because both halves are the same.
- **Between readings it slides by the part of a bar that has passed,** which is what makes it smooth.

## What not to do

- **No SVG or canvas redrawn every frame.**
- **No `left` or `width` changed every frame.** They are set once, when the bars are built.
- **No bars added or removed while it runs.** The count is fixed at the start.
- **No fixed width that repeats its container's.** In the game a box's width includes its padding, so a graph as wide as a padded panel sticks out of it. `width: 100%` fits.

Pedal Graph is this, with four traces, sloped bar tops and options. Its source is the full version.

## See also

- [Building controls](building-controls.md)
- [loop reference](../reference/loop-reference.md)
- [Keeping an app fast](../practice/keeping-an-app-fast.md)
