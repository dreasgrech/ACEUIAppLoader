# Making an existing mod work with the loader

For authors of a UI mod that already works on its own, by replacing the game's HUD page or `cohtml.js`, and who want it to run beside ACE UI App Loader.

Starting a new app? Read [Your first app](../getting-started/your-first-app.md) instead. It is shorter.

These pages say "mod" for what you have today and "app" for what it becomes: a folder the loader loads.

## Why the two clash

The loader gets into the game by shipping its own copy of two of the game's files: `uiresources\js\cohtml.js` and `uiresources\hud.html`. A mod that ships its own copy of either is competing for the same file.

The game keeps one copy of each, picked by a sort over every package in the `mods` folder. With both installed, one of you loses that file. Which one can change when the player adds an unrelated car mod.

No setting makes two copies of the same file coexist. The way out is for your mod to stop shipping those two files when the loader is there, and to let the loader load your script.

## What to change

### 1. Ship your script as a loader app

A folder named after your app, holding `app.json` and your files:

```
Saved Games\ACE\mods\uiresources\ACEUIAppLoader\<name>\app.json
Saved Games\ACE\mods\uiresources\ACEUIAppLoader\<name>\<name>.js
Saved Games\ACE\Video\ACEUIAppLoader-<name>.settingspreset      (the marker: an empty file)
```

```json
{ "version": "1.0.0", "title": "My Mod", "scripts": ["mymod.js"] }
```

The marker, the empty file in `Video`, is how the loader finds the app. Without it the folder is never looked at. See [The app.json file](../getting-started/app-json.md) for `pages` and the other keys.

### 2. Leave the two game files out when the loader is installed

Either of these works. There is no third way.

- **An installer** that looks for `Saved Games\ACE\mods\ACEUIAppLoader.kspkg`, and installs the variant of your package without `hud.html` and `cohtml.js`.
- **Two downloads**, "standalone" and "for ACE UI App Loader", and one sentence saying which to take.

With an installer, tell players to run it again if they install the loader later. Your standalone package and the loader otherwise fight over the same two files.

### 3. Start from `mount`

Wherever your script started itself from your own copy of the HUD page, start from the loader:

```js
(function () {
    const me = ACEUIAppLoader.app("mymod");

    const start = function (root) { /* build your UI */ return state; };
    const stop = function (state) { /* remove listeners, timers, elements */ };

    me.mount(start, stop);
}());
```

Keep the wrapper. Every app's script runs in the same page, and a name declared at the top of two of them stops the second from starting.

- `start` is called with the element the loader made for your app, `<div id="mymod">`. You are free not to use it.
- Return your state from `start`. `stop` is handed exactly that.
- With a `stop`, the app drawer and the UI APPS tab can really switch your mod off and on.

### 4. Check it

Run the test kit over your app folder, then look at the game's log in `Saved Games\ACE\Logs` for your app's `loading` and `loaded` lines. See [Testing your mod](testing-your-mod.md).

## See also

- [Keeping your files in your own package](keeping-your-files-in-your-own-package.md)
- [If your mod installs or carries the loader](if-your-mod-installs-or-carries-the-loader.md)
- [Useful things for an existing mod](useful-things-for-an-existing-mod.md)
- [What we promise](what-we-promise.md)
