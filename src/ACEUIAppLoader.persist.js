/**
 * ACEUIAppLoader.persist -- the three places a HUD app can keep state.
 *
 * Primary: the stock HUD's layout container (`HUD.elementModified(id, data)` /
 * `HUD.StoredData.layouts[<current>].elements[id]`), which the game writes to disk
 * when the HUD closes and reads back on every HUD load -- the same path the stock
 * widgets use for their positions. It only exists once the HUD's layout store has
 * loaded, a little after app scripts run, so readers poll it (see ACEUIAppLoader.panel).
 *
 * Fallback: localStorage, which lives as long as the UI view; it survives the HUD
 * page reload that Escape/resume causes but not a game restart.
 *
 * Third: the engine's key/value container itself (`storeLoaded` / `readStore` /
 * `writeStore` / `removeStore`), which the HUD store is one key inside. It also reaches
 * disk but under a top-level key of the app's own choosing, so it suits state too big
 * to belong in the HUD layout. It arrives asynchronously -- see `storeApi` below.
 *
 * Ids in the HUD store follow the stock convention `hud_<name>`; localStorage keys
 * are free-form (apps use `ace<app>.<what>`). All three take plain JSON data.
 */
ACEUIAppLoader.persist = (function () {

    const DEFAULT_LAYOUT = "default";
    /** How often, and for how long, whenHudReady looks for the store. */
    const POLL_MS = 50;
    const WAIT_MS = 8000;

    const log = ACEUIAppLoader.log;

    /** The game's storage: the request its script loads it with, and how long a load that never finishes holds `storeLoaded` back. */
    const LOAD_REQUEST = "UIStorageRequestStorage";
    const LOAD_STUCK_MS = 800;
    const LOAD_STEP_MAX_MS = 250;
    /** Text the game's script reads back as a BigInt: digits and an "n". */
    const BIG_TEXT = /^\d+n$/;
    /** `updateStore`: its time limit, the longest a caller may ask for, and the steps the limit is counted in. */
    const UPDATE_TIMEOUT_MS = 4000;
    const UPDATE_TIMEOUT_MAX_MS = 60000;
    const UPDATE_STEP_MS = 1000;
    const UPDATE_LAST_LOOK_MS = 100;

    /** The stock HUD's element map for the current layout, or null when not ready. */
    const hudElements = function () {
        const hud = window.HUD;

        if (!hud || !hud.StoredData || !hud.StoredData.layouts) { return null; }

        const layout = hud.StoredData.layouts[hud.currentLayout || hud.StoredData.lastLayout || DEFAULT_LAYOUT];

        return layout && layout.elements ? layout.elements : null;
    };

    const hudAvailable = function () {
        return hudElements() !== null;
    };

    /** Stored entry for `id`, or null when the store is not ready or has none. An own entry only: an id named like an Object member is just an id. */
    const readHud = function (id) {
        const elements = hudElements();

        return elements && Object.prototype.hasOwnProperty.call(elements, id) && elements[id] ? elements[id] : null;
    };

    /** Records whose failed write was logged this page (no prototype: an id is just an id). */
    const loggedFailures = Object.create(null);

    /**
     * Writes through the stock API; false when the HUD object is not there (yet), or when its
     * write throws, which must not take the caller down: a window half opened, a setting half
     * set. `save` and the loader's own writers also write localStorage, which keeps the change;
     * writeHud alone does not. The stock store does not throw once it is readable (its current
     * layout is "default" from the start), so a throw is a store not loaded yet, whose record the
     * callers adopt or merge when it is.
     * Logged once per record, and again after a write of it succeeds: a slider dragged against a
     * broken store writes on every step.
     */
    const writeHud = function (id, data) {
        const hud = window.HUD;

        if (!hud || typeof hud.elementModified !== "function") { return false; }

        try {
            hud.elementModified(id, data);
        } catch (e) {
            if (!loggedFailures[id]) {
                loggedFailures[id] = true;
                ACEUIAppLoader.log("[persist] HUD store write of " + id + " failed: " + ACEUIAppLoader.errorText(e) + " (not in the HUD store)");
            }

            return false;
        }

        delete loggedFailures[id];

        return true;
    };

    const readLocal = function (key) {
        try {
            return JSON.parse(localStorage.getItem(key) || "null");
        } catch (ignore) { /* unreadable store: treated as nothing stored */ }

        return null;
    };

    const writeLocal = function (key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));

            return true;
        } catch (ignore) { /* storage unavailable: the HUD store is the one that matters */ }

        return false;
    };

    const removeLocal = function (key) {
        try {
            localStorage.removeItem(key);
        } catch (ignore) { /* nothing to remove */ }
    };

    /**
     * The engine's own key/value container (`window.STORAGE`), which is what the HUD
     * layout lives inside: the game writes every key of it to
     * `Saved Games\ACE\ui_storage.uistorage` and reads them back at startup. Unlike the
     * HUD store this takes a **top-level key of our own**, so an app with more to keep
     * than a position -- DOOM's saved games, say -- can do it without swelling the
     * layout blob the stock widgets depend on.
     *
     * Values go through JSON, so plain data only. Two things to know:
     *
     *   - it fills in asynchronously. `STORAGE` itself exists from the engine's Init,
     *     but its contents arrive a moment later, so a read before `storeLoaded()` sees
     *     nothing. Poll it (a frame loop is the natural place) rather than reading once.
     *   - `save` re-serialises and sends *every* key, not only yours. Write rarely and
     *     keep values small: the whole file is around 17 kB before we add anything.
     */
    const storeApi = function () {
        const store = window.STORAGE;

        return store && typeof store.get === "function" && typeof store.set === "function"
            && typeof store.save === "function" ? store : null;
    };

    /**
     * Whether the page's request for the storage's contents is still out, as the game's own
     * script counts it: true, false, or null where the storage keeps no such count (a stand-in
     * for it in a test page or a preview, or a game whose script has changed).
     *
     * The storage is a `StorageManager` whose `Client` is the script's `MessageHandler`. That
     * keeps `queue[<request name>]`, a count of the requests of each name that are out, and
     * `pendingHandlers`, the answers it is waiting for; the count for the load goes back to 0
     * only after the script's own callback has put the answer into the map. Run against a
     * verbatim copy of both classes (2026-12-21): 1 from the moment the page asks until the
     * answer is in, 0 after, and 1 again for the moment of a later `STORAGE.load()`.
     */
    const loadOut = function (store) {
        const client = store.Client;
        const queue = client && client.queue;

        if (!queue || typeof queue !== "object") { return null; }

        const waiting = client.pendingHandlers;

        // nothing awaited at all: whatever the count says, no answer is coming that would fill the map
        if (waiting && typeof waiting.size === "number" && waiting.size === 0) { return false; }

        return queue[LOAD_REQUEST] > 0;
    };

    /** What is known of the storage's load, for the storage object it was seen on (a page has one; a test page swaps them). */
    const load = { store: null, done: false, heldMs: 0, lastHeld: 0, heldKeys: 0, since: Date.now() };

    /**
     * True once the engine has handed the container its contents and a read is meaningful.
     *
     * "It has a key" is not enough, though for years it was the rule here: the game's script
     * gives a page's components their containers when their templates load, not when the
     * storage does, so a key can be there (`notifications`, on every page) while the contents
     * are still on their way. A read then finds nothing; an app that takes that for "nothing
     * stored" writes its defaults over what the player had. So while the script's own count
     * says the load is out, this says no.
     *
     * Once it has been seen loaded it stays so for the page: a mod that loads the storage
     * again puts the count back up for a moment, and the map it replaces is one that was
     * already filled. And a count that never comes down (the script's load callback threw) is
     * not waited on for ever: after LOAD_STUCK_MS of being asked, the old rule is back. That is
     * shorter than the shortest wait the library itself has on this (a second, before a menu
     * page loads its apps), and many times what a load takes (3 to 42 ms over 100 page loads).
     */
    const storeLoaded = function () {
        const store = storeApi();

        if (!store || !(store.size > 0)) { return false; }

        if (load.store !== store) {
            load.store = store;
            load.done = false;
            load.heldMs = 0;
            load.lastHeld = 0;
            load.heldKeys = 0;
        }

        if (load.done) { return true; }

        if (loadOut(store) === true && load.heldMs < LOAD_STUCK_MS) {
            const now = Date.now();

            // time is counted as it is seen to pass: a page that stood still has not been waiting on the game
            if (load.lastHeld) { load.heldMs += Math.min(now - load.lastHeld, LOAD_STEP_MAX_MS); }

            load.lastHeld = now;
            load.heldKeys = store.size;

            return false;
        }

        load.done = true;

        if (load.lastHeld) {
            log("[persist] game storage: " + load.heldKeys + " key(s) were there before its load was answered; "
                + (loadOut(store) === true ? "the load has still not been answered: going by the keys" : "waited for it")
                + " (about " + Math.round(load.heldMs) + " ms, " + (Date.now() - load.since) + " ms after the library started)");
        }

        return true;
    };

    /** A value as the game's script writes it out: JSON, a BigInt as its digits and an "n". Throws where that does. */
    const storeText = function (value) {
        return JSON.stringify(value, function (key, inner) { return typeof inner === "bigint" ? inner.toString() + "n" : inner; });
    };

    /** A copy of a stored value, made the way a save and the next load make one: text of digits and an "n" comes back a BigInt. */
    const storeCopy = function (value) {
        const text = storeText(value);

        return typeof text === "string" ? JSON.parse(text, function (key, inner) {
            return typeof inner === "string" && BIG_TEXT.test(inner) ? BigInt(inner.slice(0, -1)) : inner;
        }) : undefined;
    };

    /**
     * `value` as the storage would write it out, `{ text, why }`: its text, or why it cannot
     * be kept.
     *
     * A save writes out EVERY key, with the script's own JSON.stringify. So a value that makes
     * that throw (an object that contains itself, a `toJSON` that throws) fails not only its
     * own save but every save on the page after it, by anyone, the HUD layout's when the HUD
     * closes included; and a value with nothing to write (undefined, a function, a symbol) goes
     * to the game as an entry with no value in a field that must be text. Both tried against a
     * verbatim copy of the script's storage class, 2026-12-21; what the game makes of an entry
     * with no value was not tried in the game, where a field of the wrong type can crash it.
     */
    const written = function (value) {
        let text = "";

        try {
            text = storeText(value);
        } catch (e) {
            return { text: null, why: "it cannot be written out (" + ACEUIAppLoader.errorText(e) + "), and kept it would stop every save on this page" };
        }

        return typeof text === "string"
            ? { text: text, why: "" }
            : { text: null, why: "there is nothing in it to write (" + typeof value + "), and it would go to the game as an entry with no value" };
    };

    /** Keys whose refused write was logged this page (no prototype: a key is just a key). */
    const refusedLogged = Object.create(null);

    const readStore = function (key) {
        const store = storeApi();

        if (!store) { return null; }

        const value = store.get(key);

        return value === undefined ? null : value;
    };

    /**
     * Writes and asks the engine to persist; false when the container is not there, or when
     * the value is one the storage cannot keep (see `written`): that is said in the log,
     * once a key, and nothing is set.
     */
    const writeStore = function (key, data) {
        const store = storeApi();

        if (!store) { return false; }

        const why = written(data).why;

        if (why) {
            const name = String(key);

            if (!refusedLogged[name]) {
                refusedLogged[name] = true;
                log("[persist] " + name + " NOT written to the game's storage: " + why);
            }

            return false;
        }

        store.set(key, data);

        try {
            const pending = store.save(key);

            // the engine hands back a promise; an unhandled rejection would reach the console
            if (pending && typeof pending.catch === "function") { pending.catch(function () { return null; }); }
        } catch (ignore) { /* the container refused the write; the caller still has its copy */ }

        return true;
    };

    const removeStore = function (key) {
        const store = storeApi();

        if (!store || typeof store.delete !== "function") { return false; }

        store.delete(key);

        return true;
    };

    /**
     * The stock HUD layout containers inside the game's storage, the racing HUD's first: since
     * 0.10.1 free roam keeps a layout of its own (`freeroam_hudlayout`), and the racing one is
     * where a player's records have always been. Read straight from the storage, these reach a
     * HUD record from any page -- a menu page has no HUD, and a free roam HUD has not got the
     * racing one -- which is what carrying an old record over needs.
     */
    const LAYOUT_CONTAINERS = ["hudlayout", "freeroam_hudlayout"];

    const layoutEntry = function (container, id) {
        const layouts = container && typeof container === "object" ? container.layouts : null;
        const layout = layouts && typeof layouts === "object" ? layouts[container.lastLayout || DEFAULT_LAYOUT] : null;
        const elements = layout && typeof layout === "object" ? layout.elements : null;

        return elements && Object.prototype.hasOwnProperty.call(elements, id) && elements[id] ? elements[id] : null;
    };

    /** A HUD layout record by id from the game's storage, racing layout first; null when neither has it. Read only. */
    const readLayout = function (id) {
        const found = LAYOUT_CONTAINERS
            .map(function (key) { return layoutEntry(readStore(key), id); })
            .filter(function (record) { return record !== null; });

        return found.length ? found[0] : null;
    };

    /** True when the engine's container exists at all, filled or not. */
    const storePresent = function () {
        return Boolean(storeApi());
    };

    /** Poll `ready()` until it holds, then call onReady; onTimeout (if given) at the deadline. */
    const whenTrue = function (ready, onReady, options) {
        const opts = options || {};
        const pollMs = opts.pollMs || POLL_MS;
        const deadline = Date.now() + (opts.waitMs || WAIT_MS);
        const handle = { cancelled: false, timer: 0 };
        const poll = function () {
            if (handle.cancelled) { return; }

            if (ready()) {
                onReady();

                return;
            }

            if (Date.now() > deadline) {
                if (typeof opts.onTimeout === "function") { opts.onTimeout(); }

                return;
            }

            handle.timer = window.setTimeout(poll, pollMs);
        };

        poll();

        return function () {
            handle.cancelled = true;
            window.clearTimeout(handle.timer);
        };
    };

    /**
     * Call `onReady` once the stock HUD's layout store exists, or `onTimeout` (if given)
     * when it never turns up. Three separate pollers for this had grown in the library --
     * the drawer waiting to adopt stored switches, input waiting for `ksUI`, the panel
     * checking every frame -- each with its own interval and deadline. The store appears
     * a little after app scripts run, so this is the shape every one of them needed.
     *
     * Returns a cancel function, for an app that detaches before the store shows up.
     */
    const whenHudReady = function (onReady, options) {
        return whenTrue(hudAvailable, onReady, options);
    };

    /**
     * The same for the engine's own container: `onReady` once it has been filled from disk
     * (on every page with the stock bundle, a moment after the library runs), `onTimeout`
     * if it never is. Returns a cancel function.
     */
    const whenStoreReady = function (onReady, options) {
        return whenTrue(storeLoaded, onReady, options);
    };

    const fail = function (code, message) {
        const error = new Error(message);

        error.code = code;

        return error;
    };

    /** `onLate()` after `ms`, counted in steps with one short look more, as ACEUIAppLoader.game counts a wait (see STEP_MS there); returns its cancel. */
    const patiently = function (ms, onLate) {
        const steps = Math.max(1, Math.ceil(ms / UPDATE_STEP_MS));
        let left = steps;
        let lastLook = false;
        let off = false;
        let timer = 0;
        const step = function () {
            if (off) { return; }

            left -= 1;

            if (left > 0) { timer = window.setTimeout(step, ms / steps); return; }

            if (!lastLook) {
                lastLook = true;
                timer = window.setTimeout(step, UPDATE_LAST_LOOK_MS);

                return;
            }

            off = true;
            onLate();
        };

        timer = window.setTimeout(step, ms / steps);

        return function () {
            off = true;
            window.clearTimeout(timer);
        };
    };

    /**
     * Change one key of the game's storage, safely: `updateStore(key, change, options)`.
     *
     *     ACEUIAppLoader.persist.updateStore("myapp.save", function (save) {
     *         save = save || { laps: 0 };
     *         save.laps += 1;
     *         return save;
     *     }).then(function (written) { ... }, function (error) { me.log("not saved (" + error.code + "): " + error.message); });
     *
     * What it does that set-then-save does not:
     *   - it waits until the storage's contents are in (`storeLoaded`), so `change` is never
     *     handed "nothing" for a key that has a value on disk;
     *   - `change(current)` gets a COPY of what is stored (null when nothing is), and what it
     *     returns is stored as a copy too: the storage never holds an object the app goes on
     *     changing. A `change` that was handed an object or a list may change it in place and
     *     return nothing; with anything else (null, text, a number) it must return the value;
     *   - a value the storage cannot keep is refused before anything is set (see `written`);
     *   - on a storage that has loaded, all of that happens before `updateStore` returns:
     *     `change` has run and the save has gone to the game. A change made as the page is
     *     about to go (the HUD closing) is not left waiting for a later turn;
     *   - the promise is fulfilled, with a copy of what was written, when the GAME has said
     *     the save is in, and fails within the time limit when it has not.
     *
     * options.timeoutMs: the time limit in milliseconds, from the call, for the wait and the
     * save together; UPDATE_TIMEOUT_MS unless given, UPDATE_TIMEOUT_MAX_MS at most.
     *
     * It fails with an Error whose `code` says why:
     *   "bad-key"        the key is not text
     *   "no-store"       this page has no game storage
     *   "not-loaded"     the storage's contents did not arrive in time; nothing was changed
     *   "change-failed"  `change` threw, or handed nothing back with nothing to change in
     *                    place; nothing was changed
     *   "unsaveable"     the value cannot be kept; nothing was changed
     *   "refused"        the save was not taken: the game answered it with something other
     *                    than OK, or the storage's own save failed (another key in it that
     *                    cannot be written out does that)
     *   "timeout"        the game did not answer the save in time
     * After "refused" and "timeout" the value is, as a rule, in this page's copy of the
     * storage: it goes out again with the next save of anything, and a second try is handed
     * the changed value, not the old one.
     *
     * Two saves that are out at the same moment are answered under one name, and the script's
     * handlers cannot tell the answers apart: the second can be told "OK" by the first one's
     * answer, a moment early. The game takes them in the order they were sent.
     */
    const updateStore = function (key, change, options) {
        const opts = options && typeof options === "object" ? options : {};
        const asked = opts.timeoutMs;
        const limitMs = typeof asked === "number" && asked > 0 && isFinite(asked) ? Math.min(asked, UPDATE_TIMEOUT_MAX_MS) : UPDATE_TIMEOUT_MS;

        return new Promise(function (resolve, reject) {
            if (typeof key !== "string" || !key) { reject(fail("bad-key", "a key of the game's storage is text")); return; }

            if (typeof change !== "function") { reject(fail("change-failed", "updateStore needs a function that makes the change")); return; }

            if (!storeApi()) { reject(fail("no-store", "no game storage on this page")); return; }

            let settled = false;
            let cancelLimit = null;
            let cancelWait = null;
            const end = function (how, value) {
                if (settled) { return; }

                settled = true;

                if (cancelLimit) { cancelLimit(); }

                if (cancelWait) { cancelWait(); }

                how(value);
            };
            const write = function () {
                const store = storeApi();
                let current = null;
                let next;

                if (settled) { return; }

                if (!store) { end(reject, fail("no-store", "no game storage on this page")); return; }

                try {
                    const held = store.get(key);

                    // something stored that cannot be read as a value (another writer's doing) is as good as nothing stored
                    current = held === undefined ? null : storeCopy(held);

                    if (current === undefined) { current = null; }
                } catch (e) {
                    current = null;
                }

                try {
                    next = change(current);
                } catch (e) {
                    end(reject, fail("change-failed", ACEUIAppLoader.errorText(e)));

                    return;
                }

                // A change made in place, with nothing handed back, is the copy as it now is. Only a list or an
                // object can be changed in place: with anything else, nothing handed back is a forgotten `return`.
                if (next === undefined) {
                    if (current === null || typeof current !== "object") {
                        end(reject, fail("change-failed", "the change handed nothing back for " + key
                            + ", and there was no object to change in place: return the new value"));

                        return;
                    }

                    next = current;
                }

                try {
                    // what is written, as text, taken now and once: the app may go on changing the object it handed back
                    const out = written(next);

                    if (out.why) { end(reject, fail("unsaveable", key + ": " + out.why)); return; }

                    const answer = function () { return storeCopy(JSON.parse(out.text)); };

                    // Always set and saved, though a save sends every key and the value may be the one already there:
                    // "already there" cannot be told. `readStore` hands out the storage's own object, so an app that
                    // changed that and hands it back has a page copy that equals the new value, and a game that has not.
                    store.set(key, answer());

                    const pending = store.save(key);

                    // a storage whose save hands nothing back has nothing more to say
                    if (!pending || typeof pending.then !== "function") { end(resolve, answer()); return; }

                    pending.then(function () {
                        end(resolve, answer());
                    }, function (e) {
                        end(reject, fail("refused", "the save of " + key + " was not taken" + (e === undefined ? "" : ": " + ACEUIAppLoader.errorText(e))));
                    });
                } catch (e) {
                    end(reject, fail("refused", "the save of " + key + " was not taken: " + ACEUIAppLoader.errorText(e)));
                }
            };
            let waiting = true;

            cancelLimit = patiently(limitMs, function () {
                cancelLimit = null;
                end(reject, waiting
                    ? fail("not-loaded", "the game's storage had not loaded within " + limitMs + " ms: " + key + " was not changed")
                    : fail("timeout", "the game did not answer the save of " + key + " within " + limitMs + " ms"));
            });
            cancelWait = whenTrue(storeLoaded, function () {
                cancelWait = null;

                if (!waiting) { return; }

                waiting = false;
                write();
            }, { waitMs: UPDATE_TIMEOUT_MAX_MS * 2 });
        });
    };

    /** Write to both stores; returns the names of the ones that took it, for logging. */
    const save = function (hudId, localKey, data) {
        const where = [];

        if (hudId && writeHud(hudId, data)) { where.push("hud layout"); }

        if (localKey && writeLocal(localKey, data)) { where.push("localStorage"); }

        return where;
    };

    return {
        hudElements: hudElements,
        hudAvailable: hudAvailable,
        whenHudReady: whenHudReady,
        whenTrue: whenTrue,
        whenStoreReady: whenStoreReady,
        storePresent: storePresent,
        readHud: readHud,
        readLayout: readLayout,
        LAYOUT_CONTAINERS: LAYOUT_CONTAINERS,
        writeHud: writeHud,
        readLocal: readLocal,
        writeLocal: writeLocal,
        removeLocal: removeLocal,
        storeLoaded: storeLoaded,
        readStore: readStore,
        writeStore: writeStore,
        updateStore: updateStore,
        UPDATE_TIMEOUT_MS: UPDATE_TIMEOUT_MS,
        UPDATE_TIMEOUT_MAX_MS: UPDATE_TIMEOUT_MAX_MS,
        removeStore: removeStore,
        save: save
    };
}());
