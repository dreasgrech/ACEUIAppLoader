# Keeping state

Where an app can keep things, and which place to pick.

| Place | Survives Escape and resume | Survives a game restart | Use it for |
| --- | --- | --- | --- |
| `localStorage` | yes | no | anything, read at once |
| HUD layout (`readHud`, `writeHud`) | yes | yes | a position, a switch, a handful of values |
| Game storage (`readStore`, `updateStore`) | yes | yes | saves, and state too big for the HUD layout |

Most apps only need the first two, and `me.panel` already stores a panel's position for you.

## Save something that must survive a restart

```js
ACEUIAppLoader.persist.updateStore("myapp.save", function (save) {
    save = save || { v: 1, laps: 0 };
    save.laps += 1;
    return save;
}).then(function (written) {
    // the game has it
}, function (error) {
    me.log("not saved (" + error.code + "): " + error.message);
});
```

`change` is handed a copy of what is stored, or `null` when nothing is. Return the new value. `updateStore` is in loader releases after 0.29.1.

## Read it back

```js
if (ACEUIAppLoader.persist.storeLoaded()) {
    const save = ACEUIAppLoader.persist.readStore("myapp.save");
}
```

`storeLoaded()` is false on a new storage file and on a page without the game's storage.

## Remove it

```js
ACEUIAppLoader.persist.removeStore("myapp.save");
```

## Good to know

- **Name your keys after your app.** The storage is shared with the game and every other app.
- **Write when something happened, not every frame.** Each save sends every key the game has.
- **Do not change what `readStore` returned.** It is the storage's own object. Use `updateStore`.
- **Plain data only.** A value that cannot be written out as JSON is refused.
- **Text made of digits and an `n`, such as `"123n"`, comes back as a BigInt.** That is how the game writes a BigInt out.

## When `updateStore` fails

It fails with an Error. Go by `error.code`, not the message.

| Code | What happened | Was anything changed? |
| --- | --- | --- |
| `bad-key` | the key is not text | no |
| `no-store` | this page has no game storage | no |
| `not-loaded` | the storage had nothing in it within the time limit | no |
| `change-failed` | `change` threw, is not a function, or returned nothing | no |
| `unsaveable` | the value cannot be kept | no |
| `refused` | the save was not taken | as a rule, in this page's copy only |
| `timeout` | the game did not answer the save in time | in this page's copy only |

The time limit is 4 seconds from the call unless you pass `{ timeoutMs: ... }`, a minute at most.

## See also

- [How the game's storage behaves](how-the-games-storage-behaves.md): what `updateStore` guards against
- [persist reference](../reference/persist-reference.md)
