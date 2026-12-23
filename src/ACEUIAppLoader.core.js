/**
 * ACEUIAppLoader.core -- the root namespace and the small helpers every app uses.
 *
 * First of the library files appended to the stock `uiresources/js/cohtml.js`
 * (see tools/build_loader.py for the order), so it runs on every Gameface page
 * before Kunos' bundle. Later files add one namespace each (`ACEUIAppLoader.console`,
 * `.persist`, `.panel`, `.loop`, `.loader`); apps only ever talk to `ACEUIAppLoader.*`.
 *
 * Classic scripts: a top-level `const` is a page-wide binding but not a window
 * property, so the module is also assigned to `window.ACEUIAppLoader` for apps that
 * detect the loader that way.
 */
const ACEUIAppLoader = (function () {

    /** Loader/library version -- keep in step with the VERSION file at the repo root. */
    const VERSION = "0.30.0";

    /** Prefix of every loader log line; the game log and check_ingame_log.py grep for it. */
    const LOG_PREFIX = "[ACEUIAppLoader]";

    /** The stock HUD toggles this class on <body> when the HUD is hidden. */
    const HUD_HIDDEN_CLASS = "hide-hud";

    /** The page the stock HUD layout store lives on; other pages never get one. */
    const HUD_PAGE = "hud.html";

    /** MouseEvent.button for the middle and the right button. The stock UI never reads it; DOOM's right-click "use" does. */
    const MIDDLE_BUTTON = 1;
    const RIGHT_BUTTON = 2;

    const PERCENT_SCALE = 100;

    /**
     * What tells this library from anything else a mod may put under the name `ACEUIAppLoader`
     * (a stand-in with only the calls its own app needs). The copy of the library our HUD page
     * loads reads it to decide whether the library is on the page already.
     */
    const BRAND = "dreasgrech/ACEUIAppLoader";

    /** How many of a stand-in's member names the log gets: enough to tell whose it is. */
    const STAND_IN_KEYS_MAX = 12;

    /**
     * What was under our name on `window` before this library ran, when it was not this library:
     * the names of its members (`[]` when it had none that can be listed), else null. Read
     * here, before the namespace is assigned over it at the foot of this file; the loader says
     * so in the log when it starts.
     */
    const standInBefore = function () {
        const before = window.ACEUIAppLoader;

        if (!before || (typeof before !== "object" && typeof before !== "function")) { return null; }

        // the library itself, of any release (a second load, which the page's copy is guarded against): not a stand-in
        if (before.BRAND === BRAND || (typeof before.VERSION === "string" && Boolean(before.loader) && typeof before.app === "function")) { return null; }

        try {
            return Object.keys(before).slice(0, STAND_IN_KEYS_MAX);
        } catch (ignore) { /* something that cannot be listed: it was there all the same */ }

        return [];
    };

    const standIn = standInBefore();

    const log = function (message) {
        console.log(LOG_PREFIX + " " + message);
    };

    /** Prefixed logger for apps: ACEUIAppLoader.logger("[PedalGraph]")("hello"). */
    const logger = function (prefix) {
        return function (message) {
            console.log(prefix + " " + message);
        };
    };

    const clamp = function (x, lo, hi) {
        if (x < lo) { return lo; }

        if (x > hi) { return hi; }

        return x;
    };

    /** Opening tag with a class and optional attributes, for building markup strings. */
    const el = function (tag, className, attrs) {
        let html = "<" + tag + " class=\"" + className + "\"";

        Object.keys(attrs || {}).forEach(function (name) {
            html += " " + name + "=\"" + attrs[name] + "\"";
        });

        return html + ">";
    };

    const close = function (tag) {
        return "</" + tag + ">";
    };

    const toArray = function (nodeList) {
        return Array.prototype.slice.call(nodeList);
    };

    const percentText = function (value) {
        return Math.round(value * PERCENT_SCALE) + "%";
    };

    /** What errorText says of a thrown value that cannot be printed. */
    const UNPRINTABLE_ERROR = "(an error that cannot be printed)";

    /**
     * What to print when something throws. `(e && e.message ? e.message : e)` was written
     * out in eight places across the library before this existed, and a caught error that
     * is not an Error at all (a string, a DOMException) still has to read sensibly.
     */
    const errorText = function (e) {
        // called inside catch blocks: a thrown value that cannot be printed must not throw again from there
        try {
            if (!e) { return String(e); }

            if (e.message) { return e.name ? e.name + ": " + e.message : String(e.message); }

            return String(e);
        } catch (ignore) { /* an object with no string form, a getter that throws */ }

        return UNPRINTABLE_ERROR;
    };

    /**
     * Run someone else's callback without letting it take the caller down: an app's
     * settings listener, a window's onClose, a drawer options pane. Returns what the
     * function returned, or undefined when it threw -- and says where in the log.
     */
    const safely = function (what, fn) {
        try {
            return fn();
        } catch (e) {
            log(what + " failed: " + errorText(e));
        }

        return undefined;
    };

    /**
     * Name a piece of work, so a profiler can say how long *that* took rather than only
     * how long the app took. A profiler fills `ACEUIAppLoader.profiler` with something
     * that has a `section(name, fn)`; with nothing there this is a property read and a
     * call through, which is what an app pays for being profilable when nobody is.
     *
     *     ACEUIAppLoader.section("render", function () { renderFrame(state, v, frac); });
     *
     * Sections nest: one inside another shows up as its child, which is what turns a flat
     * "this app costs 2 ms" into a tree of where the 2 ms went.
     */
    const section = function (name, fn) {
        const sink = ACEUIAppLoader.profiler;

        if (!sink || typeof sink.section !== "function") { return fn(); }

        return sink.section(name, fn);
    };

    /** True while the stock HUD is toggled off; apps keep recording but stop drawing. */
    const hudHidden = function () {
        return Boolean(document.body) && document.body.classList.contains(HUD_HIDDEN_CLASS);
    };

    /** File name of the current page, e.g. "hud.html". */
    const pageName = function () {
        return location.pathname.split("/").pop() || "";
    };

    /**
     * An event (a press or a release) of the middle or the right button. Anything else counts as the left one: what
     * the engine reports for the left button is unmeasured, and a press with no button field
     * at all must still drag and click as it always did.
     */
    const otherButton = function (e) {
        return Boolean(e) && (e.button === MIDDLE_BUTTON || e.button === RIGHT_BUTTON);
    };

    /** Walk up from `node` to `root` looking for an attribute; null when absent. */
    const closestWithAttribute = function (node, attribute, root) {
        let current = node;

        while (current && current !== root) {
            if (current.hasAttribute && current.hasAttribute(attribute)) { return current; }

            current = current.parentElement;
        }

        return null;
    };

    return {
        VERSION: VERSION,
        BRAND: BRAND,
        /** Member names of another mod's stand-in this library replaced on this page, else null. */
        standIn: standIn,
        LOG_PREFIX: LOG_PREFIX,
        HUD_HIDDEN_CLASS: HUD_HIDDEN_CLASS,
        HUD_PAGE: HUD_PAGE,
        RIGHT_BUTTON: RIGHT_BUTTON,
        page: pageName(),
        log: log,
        logger: logger,
        clamp: clamp,
        el: el,
        close: close,
        toArray: toArray,
        percentText: percentText,
        section: section,
        /**
         * The sink `section` above calls into, filled by a profiler while it is recording
         * and nulled when it stops. Not the profiler app: that is
         * `ACEUIAppLoader.shared.get("profiler")`, which is its panel. This is one method,
         * and apps never touch it directly.
         */
        profiler: null,
        errorText: errorText,
        safely: safely,
        hudHidden: hudHidden,
        otherButton: otherButton,
        closestWithAttribute: closestWithAttribute
    };
}());

