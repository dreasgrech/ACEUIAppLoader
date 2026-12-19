/*
 * storeprobe.js -- does a save of the game's storage that carries only one key lose the
 * others? Dev console, on any page once the game has finished loading it:
 *
 *     .run storeprobe
 *
 * About ten seconds; it ends with "[storeprobe] done". Back up
 * `Saved Games\ACE\ui_storage.uistorage` first: if the answer is "yes, it loses them", the
 * game's copy holds one key for a moment before this puts everything back.
 *
 * Why. The stock `STORAGE.save()` sends every key it has in memory (`SetStorage` with the
 * whole map), and `STORAGE.load()` replaces that map when the game's answer arrives. So a
 * script that sets a key and saves BEFORE the load has answered sends a storage of one
 * key. Whether the game then keeps its other keys (it merges what it is sent) or drops them
 * (it replaces everything) is not in the page's code: it is the game's side, and this asks it.
 * `ACEUIAppLoader.persist.writeStore` does exactly set-then-save, for any app that calls it.
 *
 * What it does, without touching what `STORAGE` holds in memory:
 *   1. asks the game for its storage and notes every key and value;
 *   2. sends a storage holding one new key of its own;
 *   3. asks again: are the other keys still there?
 *   4. saves the whole of `STORAGE` back, takes its own key out, and asks a last time to
 *      see that every key and value is what step 1 saw.
 */
(function () {
    const log = function (text) { console.log("[storeprobe] " + text); };

    const PROBE_KEY = "storeprobe.temp";
    const ANSWER_MS = 3000;
    const SETTLE_MS = 500;
    const OK = "UIStorageCommandsResponse_OK";
    const NAMES_MAX = 40;

    const store = window.STORAGE;
    const client = store && store.Client;

    if (!store || !client || typeof client.request !== "function" || typeof store.save !== "function") {
        log("no game storage on this page (or not the shape this was written for): nothing done");

        return;
    }

    if (!(store.size > 0)) {
        log("the game's storage has not loaded on this page yet: nothing done, run it again in a moment");

        return;
    }

    /** One request to the game's storage; `done(answer)` once, null when it has not answered in time. */
    const ask = function (name, payload, done) {
        let settled = false;
        const finish = function (answer) {
            if (settled) { return; }

            settled = true;
            done(answer);
        };

        window.setTimeout(function () { finish(null); }, ANSWER_MS);

        try {
            if (payload === null) {
                client.request(name, finish);
            } else {
                client.request(name, payload, finish);
            }
        } catch (e) {
            log(name + " could not be sent: " + (e && e.message ? e.message : e));
            finish(null);
        }
    };

    /** The game's storage as { key: value text }, or null when it did not answer with one. */
    const read = function (done) {
        ask("Storage", null, function (answer) {
            const list = answer && answer.response === OK && answer.storage && Array.isArray(answer.storage.storage) ? answer.storage.storage : null;
            const map = {};

            if (!list) {
                done(null);

                return;
            }

            list.forEach(function (item) { map[item.key] = String(item.value); });
            done(map);
        });
    };

    const names = function (map) {
        const keys = Object.keys(map).sort();

        return keys.slice(0, NAMES_MAX).join(", ") + (keys.length > NAMES_MAX ? ", ..." : "");
    };

    const later = function (fn) { window.setTimeout(fn, SETTLE_MS); };

    /** Step 4: everything back, our key out, and a last look. */
    const restore = function (before, merged) {
        log("putting the storage back: saving everything STORAGE holds (" + store.size + " keys)");

        store.save("storeprobe restore").then(function () { return true; }, function () { return false; }).then(function (saved) {
            if (!saved) { log("THE RESTORING SAVE WAS REFUSED: close the game and put your backup of ui_storage.uistorage back"); }

            const check = function () {
                later(function () {
                    read(function (after) {
                        if (!after) {
                            log("could not read the storage back after restoring: compare ui_storage.uistorage with your backup");
                            log("done");

                            return;
                        }

                        const missing = Object.keys(before).filter(function (key) { return !Object.prototype.hasOwnProperty.call(after, key); });
                        const changed = Object.keys(before).filter(function (key) { return Object.prototype.hasOwnProperty.call(after, key) && after[key] !== before[key]; });
                        const extra = Object.keys(after).filter(function (key) { return !Object.prototype.hasOwnProperty.call(before, key); });

                        log("after restoring: " + Object.keys(after).length + " keys; missing " + (missing.join(", ") || "none")
                            + "; changed " + (changed.join(", ") || "none") + "; extra " + (extra.join(", ") || "none"));
                        if (missing.length) {
                            log("KEYS ARE MISSING: close the game and put your backup of ui_storage.uistorage back");
                        } else if (changed.length || extra.length) {
                            // what was saved back is what STORAGE held in memory, which the page may have changed since the game last saved it
                            log("restored: every key is there; the values named above are what the page held in memory, newer than the game's copy");
                        } else {
                            log("restored: every key and value is as it was before the probe");
                        }
                        log("done");
                    });
                });
            };

            if (merged) {
                // the game kept our key beside the others: take it out again, on the game's side only
                ask("DeleteKey", { key: PROBE_KEY }, function () { check(); });
            } else {
                check();
            }
        });
    };

    log("start: " + store.size + " keys in memory");

    read(function (before) {
        if (!before) {
            log("the game did not answer a read of its storage: nothing sent, nothing changed");
            log("done");

            return;
        }

        log("the game holds " + Object.keys(before).length + " keys: " + names(before));

        const one = { storage: { __Type: "UIStorage", storage: [{ key: PROBE_KEY, value: JSON.stringify({ probe: true }), __Type: "StorageEntry" }] } };

        ask("SetStorage", one, function (answer) {
            log("sent a storage holding only " + PROBE_KEY + ": the game answered " + (answer ? answer.response : "nothing in " + ANSWER_MS + " ms"));

            later(function () {
                read(function (between) {
                    let merged = true;

                    if (!between) {
                        log("RESULT: unknown -- the game did not answer the read after the one-key save");
                    } else {
                        const kept = Object.keys(before).filter(function (key) { return Object.prototype.hasOwnProperty.call(between, key); });
                        const hasProbe = Object.prototype.hasOwnProperty.call(between, PROBE_KEY);

                        merged = kept.length > 0;
                        log("after the one-key save the game holds " + Object.keys(between).length + " keys (" + kept.length + " of the " + Object.keys(before).length
                            + " from before, our key " + (hasProbe ? "there" : "not there") + "): " + names(between));

                        if (kept.length === Object.keys(before).length) {
                            log("RESULT: MERGE -- a save that carries one key keeps every other key; an early save does not lose the player's storage");
                        } else if (kept.length === 0) {
                            log("RESULT: REPLACE -- a save that carries one key drops every other key; an early save loses the player's storage");
                        } else {
                            log("RESULT: PARTIAL -- some keys were kept and some dropped: " + Object.keys(before).filter(function (key) { return kept.indexOf(key) < 0; }).join(", "));
                        }
                    }

                    restore(before, merged);
                });
            });
        });
    });
}());
