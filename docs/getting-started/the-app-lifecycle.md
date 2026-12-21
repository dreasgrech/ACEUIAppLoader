# The app lifecycle

When the loader starts and stops your app, and the two rules that fail quietly if you ignore them.

```mermaid
flowchart TD
    A[Page loads] --> B[Loader creates the app's root element]
    B --> C[Your scripts run]
    C --> D["me.mount(attach, detach)"]
    D --> E["attach(root) runs"]
    E --> F{Switched off in the drawer, or closed?}
    F -- yes --> G["detach(state) runs, root hidden"]
    G -- switched on again --> E
```

## Start and stop

```js
const me = ACEUIAppLoader.app("myapp");

const attach = function (root) {
    const state = create(root);
    state.ui = me.panel(root, function (now) { tick(state, now); });
    return state;
};

const detach = function (state) {
    state.ui.stop();    // stops the frame loop and releases the panel's listeners
};

me.mount(attach, detach);
```

- **The root exists before your scripts run.** It is `<div id="<name>" data-app="<name>">`, inside the HUD's positioning container.
- **`attach` runs once the page has the root**, once per root.
- **Return your state from `attach`.** `detach` is handed exactly that, and nothing else.
- **Pass `detach`.** It is what lets the app drawer really stop the app.
- **Make `attach` all or nothing.** If it throws, release what it had set up before rethrowing: the loader treats the app as not started, and the drawer's switch can start it again.

## Rule 1: a close button is `me.show(false)`

Do not hide the app with a class on its root. "Closed" and "switched off in the drawer" are one state: closing an app stops it through `detach`, and the drawer shows it as off.

## Rule 2: the hotkey belongs to the loader

```js
me.toggle(function () { return options.toggleKey; });
```

An app that is switched off is not running, so it cannot hold its own show/hide key. `me.toggle` hands the key to the loader, which is there when it is needed.

## What `me.panel` takes care of

- **The stored position.** A panel must be ticked every frame until its stored position settles, or it never returns to where the player left it.
- **The frame loop.** It must be stopped in `detach`, or an app switched off in the drawer keeps running.

`state.ui.stop()` does both.

## See also

- [The app handle](the-app-handle.md)
- [The surfaces the loader draws](../ui.md) for the drawer that switches apps on and off
