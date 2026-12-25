# Scope and names

Every app's script is added to the same page as an ordinary script. There are no modules and no walls between apps: what one script writes at the top of its file, every other script sees.

So yes, apps can get in each other's way over a name, and yes, an app's script should be wrapped in a function of its own.

## What a name at the top of a file does

| Written at the top of a file | Where it lives | A second app using the same name |
| --- | --- | --- |
| `const`, `let`, `class` | the page, for every script on it | its whole script is refused: the app never starts |
| `var`, `function name() {}` | on `window` | quietly replaces the first app's |
| `window.name = ...` | on `window` | quietly replaces the first app's |
| anything inside a function | that function only | nothing: the two never meet |

The first row was seen in the game (2026-12-25): the engine refuses the second script before running a line of it, and reports `Identifier 'me' has already been declared`. The second and third rows are how JavaScript works everywhere.

## Two apps that meet

The first app's script, written at the top of its file:

```js
const me = ACEUIAppLoader.app("first-app");
var shared = "first";
function start() { return "first"; }
```

A second app's script. It is refused whole, because the page already has a `me`:

```js
const me = ACEUIAppLoader.app("second-app");
```

A third app's script. It runs, and the first app's `shared` and `start` are now the third's:

```js
var shared = "third";
function start() { return "third"; }
```

The quiet kind is the worse one: nothing fails, and the first app starts behaving like another.

## Wrap your script

```js
(function () {
    const me = ACEUIAppLoader.app("fourth-app");
    const shared = "fourth";
    const start = function () { return "fourth"; };

    me.log(start() + " with " + shared);
}());
```

Everything inside belongs to this app. The same three names are used, and nothing on the page changed.

- **Open the function on the first line and close it on the last.** Nothing goes outside.
- **Every script file of the app is wrapped,** each in its own.
- **Use `const` and `let` inside.** A `var` or a function declaration inside the wrapper is safe too; we use neither, so that a line moved outside by mistake fails loudly, not quietly.

## When you need one name outside

Some apps want to be reachable: by their own tests, or by another app.

```js
const MyPrefixApp = (function () {
    const me = ACEUIAppLoader.app("myprefix-app");
    const attach = function (root) { return { root: root }; };
    const detach = function (state) { state.root = null; };

    me.mount(attach, detach);

    return { attach: attach, detach: detach };
}());
```

- **One name, and make it yours:** your prefix and your app's name, never `App`, `Main` or `me`.
- **To share with other apps, prefer `ACEUIAppLoader.shared`.** It needs no name on the page at all. See the [shared reference](../reference/shared-reference.md).
- **Never lean on another app's name.** It may not be installed, and it may not have loaded yet.

## What else is shared

Names in code are one of several things every app has in common. Element ids, CSS classes and storage keys are shared the same way: see [Being a good neighbour](being-a-good-neighbour.md).

## What the loader does about it

From loader 0.31.0 (not released yet), an app whose script the game refused says so on its row, "did not start", with the name. The log has the file and the line. See [Reading the log](../existing-mods/reading-the-log.md).

Before that, such an app counted as loaded and showed nothing.

## See also

- [Patterns we use](patterns-we-use.md)
- [How we write our code](how-we-write-our-code.md)
- [Your first app](../getting-started/your-first-app.md)
