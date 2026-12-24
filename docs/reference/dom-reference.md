# dom reference

`ACEUIAppLoader.dom` makes elements, keeps track of listeners and presses controls. Source: `src/ACEUIAppLoader.dom.js`.

Nothing here is required. An app with its own stylesheet should keep using classes; these calls are for the small things a stylesheet cannot do, and for a `detach` that must leave no listener behind.

## Making and changing elements

| Call | What it does |
| --- | --- |
| `make(tag, props, text)` | makes an element; `props` are style properties, `text` its text. Both are optional |
| `div(props, text)` | the same, for a `div` |
| `css(node, props)` | sets style properties on an element; returns the element |
| `setClass(node, className, on)` | puts a class on when `on` is true, takes it off otherwise |
| `clear(node)` | removes every child of an element |
| `snapToPixels(node)` | nudges a box so its edges fall on whole pixels; returns the corrections, or `null` before it has a size |

`snapToPixels` is for a box that clips moving content, such as a graph. At a fractional position its edge shows as a hairline. Call it once the box is laid out, and again after it moves or changes size.

## Listeners

| Call | What it does |
| --- | --- |
| `on(target, type, handler, capture)` | adds a listener; returns the function that removes it |
| `listeners()` | a bag of listeners that are all removed in one call |

A bag has three calls:

| Call | What it does |
| --- | --- |
| `bag.on(target, type, handler, capture)` | adds a listener, as `on` does |
| `bag.off()` | removes every listener the bag added; returns how many |
| `bag.count()` | how many it holds |

Make a bag in `attach` and call its `off()` in `detach`. The HUD reloads on every Escape, so a listener left behind is a real leak.

## Pressing a control from code

`press(element)` presses one of the game's controls from code. Needs loader 0.30.0 or newer.

- **It sends the `click` event the game's controls listen for.** Elements in this engine have no `click()`.
- **It returns false, and presses nothing, for a disabled control**: disabled by attribute, property or class. Also for nothing at all, so `press(document.querySelector(...))` is safe.
- **True means the event was sent**, not that the control did anything.

## The palette

`THEME` is the palette of everything the loader draws: `ink`, `inkDim`, `inkOff`, `white`, `accent`, `on`, `panelBg`, `headerBg`, `controlBg`, `hoverBg`, `border`, `controlBorder`, `font`. Use it to match the drawer and the options window.

## A simple example

A click counter that takes its listener off again.

```js
const dom = ACEUIAppLoader.dom;

const attach = function (root) {
    const state = { bag: dom.listeners(), label: dom.make("span", null, "Clicks: 0"), clicks: 0 };

    root.appendChild(state.label);
    state.bag.on(root, "click", function () {
        state.clicks += 1;
        state.label.textContent = "Clicks: " + state.clicks;
    });

    return state;
};

const detach = function (state) {
    state.bag.off();
    state.label.remove();
};
```

## An advanced example

A list that is rebuilt, one listener for all its rows, a box kept on whole pixels, and one of the game's buttons pressed.

```js
const dom = ACEUIAppLoader.dom;
const bag = dom.listeners();

// rebuild the list: empty it, then a row and a fuel bar for each car
const render = function (cars) {
    dom.clear(list);
    cars.forEach(function (car) {
        const row = dom.div(null, car.name);
        const bar = dom.div({ width: Math.round(car.fuel * 100) + "%", height: "0.25rem", backgroundColor: dom.THEME.accent });

        row.setAttribute("data-car", car.id);
        dom.setClass(row, "low", car.fuel < 0.1);       // the stylesheet says what "low" looks like
        row.appendChild(bar);
        list.appendChild(row);
    });
};

// one listener for every row, however often the list is rebuilt
bag.on(list, "click", function (e) {
    const row = e.target.closest("[data-car]");

    if (row) { select(row.getAttribute("data-car")); }
});

// a single listener that carries its own undo
const stopWatching = dom.on(window, "resize", function () { dom.snapToPixels(graph); });

// press the game's own button; false when it is disabled, or not on this page
const resumed = dom.press(document.querySelector("#btnResume"));

// in detach
const cleanUp = function () {
    stopWatching();

    return bag.off();           // how many listeners it took off
};
```

## See also

- [The library at a glance](the-library-at-a-glance.md)
