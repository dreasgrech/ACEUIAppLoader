# How we write our code

The conventions of the loader and of every app in this project. You do not have to follow them. They are here because they are why the code reads the same everywhere, and because some of them prevent real bugs.

## The rules

- **One module a file,** made by a function that runs once and returns a plain object.
- **No classes and no `this`.**
- **No arrow functions and no function declarations.** Every function is an expression given a name with `const`.
- **`const` and `let` only,** never `var`.
- **Double quotes, four spaces, braces on every `if`.**

```js
const MyApp = (function () {

    const me = ACEUIAppLoader.app("myapp");
    const KEEP = 150;

    const create = function (root) {
        return { root: root, history: [], shown: "" };
    };

    const tick = function (state, now) {
        // ...
    };

    const attach = function (root) {
        const state = create(root);

        state.ui = me.panel(root, function (now) { tick(state, now); });

        return state;
    };

    const detach = function (state) {
        state.ui.stop();
    };

    return { attach: attach, detach: detach };
}());

ACEUIAppLoader.app("myapp").mount(MyApp.attach, MyApp.detach);
```

## Why

- **No `this`:** every module is one thing, with its state in a closure. `this` inside a callback is the bug this project would otherwise keep having.
- **One way to write a function:** it reads the same everywhere, and nothing is moved above where it is written.
- **Narrow on purpose:** the point is that moving between an app and the library costs nothing.

## State is an object you pass

`attach` makes a state object and returns it. Every function takes it as its first argument. `detach` gets the same one.

Nothing is kept in variables at the top of the file, so an app that is stopped and started again begins clean.

## Names, not numbers

A number in the code has a name and a reason:

```js
/** Longer than this without a sample is a pause: start afresh. */
const MAX_GAP_MS = 500;
```

## Comments say why

The code says what it does. A comment says why it does it this way, and what was measured: the date, and where.

```js
// the wheel's sign is the other way round from a browser (seen in the game, 2026-09-20)
```

## Styles in the stylesheet

An app's colours and sizes are in its `.css` file. The script changes classes and transforms. So the look can change without touching the logic, and the other way round.

## Tests beside the code

- **Every part has a test page** that runs in a headless browser, with stand-ins for the game.
- **A stand-in is written after the game's own code,** and says so.
- **A test is checked by breaking the code** and seeing the test fail.
- **What only the game can answer is asked in the game,** with the Capabilities Probe, and written down with its date.

## See also

- [Scope and names](scope-and-names.md): why the wrapper matters
- [Patterns we use](patterns-we-use.md)
- [Keeping an app fast](keeping-an-app-fast.md)
- [Being a good neighbour](being-a-good-neighbour.md)
- [Testing your mod](../existing-mods/testing-your-mod.md)
