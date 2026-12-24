# loop reference

`ACEUIAppLoader.loop` is the frame loop, and fixed-rate sampling on top of it. Source: `src/ACEUIAppLoader.loop.js`.

Most apps do not call it directly: `me.panel(root, onFrame)` starts and stops a loop for you. Use it for an app with no panel, or for a second loop.

## Calls

| Call | What it does |
| --- | --- |
| `start(onFrame, owner)` | calls `onFrame(now)` on every frame; returns a handle |
| `stop(handle)` | stops that loop |
| `sampler(hz, maxGapMs)` | a clock that ticks `hz` times a second, whatever the frame rate |
| `advance(sampler, now, onSample)` | calls `onSample()` once for each tick that is due; returns how far it is to the next |
| `reset(sampler)` | forgets the clock, so the next `advance` starts afresh |

## The frame loop

- **`now`** is the frame's time in milliseconds, as the browser gives it to an animation frame.
- **`owner`** is your app's name. The Profiler uses it to say whose frames cost what.
- **A frame that throws does not stop the loop.** The next frame is asked for before yours runs.
- **Always stop the loop in `detach`.** An app switched off in the drawer otherwise keeps running.
- **The handle** has `running`, which says whether the loop is still going.

## Sampling at a fixed rate

A graph that takes one reading a frame runs faster on a faster machine. A sampler takes readings at a rate you choose.

- **`advance` catches up** after a short hitch: two ticks due means two calls.
- **A gap longer than `maxGapMs`** (a pause, a stall) restarts the clock, so the same reading is not replayed hundreds of times.
- **What `advance` returns** goes from 0 to 1: how far this frame is towards the next tick. Use it to move a drawing smoothly between readings.

## A simple example

An app with no panel that counts frames.

```js
const attach = function (root) {
    const state = { frames: 0, loop: null };

    state.loop = ACEUIAppLoader.loop.start(function () {
        state.frames += 1;
        root.textContent = state.frames + " frames";
    }, me.name);

    return state;
};

const detach = function (state) {
    ACEUIAppLoader.loop.stop(state.loop);
};
```

## An advanced example

The throttle, read thirty times a second into five seconds of history, and drawn every frame.

```js
const loop = ACEUIAppLoader.loop;
const HZ = 30;
const KEEP = 150;               // five seconds of readings
const MAX_GAP_MS = 500;         // longer than this is a pause: start afresh

const state = { history: [], clock: loop.sampler(HZ, MAX_GAP_MS), between: 0, loop: null };

state.loop = loop.start(function (now) {
    const car = window.ModelCurrentCar;

    if (!car || !car.has_focused_car) {
        loop.reset(state.clock);            // no car: nothing to replay when it comes back
        return;
    }

    // once every 1/30 s whatever the frame rate, catching up after a short hitch
    state.between = loop.advance(state.clock, now, function () {
        state.history.push(car.gas_percent || 0);

        if (state.history.length > KEEP) { state.history.shift(); }
    });

    draw(state.history, state.between);     // `between` scrolls the drawing smoothly between readings
}, me.name);
```

Stop it in `detach` with `loop.stop(state.loop)`.

## See also

- [The app lifecycle](../getting-started/the-app-lifecycle.md)
- [The library at a glance](the-library-at-a-glance.md)
