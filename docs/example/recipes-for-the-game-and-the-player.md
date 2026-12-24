# Recipes for the game and the player

Short answers to "how do I...", each a few lines. `me` is the [app handle](../getting-started/the-app-handle.md) and `state` whatever your `attach` returned.

Every block on this page is run by the loader's tests as it stands, with the game's answers stood in for.

## Tell the player something

```js
me.notify("Lap saved");
```

A line in the game's own notifications, under your app's title. See [Kinds of notification](../guides/kinds-of-notification.md).

## Ask before doing something

```js
me.dialog({ message: "Delete this lap?", confirm: "DELETE", cancel: "KEEP" }).then(function (answer) {
    if (answer === "confirm") { state.laps = []; }
});
```

Act only on `"confirm"`. Anything else means no. See [Kinds of dialog](../guides/kinds-of-dialog.md).

## Read data the game does not always fill in

```js
const wantModel = function (name) {
    const models = window.ksUI && window.ksUI.Models;

    if (!models || typeof models.enable !== "function" || !Array.isArray(models.Disabled)) { return; }

    if (models.Disabled.indexOf(name) >= 0) { models.enable(name); }
};

wantModel("ModelCarsOnTrack");
```

Ask again now and then: a page of the game may switch it off. See [Reading the game's data](../guides/reading-the-games-data.md).

## Ask the game a question

```js
ACEUIAppLoader.game.request("SettingsRequestVideoPresetList", { version: 0 }).then(function (answer) {
    state.presets = answer.filenames || [];
}, function (error) {
    me.log("no answer (" + error.code + ")");
});
```

Always give the second function: the game may not answer. Send only fields you know: a wrong one can crash the game. See [Asking the game](../guides/asking-the-game.md).

## Save something that survives a restart

```js
ACEUIAppLoader.persist.updateStore("myapp.save", function (save) {
    save = save || { v: 1, laps: 0 };
    save.laps += 1;

    return save;
}).then(function () {
    state.saved = true;
}, function (error) {
    me.log("not saved (" + error.code + ")");
});
```

Name the key after your app, and save when something happened, never every frame. See [Keeping state](../guides/keeping-state.md).

## Ask whether another app is running

```js
ACEUIAppLoader.ready(function () {
    state.pedals = ACEUIAppLoader.loader.running("pedalgraph");
});
```

Inside `ready`, because before it not every app has loaded.

## Use something only a newer loader has

```js
if (ACEUIAppLoader.nav && typeof ACEUIAppLoader.nav.section === "function") {
    state.pad = true;
}
```

Test for the part you need, not for a version number. Your app then also works on a loader that has it under a later version than you expected.

## Write a line to the log

```js
me.log("ready, " + state.laps.length + " lap(s)");
```

It appears under your app's title in the game's log file. See [Trying your app](../getting-started/trying-your-app.md).

## See also

- [Recipes for a panel](recipes-for-a-panel.md)
- [A complete app](a-complete-app.md)
- [The library at a glance](../reference/the-library-at-a-glance.md)
