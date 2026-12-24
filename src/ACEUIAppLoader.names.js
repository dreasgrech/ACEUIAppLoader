/**
 * ACEUIAppLoader.names -- telling the player when a different app has taken over a name.
 *
 * An app is its folder's name: its switch, its panel's position and its options are all kept
 * under it. Two authors can pick the same name ("telemetry", "career"), and a player who
 * unzips the second over the first gets the second, with the first one's saved options, and
 * no word of it. The loader cannot stop that -- there is one folder -- but it can say so.
 *
 * WHO AN APP IS: its title and its author. The author is a line in app.json, new with this:
 *
 *     { "title": "Lap Timer", "author": "Alice", ... }
 *
 * A pack's app.json may carry it once for every app it lists that names none of its own. A
 * loader before this one ignores the line.
 *
 * WHAT IS REMEMBERED: for every name seen, the title and author last seen under it, in the
 * game's own storage (the one place that outlives a restart; see ACEUIAppLoader.persist).
 * When every app on a page has been looked at, each is held against what is remembered:
 *
 *     remembered            now                           then
 *     nothing               anything                      remembered, silently
 *     author A              author A                      nothing
 *     author A              author B                      the player is told, once
 *     author A              no author, the same title     nothing, and A stays remembered
 *     author A              no author, another title      the player is told, once
 *     no author             author B                      remembered, silently
 *     no author             no author, another title      a line in the log, and no more
 *
 * Why the rows are what they are (the app.json of all 22 apps installed on the author's
 * machine was read, 2026-12-23: none named an author, every title was its own):
 *
 *   - NO AUTHOR IS THE ORDINARY STATE, not a sign of anything: an app that gains the line is
 *     the same app, and so is one that loses it under the same title (an older version of
 *     itself, from before the line). The author it had is kept, so that somebody else's app
 *     arriving later is still seen.
 *   - A TITLE ALONE IS NOT PROOF: an author renames an app. So two apps that name no author
 *     are never the subject of a notification, nor of a word on the UI APPS tab: only of a
 *     line in the log. (The first update of somebody else's app seen after this was written
 *     renamed one of its seven apps, and "was ..." on its line of the tab only puzzled:
 *     2026-12-24.) `replaced` still answers for it, with `certain` false.
 *   - AUTHORS ARE COMPARED WITHOUT REGARD TO CASE AND SPACES. An author who changes how the
 *     name is written is, to this, somebody else, once.
 *
 * THE PLAYER IS TOLD with one of the game's own notifications (ACEUIAppLoader.notify), on the
 * first page that can show one; what was replaced stays on the app's line of the UI APPS tab
 * (its hint) from then on. "Can show one" is not taken on trust: the page's notification panel
 * must be ready to take one (the intro page, the first a player gets, has none: seen in the
 * game, 2026-12-23, where a notification handed over there was held for a panel that never
 * came; and on any page the panel is ready only a moment after the page's scripts, so it is
 * looked for again every TELL_TRY_MS, TELL_TRIES times), the panel must have taken it, and
 * the page must still be there TOLD_AFTER_MS later. Only then is it written down as told. A
 * player who leaves every page sooner than that is told again on the next; nobody is told
 * never. Nothing is stopped, switched off or deleted: the new app runs, and
 * reads what the old one saved.
 *
 * SO THAT IT CANNOT DO HARM:
 *
 *   - it never throws, and an app's loading never waits for it: it runs when every app has
 *     been looked at, and then only once the game's storage is there. Where the storage
 *     never comes, nothing is remembered and nothing is said;
 *   - what it finds in the storage is trusted for nothing: anything that is not a record of
 *     its own making is treated as no record;
 *   - A RECORD FROM A LATER LOADER IS LEFT ALONE. The record says which form it is in
 *     (`v`, a number); one with a higher number than this knows is neither read nor
 *     written, so that going back to an older loader does not spoil what a newer one
 *     keeps. This form keeps nothing it does not know: whatever is added to the record
 *     later needs a higher number;
 *   - it writes only when something changed, and it keeps at most MAX_KEPT names: beyond
 *     that the ones not installed now go first, oldest first.
 */