window.ACEUIAppLoader = ACEUIAppLoader;

/*
 * And kept there: a mod's own small loader that assigns `window.ACEUIAppLoader` after this
 * library would hand every app that looks the loader up through `window` its own object
 * (Paddock 1.0.4 carries such a loader; it checks first, another may not). An assignment to
 * the name does nothing, and is said in the log the first time it is another object.
 *
 * A getter and a setter rather than a value that is not writable, which is what 0.29.1 had:
 * assigning to a property that is not writable THROWS in a strict script, and that includes
 * the harmless line `window.ACEUIAppLoader = window.ACEUIAppLoader || { ...a stub... }` an
 * app may carry for its own preview page. That line worked up to 0.29.0 and must go on
 * working (review, 2026-12-20). Still configurable, so nothing is taken from a page that has
 * a real reason to redefine the name.
 */
(function () {
    let said = false;

    try {
        Object.defineProperty(window, "ACEUIAppLoader", {
            get: function () { return ACEUIAppLoader; },
            set: function (other) {
                // not news: the loader itself, and a second copy of the library announcing itself (it takes
                // the name by redefining it a line later, so "did nothing" would not even be true)
                if (other === ACEUIAppLoader || said || (other && other.BRAND === ACEUIAppLoader.BRAND)) { return; }

                said = true;
                ACEUIAppLoader.log("a script assigned something else to window.ACEUIAppLoader; the loader keeps the name, so the assignment did nothing");
            },
            enumerable: true,
            configurable: true
        });
    } catch (ignore) { /* an engine that refuses: the assignment above stands */ }
}());
