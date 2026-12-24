# input reference

`ACEUIAppLoader.input` stops the game reading typed keys as car controls. Source: `src/ACEUIAppLoader.input.js`.

Without it, typing in an app's text box toggles headlights and wipers, and the arrow keys move the seat. Start with [Taking the keyboard](../guides/taking-the-keyboard.md).

## Calls

| Call | What it does |
| --- | --- |
| `bindFocus(element, owner)` | takes the keyboard while a text box has the focus; returns a function that undoes it and lets go |
| `bindClickFocus(element, owner)` | takes it on a click inside an element and gives it back on a click elsewhere; returns the same kind of function |
| `capture(owner)` | takes the keyboard for `owner`; returns whether anybody holds it now |
| `release(owner)` | lets go for `owner`; returns whether anybody still holds it |
| `isCaptured()` | whether anybody holds the keyboard |
| `holders()` | the names of the apps that hold it |
| `available()` | whether this page has the game's switches for it |
| `releaseEverything(reason)` | lets go for everybody, whatever they wanted; the reason goes to the log |
| `within(element, node)` | whether `node` is `element` or inside it |

`owner` is your app's name, `me.name`.

## Rules

- **Holders are counted.** The game gets the keyboard back when the last holder lets go, so two apps do not take it from each other.
- **The same owner counts once**, however often it captures.
- **Always let go in `detach`.** A capture outlives the HUD page: an app that keeps it leaves the car unable to read its own controls.
- **The player can always get out.** Their Menu or Back control, the Escape key, and the game window losing focus each let go for everybody.

## For the loader itself

| Name | What it is |
| --- | --- |
| `RELEASE_ACTIONS` | the two game actions that let go for everybody: Menu and Back |
| `onAction(e)` | the loader's own listener for those |
| `clearOnLoad()` | on a fresh page, undoes a capture a page of the loader's left behind |
| `heldAcrossPages()` | whether such a capture was left |
| `LEVERS`, `HELD_KEY`, `state` | the game's two switches, the key the note is kept under, and the counts |

An app has no need of these.

## A simple example

A text box that takes the keyboard while the player types in it.

```js
const attach = function (root) {
    const state = { box: document.createElement("input"), release: null };

    root.appendChild(state.box);
    state.release = ACEUIAppLoader.input.bindFocus(state.box, me.name);

    return state;
};

const detach = function (state) {
    state.release();            // unbinds, and lets go if it was holding
    state.box.remove();
};
```

## An advanced example

A panel that takes the keyboard when clicked, shows whether it has it, and can take it by a rule of its own.

```js
const input = ACEUIAppLoader.input;

if (!input.available()) { me.log("this page cannot keep keys from the game"); }

// click the panel to give it the keyboard; click anywhere else to give it back
const releasePanel = input.bindClickFocus(panel, me.name);

// show the player who has the keyboard
const tick = function () {
    const mine = input.holders().indexOf(me.name) >= 0;

    panel.classList.toggle("has-keyboard", mine);
    hint.textContent = mine ? "typing here" : (input.isCaptured() ? "another app is typing" : "click to type");
};

// a rule of your own: hold the keyboard while a menu of yours is open
const openMenu = function () { input.capture(me.name); };
const closeMenu = function () { input.release(me.name); };

// a click inside the panel is not a click on the game
const onDown = function (e) {
    if (input.within(panel, e.target)) { e.stopPropagation(); }
};

// in detach
const cleanUp = function () {
    releasePanel();             // unbinds, and lets go
    input.release(me.name);     // and whatever openMenu took
};
```

## See also

- [Taking the keyboard](../guides/taking-the-keyboard.md)
- [How keyboard capture works](../guides/how-keyboard-capture-works.md)
- [keys reference](keys-reference.md)
