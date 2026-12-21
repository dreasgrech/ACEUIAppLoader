# The library

One global, `ACEUIAppLoader` (also `window.ACEUIAppLoader`), one namespace per file, loaded
in the order below because each builds on the previous. Apps only ever talk to
`ACEUIAppLoader.*`.

The surfaces the loader draws for you -- the app drawer, windows and a settings page per
app -- are in [`ui.md`](ui.md); the app lifecycle is in [`writing-an-app.md`](writing-an-app.md).

## The namespaces

| File | Namespace | What it gives apps |
|---|---|---|
| `src/ACEUIAppLoader.core.js` | `ACEUIAppLoader` | `VERSION`, `page`, `log`, `logger(prefix)`, `clamp`, `el`/`close` (markup strings), `toArray`, `percentText`, `errorText(e)`, `safely(what, fn)`, `otherButton(e)` (a middle or right press or release; anything else counts as the left), `RIGHT_BUTTON`, `HUD_PAGE`, `section(name, fn)` (names a piece of work for a profiler; a call through when none is attached), `hudHidden()`, `closestWithAttribute`, `HUD_HIDDEN_CLASS` |
| `src/ACEUIAppLoader.console.js` | `ACEUIAppLoader.console` | hooks `console.log/info/debug/warn/error` before the stock bundle runs (originals still called, nothing echoed), ring buffer of the last 500 `{seq, t, level, text}` entries, uncaught errors and unhandled rejections captured, `entries()`, `subscribe(fn)`, `capture(level, text)`, `clear()`, `format(value)`. The tail is mirrored to `localStorage` and restored on load, so the buffer survives the HUD page reload that Escape and resume cause -- the lines you reloaded to go and read. Restored entries are marked `carried`, and `carriedCount()` says how many; `save()` writes immediately, which ordinary logging does on a timer. It keeps its own `localStorage` calls rather than using `persist`, because it loads first, on purpose, so that it catches what every later module logs |
| `src/ACEUIAppLoader.dom.js` | `ACEUIAppLoader.dom` | `make(tag, props, text)` / `div`, `css`, `setClass`, `clear`, `on(target, type, fn)` returning its own undo, `press(element)` (presses a control from code by the `click` event the game's controls listen for: elements here have no `click()`; false, and no press, for a control disabled by attribute, property or class; true means the event was sent, not that the control did anything; releases after 0.29.1), `listeners()` -- a bag whose `off()` drops every listener it added -- and `THEME`, the one palette every loader-drawn surface uses |
| `src/ACEUIAppLoader.keys.js` | `ACEUIAppLoader.keys` | `is(e, name)` (matches `code`, the character `key` sends, and the legacy `keyCode` the stock bundle reads), `nameOf(e)`, `isTyping(e)`, `bind(keyOrGetter, handler)` -> unbind: a hotkey that follows a key kept in settings and never fires while the player is typing; `CODES`, `ALIASES` |
| `src/ACEUIAppLoader.scroll.js` | `ACEUIAppLoader.scroll` | `attach({body, track, thumb, follow, nofitClass, draggingClass, onFollow})`: the wheel (whose sign Cohtml inverts), a thumb written only when its geometry changes, click-to-jump on the track, drag on the window (both the left button only), and the follow-the-newest rule; `sync`, `scrollBy`, `toBottom`, `setFollow`, `invalidate`, `detach` |
| `src/ACEUIAppLoader.persist.js` | `ACEUIAppLoader.persist` | three stores: the stock HUD layout store (`HUD.elementModified` / `HUD.StoredData`, saved by the game on HUD close), `localStorage`, and the engine's own key/value container under a top-level key of the app's choosing: `readHud`, `readLayout(id)` (a HUD layout record read straight from the game's storage, racing layout first, then free roam's: reaches it from a menu page or the other HUD; read only), `writeHud` (false when the store is not there or throws, logged once per record when it throws; `save` and the loader's own writers also write localStorage, which keeps the change), `hudAvailable`, `readLocal`, `writeLocal`, `removeLocal`, `save(hudId, key, data)`, `whenHudReady(cb, {pollMs, waitMs, onTimeout})`, `whenTrue(ready, cb, {pollMs, waitMs, onTimeout})` (the same poll for any condition; returns a cancel), `storeLoaded` (true once the storage's contents are in, not merely once it has a key), `readStore`, `writeStore` (false, with nothing set, for a value the storage cannot keep), `updateStore(key, change, {timeoutMs})` -> a promise (waits for the contents, hands `change` a copy, refuses what cannot be kept, sends the save before it returns where the storage has loaded, and is done when the game has the save; releases after 0.29.1), `removeStore`, `whenStoreReady(cb, {pollMs, waitMs, onTimeout})`, `storePresent` |
| `src/ACEUIAppLoader.panel.js` | `ACEUIAppLoader.panel` | `attach(root, {hudId, storageKey, log, onSaved, onRightClick, settle, placed})`: drag inside the HUD container with the left button (a window moved within `DRAG_SLOP_PX` is a click and goes back), clamped; `settle` (windows) shows the root once laid out and keeps it on screen as it grows, and at its share of the screen when that is resized; `placed` (an owner-placed spot) restores only a position the player dragged to, which `savePosition(panel, dragged)` marks `dragged` (it stores nothing and returns null while the container has no size, the UI hidden), and places afresh otherwise; `moveTo` returns the `{ x, y }` it wrote; position persisted as screen fractions; hidden until the stored position is applied (immediate `localStorage`, then the HUD store has the last word in `update(panel, now)`; a window prefers a position the player dragged it to, from either store); `data-nodrag` on descendants that must not start a drag; a right-button press calls `onRightClick(e)` except inside `data-noright` (`NO_RIGHT_ATTR`, the root included), after a `preventDefault` inside the panel, or while the left button is held (`leftHeld()`), and keeps a browser's menu off only when `onRightClick` returned true or the left button is held; the click after the release of a middle or right press made on the panel presses nothing inside it (outside `data-noright`), and `guardClicks(root)` gives another element that rule (the app drawer), returning a release that works once; `detach` |
| `src/ACEUIAppLoader.loop.js` | `ACEUIAppLoader.loop` | `start(onFrame)` / `stop(handle)`; `sampler(hz, maxGapMs)` + `advance(sampler, now, onSample)` for fixed-rate sampling independent of frame rate, returning the 0..1 fraction towards the next sample |
| `src/ACEUIAppLoader.shared.js` | `ACEUIAppLoader.shared` | what one app offers another: `register(name, api)`, `unregister`, `get(name)` (null when that app is not there), `has`, `names()`. A table rather than a global each, because the names collide -- `ACEUIAppLoader.console` is this library's console hook, so the dev console could never have had it. An app is registered only while it is loaded and switched on, so `has` is the only honest way to ask |
| `src/ACEUIAppLoader.game.js` | `ACEUIAppLoader.game` | asking the game something: `request(name, payload, {timeoutMs, response, resend})` -> a promise of the game's answer (waits for the engine, fails with an Error carrying a `code` when its time limit, 4 s from the call unless told otherwise, runs out, takes its listener off on every path, and lets only one of its requests with a given answer name be out at a time, because an answer carries no mark of its question), `send(name, payload)` for a command with no answer, `ok(answer)` (the game has a spelling of OK for every family of commands), `responseName(name)`, `available()`, `pending()`, `DEFAULT_TIMEOUT_MS`, `MAX_TIMEOUT_MS`. It knows nothing of the game's protocol: see "Asking the game" below for what that costs. Releases after 0.29.1 |
| `src/ACEUIAppLoader.pages.js` | `ACEUIAppLoader.pages` | changing the game's own menus (pause menu, Settings, server list, any page): `after(tag, method, fn, {owner, existing})` -> unhook, which runs `fn(component)` after a stock component's method, at once for what is already drawn and on every later draw, switches a throwing hook off for the page, and undoes what `fn` returned on unhook; `button`, `slider`, `toggle` (stock controls, focusable by controller and keyboard), `tooltip(node, text)`, `setValue`/`setToggle` (a value put back without a change event), `note` beside a label, and `settingsSection({owner, title, build})` for the shared "UI APPS" tab in Settings > Gameplay. See [`pages.md`](pages.md) |
| `src/ACEUIAppLoader.loader.js` | `ACEUIAppLoader.loader` | app discovery through the game's video preset list plus the apps bundled in the package, the `engine.on` wrapper that hides markers from the stock presets menu, root creation, app injection, `app(name)`, `isDeveloper(name)`; aliases `ACEUIAppLoader.app`, `.ready(cb)`, `.apps`, `.addScript`, `.addStylesheet`, `.ROOT`; on a stock menu page an app switched off is not loaded (status `switched-off`, `skippedHere(name, page)`), after waiting up to `SWITCH_WAIT_MS` for the game's storage to fill |
| `src/ACEUIAppLoader.uiapps.js` | `ACEUIAppLoader.uiapps` | the loader's own section on the UI APPS tab (Settings > Gameplay, `settings.html` only): APPS, every app as a one-line row with its switch (its version and where it runs, `noteOf(entry)`, in the stock hint bar), a DEVELOPER APPS heading with the developer switch, the reason for an app that did not load, and the loader's version at the foot; Apply calls `drawer.setSwitches`, Cancel puts the sliders back. `fill(body, ctx, entries)`, `register()` |

## Asking the game

The game's own pages talk to the game over one channel: a command goes out with `engine.trigger("OnUICommand", name, payload)` and the answer comes back as an engine event, by convention under the command's name with `Request` turned into `Response`. `ACEUIAppLoader.game.request` is that, with what every app that did it by hand had to add:

```js
ACEUIAppLoader.game.request("GameModeSelectionClientRequestTrackList", { mode: "ClientCommandsMode_SINGLEPLAYER" }, { resend: true })
    .then(function (answer) {
        if (!ACEUIAppLoader.game.ok(answer)) { me.log("the game said " + answer.response); return; }
        // answer.tracks ...
    })
    .catch(function (error) { me.log("no track list: " + ACEUIAppLoader.errorText(error)); });
```

- **It waits for the engine** (`engine.whenReady`) before it sends.
- **It has a time limit, counted from the call:** 4 seconds unless `timeoutMs` says otherwise, a minute at most. The limit covers everything: waiting for the engine, waiting behind another request, and the answer itself. The promise is settled within that time and a tenth of a second more. The game answers in 3 to 4 ms when it answers.
- **It fails with an Error whose `code` says why.** Go by the code, not the message, whose wording may change:

  | `error.code` | what happened |
  | --- | --- |
  | `"timeout"` | the command was sent and no answer came in time |
  | `"not-sent"` | the command was not sent, because the time ran out first: the engine was not ready, or another request of the same answer name was still ahead |
  | `"no-engine"` | this page has no engine |
  | `"bad-name"` | no command name, or the answer's name cannot be told from it (see `response`) |
  | `"engine"` | the engine threw |

- **One request of an answer's name is out at a time.** An answer carries no mark of which question it belongs to: every listener for a name hears every answer of that name (measured in the game: asked twice, two listeners each heard both). A second request with the same answer name is sent only once the first has ended, so each gets its own. When the first ended with an answer still owed (it ran out of time, or it asked twice), the name is kept quiet for about a second first, so a late answer is not taken for the next one's. Requests with other names are not held up.
- **That holds among requests made with `game.request`, and no further.** The game's own page, an app with its own helper, or `game.send` can ask the same question at the same moment; that answer is heard here too, and nothing can tell the two apart. For a question that changes nothing, `resend` is the remedy when an answer is lost that way.
- **Its listener always comes off**, a turn after the answer. A listener left behind would hear the next answer of its name; one taken off while the engine is still handing the answer round makes the engine skip the listener next to it, which may be the game's own.
- **`resend: true`** asks a second time when half the time limit has gone by, if the question is out by then and unanswered. Only for a question that changes nothing (a list, the current parameters). A command that sets or starts something must never be sent twice.
- **The payload is copied when you call**, one level deep, with `__Type` set on the copy. Your object is not changed, and giving its fields other values afterwards changes nothing that is sent. What a field holds (a list, an object) is not copied: leave that alone until the answer is in.
- **`response`** names the answer when the game's own name for it breaks the rule (`CarCustomizationRequestGoToGarage` is answered by `CarCustomizationResponseToGarage`).
- **`game.send(name, payload)`** is for a command with no answer. It returns whether there was an engine to hand the command to, waits for the engine like `request`, and stands in no line.
- **`game.ok(answer)`** says whether the answer means it worked. It reads the answer's `response` field. The game has a spelling for every family of commands (`ClientCommandsResponse_OK`, `UIStorageCommandsResponse_OK`, `GameModePauseOK`, `RESPONSEOK`, plain `OK`): text that ends in `OK` counts, and so does the number `0`, which is what each of them is underneath. An answer with no `response` field has no verdict it can read and counts as one that worked, since it came. It knows nothing else: the few answers that keep a verdict under another name spell success another way too (`ConnectToServerResult_Success`), and those you compare yourself.

What the loader cannot do for you is know the game's commands. Three things other authors learned the hard way, and wrote into their code:

- **A field of the wrong type in a payload crashes the game.** Not an error: a crash. Send only fields whose type you know.
- **Enums go as their full name in text** (`"ClientCommandsMode_SINGLEPLAYER"`, not `0`), and a nested message carries its own `__Type`.
- **Give values back as the game gave them.** Its big numbers arrive as `BigInt`; a list the game handed you goes back unchanged, not rebuilt.

The stock managers (`GAMEMODESELECTION.save()`, `VEHICLES.setCurrent()`, `ksUI.request`) are still the right call where the game's own screen has to stay in step with what you changed: a raw command does not update them. They have no time limit of their own.

## Three places to keep state

| | survives Escape/resume | survives a game restart | good for |
|---|---|---|---|
| `localStorage` | yes | **no** | anything, read synchronously |
| HUD layout container (`readHud` / `writeHud`) | yes | yes | a position, a switch, a handful of values |
| engine key/value container (`readStore` / `updateStore`) | yes | yes | state too big for the HUD layout |

The first two are what most apps need. The third exists because the HUD layout is one key
*inside* the engine's own container (`window.STORAGE`), and that container also takes
top-level keys of our own:

```js
ACEUIAppLoader.persist.updateStore("myapp.save", function (save) {   // a copy of what is stored, or null
    save = save || { v: 1, laps: 0 };
    save.laps += 1;
    return save;
}).then(function (written) {
    // the game has it
}, function (error) {
    me.log("not saved (" + error.code + "): " + error.message);
});

if (ACEUIAppLoader.persist.storeLoaded()) {                 // it fills in asynchronously
    const mine = ACEUIAppLoader.persist.readStore("acedoom.saves");
}
ACEUIAppLoader.persist.writeStore("acedoom.saves", { v: 1, slots: {} });
ACEUIAppLoader.persist.removeStore("acedoom.saves");
```

`updateStore` is the one to use for a change (releases after 0.29.1). It exists because every app that kept something here met the same things:

- **A read before the contents are in finds nothing.** An app that takes that for "nothing stored" writes its defaults over what the player had. `updateStore` waits; `change` is handed what is really stored, or `null` when nothing is (or when what is there cannot be read as a value).
- **`storeLoaded()` used to mean "it has a key".** The game's script gives a page's components their own entries when their templates load, not when the storage does, so a key can be there while the contents are still on their way. `storeLoaded()` and `whenStoreReady` now go by the game's own count of the load that is out. Should the game never answer that load, they go by the keys again after a short wait.
- **What you read is the storage's own object.** Change it and you have changed what the next save, by anyone, writes. `change` gets a copy, and what it returns is stored as a copy. A `change` that was handed an object or a list may change it in place and return nothing. With anything else (`null`, text, a number) it must return the new value: nothing returned there is a forgotten `return`, and fails as `"change-failed"`.
- **One value that cannot be written out stops every save on the page**, the HUD layout's included: a save writes out every key, and an object that contains itself makes that throw. `updateStore` and `writeStore` refuse such a value before anything is set, and likewise one with nothing in it to write (`undefined`, a function), which would go to the game as an entry with no value.
- **A change made as the page is about to go must not be left waiting.** On a storage that has loaded, `change` runs and the save goes to the game before `updateStore` returns.
- **A save sends everything**, every key the game has, each time. Change the storage when something happened, not every frame.
- **`writeStore` says true when it has sent the save, not when the game has it.** `updateStore`'s promise is fulfilled, with a copy of what was written, when the game has answered OK.

It fails with an Error whose `code` says why. Go by the code, not the message:

| `error.code` | what happened | was anything changed |
| --- | --- | --- |
| `"bad-key"` | the key is not text | no |
| `"no-store"` | this page has no game storage | no |
| `"not-loaded"` | the storage's contents did not arrive within the time limit | no |
| `"change-failed"` | `change` threw, is not a function, or returned nothing with no object to change in place | no |
| `"unsaveable"` | the value cannot be kept | no |
| `"refused"` | the save was not taken: the game answered other than OK, or the storage's own save failed (another key in it that cannot be written out does that) | as a rule, in this page's copy only |
| `"timeout"` | the game did not answer the save within the time limit | in this page's copy only |

After `"refused"` and `"timeout"` the value goes out again with the next save of anything, and a second try is handed the changed value, not the old one: a change that adds one would add another.

The time limit is 4 seconds from the call unless `timeoutMs` says otherwise, a minute at most. Two more things to know about what comes back: text made of digits and an `n` (`"123n"`) is read back as a BigInt, because that is how the game's script writes a BigInt out; and keys are shared with the game and every other app, so name yours after your app.

Everything in it is written to `ui_storage.uistorage` in `Saved Games/ACE`, which is how a
DOOM saved game survives closing the game. Two things to know: it **fills in
asynchronously**, so a read before `storeLoaded()` sees nothing (poll it from a frame loop
rather than reading once), and `save` re-serialises and sends **every** key, not only
yours. Write rarely and keep values small - the whole file is around 17 kB before an app
adds anything to it.

## Keeping keystrokes out of the car

An app that takes typed input has to stop the game reading those keys as gameplay
bindings, or typing toggles headlights and wipers and the arrow keys shove the seat
about. `ACEUIAppLoader.input` does that:

```js
const release = ACEUIAppLoader.input.bindFocus(myTextBox, "myapp");     // a text box
const release = ACEUIAppLoader.input.bindClickFocus(myPanel, "myapp"); // click to focus
ACEUIAppLoader.input.capture("myapp");        // or by hand (DOOM does this while open)
ACEUIAppLoader.input.release("myapp");        // and in detach
```

`UIMenuState` carries **two** flags and both are needed:

| `ksUI.menuState` method | flag | covers |
|---|---|---|
| `toggleKeyboardInput` | `is_chat_active` (field 10) | the text path — letters |
| `ignoreInputActions` | `ignore_gameplay_input_actions` (field 7) | bound gameplay actions |

The stock chat box only flips the first, which is why letters stop toggling car functions
but the arrow keys still move the seat — a gap in the base game that anyone copying the
chat box inherits.

`bindClickFocus` is for a panel that is not a text box: it takes the keyboard when the
pointer goes down inside the element and gives it back on a click anywhere else. That is
what lets an app stay open without holding the keyboard hostage — DOOM can sit in a corner
while you drive, and take the keys back when you click it.

**Getting the keyboard back never depends on one key.** `ignore_gameplay_input_actions`
suppresses bound actions, and the pause action is one of them — so a capture that is never
released leaves the game with no way to open the pause menu, and because the flags live in
the game's menu state they survive the HUD reload. That happened once, from a `blur` that
never fired.

Crucially the escape hatch must respect **custom bindings**: a player who moved pause off
Escape would be stranded by a hardcoded Escape check. So the primary signal is the
player's own bound action, by name — the engine sends `UIExInputsAction` with
`e.action`, and `InputAction_UI_Menu` / `InputAction_UI_Cancel` arrive under those names
whatever key produced them. On top of that: the raw Escape key, losing window focus
(alt-tab), a fresh HUD page clearing the flags whether or not it thinks anything is held,
and `bindFocus` releasing on a click outside the element rather than trusting `blur`.

**Holders are counted, not a boolean.** The console wants the keyboard while its prompt
has focus and DOOM wants it while it is open; if the console released on blur it would
yank the keyboard out from under DOOM. The flags only drop when the last holder lets go.
Always release in detach: an app that keeps the capture after it is gone leaves the car
unable to read its own controls.
