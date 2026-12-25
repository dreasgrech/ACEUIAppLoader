# Patterns we use

Six shapes that come back all through the loader and our apps. Each is here with the reason it exists. `me` is the [app handle](../getting-started/the-app-handle.md).

Every block on this page is run by the loader's tests as it stands.

## A module that returns what it offers, and state that is passed

```js
const MyTimer = (function () {
    const me = ACEUIAppLoader.app("my-timer");

    const create = function (root) {
        return { root: root, ticks: 0, ui: null };
    };

    const tick = function (state) {
        state.ticks += 1;
    };

    const attach = function (root) {
        const state = create(root);

        state.ui = me.panel(root, function () { tick(state); });

        return state;
    };

    const detach = function (state) {
        state.ui.stop();
    };

    me.mount(attach, detach);

    return { attach: attach, detach: detach, tick: tick };
}());
```

- **Nothing is remembered at the top of the module.** `attach` makes a state and every function is handed it. Stopped and started again, the app begins clean.
- **A test can make a state of its own** and call `tick` on it, with no game.

## Leave early when the game is not ready

```js
const speedOf = function () {
    const car = window.ModelCurrentCar;

    if (!car || !car.has_focused_car) { return null; }

    return typeof car.display_speed_kmh === "number" ? car.display_speed_kmh : null;
};
```

The game's objects are missing on a page that has just loaded, and a game update can rename a field. Each check comes first and returns; the real work is not nested inside them.

## One bag for every listener

```js
const watchPanel = function (state, root) {
    state.bag = ACEUIAppLoader.dom.listeners();
    state.bag.on(root, "click", function () { state.clicks += 1; });
    state.bag.on(window, "resize", function () { state.resized = true; });
};

const unwatchPanel = function (state) {
    state.bag.off();
};
```

A listener added in `attach` and not removed in `detach` is added again on every pause and resume. One call takes them all off, so none can be forgotten.

## Other people's code runs inside `safely`

```js
const tellAll = function (listeners, value) {
    listeners.forEach(function (listener) {
        ACEUIAppLoader.safely("my-app: a listener", function () { listener(value); });
    });
};
```

A callback you were given can throw. Without this, the first one that does stops the ones after it. `safely` writes the error to the log with your label and carries on.

## A function that returns its own undo

```js
const follow = function (state, onChange) {
    state.followers.push(onChange);

    return function () {
        const at = state.followers.indexOf(onChange);

        if (at >= 0) { state.followers.splice(at, 1); }
    };
};
```

The caller keeps what it was handed and calls it to stop. There is no second function to find, and nothing to pass back. `keys.bind`, `settings.onChange` and `dom.on` all work this way.

## Never trust what was stored

```js
const MAX_LAPS = 999;

const storedLaps = function (me) {
    const was = Number(me.recall("laps", 0));

    return was >= 0 && was <= MAX_LAPS ? Math.round(was) : 0;
};
```

A stored value may be from an older version of your app, from another app under your name, or edited by hand. Read it as if a stranger wrote it. The limit has a name, so the next reader knows it is a decision.

## See also

- [Scope and names](scope-and-names.md)
- [How we write our code](how-we-write-our-code.md)
- [Recipes for a panel](../example/recipes-for-a-panel.md)
