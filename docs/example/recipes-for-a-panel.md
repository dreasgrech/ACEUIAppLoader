# Recipes for a panel

Short answers to "how do I...", each a few lines. `me` is the [app handle](../getting-started/the-app-handle.md), `root` the app's element, and `state` whatever your `attach` returned.

Every block on this page is run by the loader's tests as it stands.

## Do nothing unless the player is in a car

```js
const inCar = function () {
    const car = window.ModelCurrentCar;

    return Boolean(car && car.has_focused_car);
};
```

## Write to the page only on a change

```js
const writer = function (node) {
    let shown = null;

    return function (text) {
        if (text === shown) { return; }

        shown = text;
        node.textContent = text;
    };
};
```

Make one for each element in `attach`, and call it every frame.

## Show or hide a part

```js
const showPart = function (part, on) {
    ACEUIAppLoader.dom.setClass(part, "my-hidden", !on);
};
```

With `.my-hidden { display: none; }` in your stylesheet. A hidden element costs the engine nothing.

## Work a few times a second, not every frame

```js
const clock = ACEUIAppLoader.loop.sampler(4, 500);

const onFrame = function (now) {
    ACEUIAppLoader.loop.advance(clock, now, function () {
        state.readings = (state.readings || 0) + 1;
    });
};
```

Four times a second, whatever the frame rate. The slow work goes where the count is.

## A show/hide key the player can change

```js
ACEUIAppLoader.settings.define(me.name, [
    { key: "toggleKey", type: "key", label: "Show or hide", value: "Insert" }
]);

me.toggle(function () { return ACEUIAppLoader.settings.get(me.name, "toggleKey"); });
```

Beside `me.mount`, not in `attach`: the loader holds the key, so it still works while the app is switched off.

## A key that does something else

```js
const unbind = ACEUIAppLoader.keys.bind("F7", function (e) {
    state.marked = true;
    e.preventDefault();
});
```

Call `unbind()` in `detach`. It never fires while the player types in a text box.

## Remember a small value

```js
me.remember("laps", 12);

const laps = me.recall("laps", 0);
```

`laps` is 12, and still is after a pause. For a value that must survive a restart of the game, see [Keeping state](../guides/keeping-state.md).

## Open your options from your own button

```js
const openOptions = function () {
    ACEUIAppLoader.settings.open(me.name, root);
};
```

The window opens beside `root`, unless the player has dragged it somewhere else before.

## Let the player type without driving the car

```js
const box = document.createElement("input");

root.appendChild(box);

const release = ACEUIAppLoader.input.bindFocus(box, me.name);
```

Call `release()` in `detach`.

## Tell the racing HUD from the free roam HUD

```js
const hudKind = function () {
    const ui = window.ModelUIState;

    return ui && ui.gamemode === "freeroam" ? "freeroam" : "racing";
};
```

## See also

- [Recipes for the game and the player](recipes-for-the-game-and-the-player.md)
- [A complete app](a-complete-app.md)
- [What the library already does](../getting-started/what-the-library-already-does.md)