ACEUIAppLoader.names = (function () {

    const STORE_KEY = "aceuiapploader.names";
    /** The form of the record. Raise it when the form changes in a way an older loader would misread. */
    const FORM = 1;
    const MAX_TITLE = 80;
    const MAX_AUTHOR = 60;
    const MAX_KEPT = 300;
    const STORE_WAIT_MS = 8000;
    /** How long after a notification was handed over it counts as shown: longer than ACEUIAppLoader.notify holds one for a panel that is not ready (WAIT_MS, 3000). */
    const TOLD_AFTER_MS = 4000;
    /** How often, and how many times, the page's notification panel is looked for before the telling is left to the next page. */
    const TELL_TRY_MS = 500;
    const TELL_TRIES = 20;
    /** What the notification is headed with, and how much of a title and of an author it quotes: the game does not wrap a long one. */
    const LABEL = "UI APPS";
    const QUOTED_TITLE = 24;
    const QUOTED_AUTHOR = 18;
    const MAX_NOTICE = 120;
    const OPTIONS_NOTE = " Saved options may not fit.";
    /** How long the notification stays: three times the game's own five seconds, which a player looking at a menu that has just loaded does not notice (tried, 2026-12-24). */
    const NOTICE_MS = 15000;
    /** More replaced apps than this on one page are told of in one notification. */
    const MAX_SINGLE = 2;
    const MANY_TEXT = " apps have replaced others of the same name. See Settings > Gameplay > UI APPS.";

    /** What holding an app against what is remembered comes to. */
    const NEW = "new";
    const SAME = "same";
    const KEPT = "kept";
    const LEARNT = "learnt";
    const RENAMED = "renamed";
    const REPLACED = "replaced";

    const state = { record: null, ran: false };

    const log = function (message) {
        ACEUIAppLoader.log("[names] " + message);
    };

    /** A line of text of no more than `max`: one space where there were several, none at the ends. "" for anything that is not text. */
    const clean = function (value, max) {
        // cut, then trimmed again: what is kept must read back as itself, or it would be written anew on every page
        return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max).trim() : "";
    };

    /** A name, a title or an author as they are compared: without regard to case and spaces. */
    const fold = function (text) {
        return String(text).toLowerCase().replace(/\s+/g, "");
    };

    const alike = function (a, b) {
        return fold(a) === fold(b);
    };

    const isObject = function (value) {
        return Boolean(value) && typeof value === "object" && !Array.isArray(value);
    };

    /** Who an app says it is: `{ title, author }`. The author is its own, or that of the first pack that lists it and names one. */
    const identity = function (entry, packs) {
        const info = isObject(entry && entry.info) ? entry.info : {};
        const name = String(entry && entry.name);
        let author = clean(info.author, MAX_AUTHOR);

        if (!author) {
            (Array.isArray(packs) ? packs : []).some(function (pack) {
                const lists = isObject(pack) && Array.isArray(pack.listed)
                    && pack.listed.some(function (member) { return fold(member) === fold(name); });

                author = lists ? clean(pack.author, MAX_AUTHOR) : "";

                return Boolean(author);
            });
        }

        return { title: clean(info.title, MAX_TITLE) || clean(name, MAX_TITLE), author: author };
    };

    /** What is remembered of a name, as far as it can be trusted: `{ t, a }` with `was` and `told` where they are sound; null for anything else. */
    const remembered = function (raw) {
        if (!isObject(raw) || typeof raw.t !== "string") { return null; }

        const out = { t: clean(raw.t, MAX_TITLE), a: clean(raw.a, MAX_AUTHOR) };

        if (isObject(raw.was) && typeof raw.was.t === "string") {
            out.was = { t: clean(raw.was.t, MAX_TITLE), a: clean(raw.was.a, MAX_AUTHOR) };
            out.told = raw.told === true;

            if (raw.soft === true) { out.soft = true; }
        }

        return out;
    };

    /**
     * The record as far as it can be trusted: `{ v, apps: { name: {...} } }`. Null for one in
     * a later form than this loader knows, which is then left as it is. Anything else that
     * is not a record is no record: an empty one.
     */
    const recordOf = function (raw) {
        // no prototype: a folder may be named "constructor", and a key in the storage may be anything
        const apps = Object.create(null);

        if (isObject(raw) && typeof raw.v === "number" && raw.v > FORM) { return null; }

        if (isObject(raw) && isObject(raw.apps)) {
            Object.keys(raw.apps).forEach(function (key) {
                const entry = remembered(raw.apps[key]);

                if (entry && key === fold(key)) { apps[key] = entry; }
            });
        }

        return { v: FORM, apps: apps };
    };

    /** Hold an app as it is now against what is remembered of its name. One of NEW, SAME, KEPT, LEARNT, RENAMED, REPLACED. */
    const judge = function (was, now) {
        if (!was) { return NEW; }

        if (was.a && now.author) { return alike(was.a, now.author) ? SAME : REPLACED; }

        if (was.a) { return alike(was.t, now.title) ? KEPT : REPLACED; }

        if (now.author) { return LEARNT; }

        return alike(was.t, now.title) ? SAME : RENAMED;
    };

    const quoted = function (text, max) {
        return text.length > max ? text.slice(0, max - 1) + "\u2026" : text;
    };

    /** "Lap Timer" by Bob: an app in a sentence, cut to what a notification has room for when `short`. */
    const called = function (title, author, short) {
        return "\"" + (short ? quoted(title, QUOTED_TITLE) : title) + "\"" + (author ? " by " + (short ? quoted(author, QUOTED_AUTHOR) : author) : "");
    };

    /** The sentence for one replaced app. `short` is the notification's: cut, and with the note about saved options where there is room. */
    const sentence = function (entry, short) {
        const text = called(entry.t, entry.a, short) + " has replaced " + called(entry.was.t, entry.was.a, short) + ".";

        return short && text.length + OPTIONS_NOTE.length <= MAX_NOTICE ? text + OPTIONS_NOTE : text;
    };

    /**
     * Hold every app in `entries` (the loader's list for a page) against `record`, and work
     * out what is to be remembered and said. Nothing is read or written here.
     *
     * Returns `{ record, changed, logs, untold }`: the record to keep, whether it differs
     * from the one given, the lines for the log, and the names (as the record has them) whose
     * replacement the player has not been told of yet.
     */
    const check = function (entries, packs, record) {
        const apps = Object.assign(Object.create(null), record.apps);
        const out = { record: { v: FORM, apps: apps }, changed: false, logs: [], untold: [] };
        const here = Object.create(null);

        (Array.isArray(entries) ? entries : []).forEach(function (entry) {
            // one whose app.json could not be read says nothing about who it is
            if (!entry || typeof entry.name !== "string" || !isObject(entry.info)) { return; }

            const key = fold(entry.name);

            // a name is on a page once; were it there twice, the first is the one that counts
            if (here[key]) { return; }

            const now = identity(entry, packs);
            const was = apps[key];
            const verdict = judge(was, now);
            const next = { t: now.title, a: now.author };

            here[key] = true;

            if (verdict === KEPT) { return; }

            if (verdict === SAME) {
                // the same app: its title as it is written now, and whatever is still to be told of it
                if (was && was.t !== now.title) { apps[key] = Object.assign({}, was, { t: now.title }); out.changed = true; }

                return;
            }

            if (verdict === REPLACED || verdict === RENAMED) {
                // a replacement the player has not been told of yet is not forgotten for a newer one: what was there first is what was replaced
                const pending = Boolean(was.was) && was.told === false;

                next.was = pending ? was.was : { t: was.t, a: was.a };
                next.told = verdict === RENAMED && !pending;

                if (verdict === RENAMED && !pending) { next.soft = true; }

                out.logs.push(entry.name + ": " + (verdict === REPLACED
                    ? sentence(next, false) + " It runs with what the other one saved"
                    : "the title was \"" + was.t + "\" and is now \"" + now.title + "\", and neither names an author: the same app renamed, or another one. An \"author\" line in app.json would tell"));
            } else if (was && was.was) {
                // an author learnt of the app that is there: what it replaced before is still so
                next.was = was.was;
                next.told = was.told;

                if (was.soft) { next.soft = true; }
            }

            // the app that was replaced is back: nothing has replaced anything
            if (next.was && next.a && next.was.a && alike(next.was.a, next.a)) {
                delete next.was;
                delete next.told;
                delete next.soft;
            }

            apps[key] = next;
            out.changed = true;
        });

        // more names than are kept: the ones not installed now go first, the oldest of them first
        let kept = Object.keys(apps).length;

        Object.keys(apps).filter(function (key) { return !here[key]; }).forEach(function (key) {
            if (kept <= MAX_KEPT) { return; }

            delete apps[key];
            kept -= 1;
            out.changed = true;
        });

        out.untold = Object.keys(apps).filter(function (key) { return here[key] && apps[key].was && apps[key].told === false; });

        return out;
    };

    /** Tell the player of the replaced apps in `keys`; returns the ones told. One notification each, or one for all where they are many. */
    const tell = function (apps, keys) {
        const notify = ACEUIAppLoader.notify;

        if (!keys.length || !notify || typeof notify.show !== "function" || typeof notify.available !== "function" || !notify.available()) { return []; }

        if (keys.length > MAX_SINGLE) {
            return notify.show(keys.length + MANY_TEXT, { label: LABEL, ms: NOTICE_MS }) === true ? keys : [];
        }

        return keys.filter(function (key) {
            return notify.show(sentence(apps[key], true), { label: LABEL, ms: NOTICE_MS }) === true;
        });
    };

    /** Everything, for the apps of this page: read what is remembered, say what there is to say, and keep what changed. */
    const run = function (entries) {
        const persist = ACEUIAppLoader.persist;
        const loader = ACEUIAppLoader.loader;
        const record = recordOf(persist.readStore(STORE_KEY));

        state.ran = true;

        if (!record) {
            log("the record of names is in a later form than this loader knows: left as it is, and nothing is compared");

            return;
        }

        const found = check(entries, loader ? loader.packs : null, record);

        found.logs.forEach(log);
        state.record = found.record;

        // written down as told only once the page has outlived the notification by a moment
        const note = function (shown) {
            ACEUIAppLoader.safely("[names] noting what the player was told", function () {
                const now = recordOf(persist.readStore(STORE_KEY));

                if (!now) { return; }

                const told = shown.filter(function (key) { return now.apps[key] && now.apps[key].was && now.apps[key].told === false; });

                told.forEach(function (key) { now.apps[key] = Object.assign({}, now.apps[key], { told: true }); });

                if (!told.length) { return; }

                state.record = now;
                log("the player was told of " + told.join(", ") + " on " + ACEUIAppLoader.page
                    + (persist.writeStore(STORE_KEY, now) ? "" : " (the game's storage did not take that: told again on another page)"));
            });
        };
        // the panel is ready a moment after the page's scripts: looked for again until it is, or the tries are used up
        const attempt = function (tries) {
            ACEUIAppLoader.safely("[names] telling the player", function () {
                const notify = ACEUIAppLoader.notify;
                const ready = Boolean(notify) && typeof notify.available === "function" && notify.available();

                if (!ready) {
                    if (tries > 1) { window.setTimeout(function () { attempt(tries - 1); }, TELL_TRY_MS); }

                    return;
                }

                const shown = tell(found.record.apps, found.untold);

                if (shown.length) { window.setTimeout(function () { note(shown); }, TOLD_AFTER_MS); }
            });
        };

        if (found.untold.length) { attempt(TELL_TRIES); }

        if (!found.changed) { return; }

        // said so that a log shows the record being kept at all: how many names, and whether the storage took it
        log(Object.keys(found.record.apps).length + " name(s) remembered on " + ACEUIAppLoader.page
            + (persist.writeStore(STORE_KEY, found.record) ? "" : " (the game's storage did not take them: asked again on the next page)"));
    };

    /**
     * What the app under `name` replaced, as far as the loader saw it happen: `{ title, author,
     * certain }`, or null. `certain` is false where neither app named an author, and the same
     * app renamed looks no different. Null until the apps of this page have been looked at.
     */
    const replaced = function (name) {
        const entry = state.record && typeof name === "string" ? state.record.apps[fold(name)] : null;

        return entry && entry.was ? { title: entry.was.t, author: entry.was.a, certain: entry.soft !== true } : null;
    };

    /** For the UI APPS tab: what to add to an app's hint. "" for an app that replaced nothing, and for one that may only have been renamed. */
    const hintOf = function (name) {
        const was = replaced(name);

        return was && was.certain ? "replaced " + called(was.title, was.author, false) : "";
    };

    const start = function () {
        const persist = ACEUIAppLoader.persist;

        if (typeof ACEUIAppLoader.ready !== "function" || !persist || typeof persist.whenStoreReady !== "function") { return; }

        ACEUIAppLoader.ready(function (entries) {
            persist.whenStoreReady(function () {
                ACEUIAppLoader.safely("[names] looking at the apps", function () { run(entries); });
            }, { waitMs: STORE_WAIT_MS });
        });
    };

    start();

    return {
        STORE_KEY: STORE_KEY,
        FORM: FORM,
        MAX_KEPT: MAX_KEPT,
        MAX_AUTHOR: MAX_AUTHOR,
        TOLD_AFTER_MS: TOLD_AFTER_MS,
        NOTICE_MS: NOTICE_MS,
        TELL_TRY_MS: TELL_TRY_MS,
        TELL_TRIES: TELL_TRIES,
        identity: identity,
        check: check,
        recordOf: recordOf,
        replaced: replaced,
        hintOf: hintOf,
        run: run
    };
}());
