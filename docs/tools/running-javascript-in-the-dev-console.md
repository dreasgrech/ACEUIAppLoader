# Running JavaScript in the Dev Console

The prompt of [the Dev Console](the-dev-console.md) runs what you type inside the game's HUD page. Everything the game's script and the loader put there is within reach: the game's live data, every app, every element on the screen.

It is the fastest way to answer "what does the game give me?" without writing, installing and reloading an app.

## How it works

- **An expression is printed:** type `1 + 1` and you get `2`.
- **Anything else runs as statements:** `window.x = 5`.
- **Tab completes names.** Type `ModelCurrentCar.` and press Tab to walk through its fields; Tab again for the next one.
- **Objects are printed in full,** a field a line, like a browser's tools.
- **Arrow up and down** walk through the last 50 things you typed.
- **An error is shown in red,** and breaks nothing.

## Read the game's live data

The game keeps what it knows in objects whose names begin with `Model`.

```js
ModelCurrentCar.gas_percent
ModelCurrentCar
Object.keys(window).filter(function (name) { return name.indexOf("Model") === 0; })
ModelUIState.game_version
```

The second line prints every field of the car, with its value right now. That is how to find the name of the field you need.

## Look at the page

```js
ACEUIAppLoader.page
document.body.className
document.querySelectorAll("*").length
document.activeElement.tagName
ACEUIAppLoader.toArray(document.querySelectorAll("[data-app]")).map(function (node) { return node.id; })
```

The last line lists the root element of every app on the page.

## Ask the loader

```js
ACEUIAppLoader.VERSION
ACEUIAppLoader.apps.map(function (entry) { return entry.name + " " + entry.status; })
ACEUIAppLoader.loader.ways()
ACEUIAppLoader.shared.names()
ACEUIAppLoader.window.ids()
```

## Change things while the game runs

```js
ACEUIAppLoader.drawer.setVisible("pedalgraph", false)
ACEUIAppLoader.drawer.placeOf("pedalgraph")
ACEUIAppLoader.settings.all("devconsole")
ACEUIAppLoader.settings.open("devconsole")
ACEUIAppLoader.drawer.resetSettings()
```

Use your own app's name. An option changed with `settings.set(app, key, value)` is stored and acted on, exactly as if the player had changed it.

## Try a part of the library before you build on it

```js
ACEUIAppLoader.notify.show("Hello from the console", { label: "Console" })
ACEUIAppLoader.dialog.open({ title: "CONSOLE", message: "It works.", confirm: "OK" }).then(console.log)
ACEUIAppLoader.window.open("try.me", { title: "A window" }).body.textContent = "Made from the console"
ACEUIAppLoader.game.request("SettingsRequestVideoPresetList").then(function (answer) { console.log(Object.keys(answer)); })
```

Each shows what the call really does in the game: the notification, the dialog and the answer it gives, a window you can drag.

## Watch a value change

```js
window.watching = setInterval(function () { console.log(ModelCurrentCar.gas_percent); }, 1000)
clearInterval(window.watching)
```

The first line logs the throttle once a second; the second stops it.

## What is kept, and where

```js
ACEUIAppLoader.persist.readStore("aceuiapploader.switches")
ACEUIAppLoader.persist.readLocal("acedrawer.apps")
```

## Take care

- **A wrong command to the game can crash it.** Read [Asking the game](../guides/asking-the-game.md) before you send one you have not seen work.
- **Never ask for a folder,** such as `fetch("ACEUIAppLoader/")`. That crashes the game too.
- **What you change is real.** A switch flipped here is stored, like one flipped in the drawer.
- **The page is reloaded on Escape and resume.** Anything you put on `window` is gone after it.

For anything longer than a line, write a file and run it with [`.run`](dev-console-commands.md).

## See also

- [Dev Console commands](dev-console-commands.md)
- [The library at a glance](../reference/the-library-at-a-glance.md)
