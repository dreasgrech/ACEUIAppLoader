/**
 * ACEUIAppLoader.loader -- finds and loads the installed UI apps.
 *
 * Last of the library files appended to the stock `uiresources/js/cohtml.js`.
 *
 * Discovery. A page cannot list folders, but the game lists one folder for it: the
 * video settings presets in `Saved Games\ACE\Video\*.settingspreset`, on request
 * `SettingsRequestVideoPresetList`, answered through `SettingsResponseVideoPresetList`
 * with the file stems. Every app therefore ships an EMPTY marker file
 * `Video\ACEUIAppLoader-<name>.settingspreset` next to its folder
 * `mods\uiresources\ACEUIAppLoader\<name>\`; the player unzips both into
 * `Saved Games\ACE` and nothing has to be registered anywhere. The marker must stay
 * empty: the game deserialises each listed file first, and an empty file is a valid
 * default message. (Confirmed in game 2026-09-14.)
 *
 * The stock UI shows that same list in its video presets menu, so this file also
 * wraps `engine.on`: any stock handler for the response gets a copy of the answer
 * with our markers removed. Our own handler is flagged and sees the raw list.
 *
 * There is no other source of app names: without an engine (a plain browser) or
 * without an answer after two asks (PRESET_TIMEOUT_MS, then PRESET_RETRY_MS) the loader
 * logs why and loads no installed apps.
 *
 * Bundled apps. The loader also ships apps of its own -- its developer tools -- inside
 * its own package under `ACEUIAppLoaderBuiltIn/<name>/`, listed by
 * `ACEUIAppLoaderBuiltIn/apps.json` (written by tools/build_loader.py). They need no marker
 * and no install, so they are there even on the path where the preset list never answers.
 * The two roots must stay apart, because **loose files never beat packed files**: a
 * bundled app sitting at the loose path could never be overridden, and iterating on it
 * with tools/install_app.py would silently do nothing. Apart, the opposite holds and is
 * useful -- an installed app of the same name WINS over the bundled copy, which is how a
 * bundled app is worked on.
 *
 * Per app, `<root>/<name>/app.json` holds what cannot be inferred:
 *     { "version": "0.4.0", "styles": ["pedalgraph.css"], "scripts": ["pedalgraph.js"] }
 * Optional: "pages" (default ["hud.html"], "*" = every page), "title" (log prefix,
 * default the name), "root": false (do not create a root element), "developer": true
 * (a tool rather than something a player wants: the app drawer keeps it behind its
 * "developer apps" switch). The name is the folder's; a "name" key must match it if
 * present.
 *
 * Before an app's scripts run the loader creates its root, `<div id="<name>"
 * data-app="<name>">`, inside the HUD's positioning container (or <body> on
 * pages without one), so a script only has to attach to `#<name>`. While the
 * scripts run, `ACEUIAppLoader.app()` describes the app being loaded: name,
 * version, title, root, a prefixed logger and derived storage keys, so none of
 * that is repeated in the app's own source; `app("x").mount(attach)` calls
 * `attach(#x)` once the DOM has the root, so a script needs no boot code either.
 *
 * Never request a URL that could be a folder: the game's loose-file lookup only
 * checks existence and then dies opening it (crashed the game three times). Only
 * plain file names listed in an app.json are ever requested.
 *
 * Everything the loader logs starts with "[ACEUIAppLoader]" so the game log (and
 * tools/check_ingame_log.py) can follow it.
 */
ACEUIAppLoader.loader = (function () {

    /** Folder, relative to the page, that holds one folder per installed (loose) app. */
    const ROOT = "ACEUIAppLoader/";
    /** The same, for the apps bundled in the loader's own package; see the header. */
    const BUILTIN_ROOT = "ACEUIAppLoaderBuiltIn/";
    /** What lists them, since a page cannot list a folder: [{ name, version }]. */
    const BUILTIN_INDEX = "apps.json";
    const APP_FILE = "app.json";
    /** Fallback when an app.json lists no pages: only the HUD. */
    const DEFAULT_PAGES = ["hud.html"];
    /** The page the player looks at while driving: the one place a notice to them belongs. */
    const HUD_PAGE = DEFAULT_PAGES[0];
    /** An app.json page list containing this loads the app on every page. */
    const ANY_PAGE = "*";
    const HTTP_OK = 200;

    /** The game command that lists `Saved Games\ACE\Video\*.settingspreset`, and its answer. */
    const PRESET_REQUEST = "SettingsRequestVideoPresetList";
    const PRESET_RESPONSE = "SettingsResponseVideoPresetList";
    /** Marker file name: MARKER_PREFIX + app name + MARKER_EXT, zero bytes. */
    const MARKER_PREFIX = "ACEUIAppLoader-";
    const MARKER_EXT = ".settingspreset";
    /** After this long without an answer the question is asked once more... */
    const PRESET_TIMEOUT_MS = 1500;
    /** ...and given this long, before the loader decides nothing is installed. */
    const PRESET_RETRY_MS = 3000;
    const PRESET_ATTEMPTS = 2;
    /** What a folder that never lists usually means, said where the player will look. */
    const NO_ANSWER_HINT = "; a .settingspreset in Saved Games\\ACE\\Video that is not empty, or not a preset, stops the game listing that folder";
    /**
     * What an app may be called, so what a marker's stem may be after the prefix: the
     * rule tools/install_app.py applies, and a test keeps the two equal. It matters here
     * because the name becomes a URL. A `#` in it would cut the request off at the folder
     * above, and asking for a folder is the one request that kills the game.
     */
    const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
    /** Property set on our own response handler so the engine.on wrapper leaves it alone. */
    const OWN_HANDLER = "aceuiapploaderRaw";

    /** Where app roots go: the stock HUD's positioning container, else the body. */
    const CONTAINER_SELECTOR = ".absolutecenter";
    /** Attribute on a loader-created root naming its app. */
    const APP_ATTR = "data-app";
    /** Set on a root once `mount` has attached an app to it, so a second mount is a no-op. */
    const MOUNTED_ATTR = "data-mounted";
    /** What `app()` reports for an app the loader did not load (preview pages). */
    const DEV_VERSION = "dev";
    /** The notice shown on the HUD when the package was built for another game build. */
    const NOTICE_ATTR = "data-ace-notice";
    const NOTICE_Z_INDEX = "9500";
    /** How often, and for how long, to look for the game's version before the check is dropped. */
    const GAME_VERSION_POLL_MS = 250;
    const GAME_VERSION_WAIT_MS = 15000;
    /**
     * The game's full build is "0.9.1+release.6" (the exe, the log, our stamp), but what it
     * publishes to the UI on ModelUIState.game_version is the release alone: "0.9.1"
     * (seen in game 2026-09-18, when the notice fired on a matching build). So the two are
     * compared on the part before this separator. A hotfix that changes only the build
     * number cannot be told apart from inside the page.
     */
    const VERSION_BUILD_SEPARATOR = "+";
    /** Derived identifiers: storage keys "ace<name>.<suffix>", HUD layout id "hud_<name>". */
    const KEY_PREFIX = "ace";
    const HUD_ID_PREFIX = "hud_";
    const POSITION_SUFFIX = "pos";
    /** Between app name and suffix in a remembered value's HUD id: `hud_doom.open`. */
    const REMEMBER_SEPARATOR = ".";
    /** Panel scale: one font-size in rem on a root whose insides are sized in em. */
    const SCALE_KEY = "scale";
    const SCALE_DEFAULT = 1;
    const SCALE_MIN = 0.6;
    const SCALE_MAX = 2;
    const SCALE_STEP = 0.1;
    const SCALE_DIGITS = 2;

    const log = ACEUIAppLoader.log;

    const state = {
        apps: [],           // { name, info, status, base, builtin }, and `pack` for one a pack brought
        packs: [],          // { name, title, apps, listed }: the packs looked into on this page
        // how long the apps took to load on this page (2026-12-27: 25 apps took 5.2 s on the HUD, one after another)
        timing: { started: 0, ms: 0, frames: 0, longest: 0, last: 0, counting: false, apps: [] },
        // the experiment of adding every app's scripts to the page at once (see planTogether): its plan while it runs, else null
        together: null,
        appTexts: Object.create(null),      // app.json texts the plan asked for itself (a pack's members), by address
        earlyStyles: Object.create(null),   // stylesheets the plan put on the page ahead of an app's turn: the link, by address
        styleAgain: [],                     // of those, the ones added once more at their app's turn to keep their order (addStylesheet)
        memberMemo: Object.create(null),    // what a pack lists, worked out by the plan, so it is said in the log once
        current: null,      // the entry whose scripts are running right now
        source: "",         // "presets" (the game answered) | "none" (no engine or no answer)
        filtering: false,   // engine.on wrapped, stock handlers never see markers
        done: false,        // every app for this page has been processed
        watchingErrors: false,  // listening for the page's script errors (see onScriptError)
        readyCallbacks: []
    };

    const engineAvailable = function () {
        return typeof window.engine === "object" && window.engine !== null
            && typeof engine.on === "function" && typeof engine.trigger === "function";
    };

    /** The untouched engine.on, captured before it is wrapped; null in a plain browser. */
    const rawOn = engineAvailable() ? engine.on : null;

    /** Anything with our prefix is ours and is hidden from the stock UI, even if malformed. */
    const hasPrefix = function (name) {
        return typeof name === "string" && name.indexOf(MARKER_PREFIX) === 0;
    };

    /** A usable marker: our prefix followed by an app name. */
    const isMarker = function (name) {
        return hasPrefix(name) && name.length > MARKER_PREFIX.length;
    };

    /** A name an app may have; see NAME_RE. */
    const isAppName = function (name) {
        return typeof name === "string" && NAME_RE.test(name);
    };

    /** App names from a preset list answer: markers only, prefix removed, well-formed, sorted. */
    const markerNames = function (filenames) {
        return (Array.isArray(filenames) ? filenames : []).filter(isMarker).map(function (name) {
            return name.slice(MARKER_PREFIX.length);
        }).filter(function (name) {
            if (isAppName(name)) { return true; }

            log("app \"" + name + "\" ignored: a name is letters, digits, _ . - and nothing else");

            return false;
        }).sort();
    };

    /** A copy of a preset list answer without our markers (what the stock UI gets). */
    const withoutMarkers = function (response) {
        const copy = {};

        if (!response || !Array.isArray(response.filenames)) { return response; }

        Object.keys(response).forEach(function (key) { copy[key] = response[key]; });
        copy.filenames = response.filenames.filter(function (name) { return !hasPrefix(name); });

        return copy;
    };

    /** Wrap engine.on so stock handlers for the preset list never see markers. */
    const hideMarkersFromStock = function () {
        const wrapped = function (name, callback, context) {
            const filtering = function (response) {
                return callback.call(context || engine, withoutMarkers(response));
            };

            if (name !== PRESET_RESPONSE || typeof callback !== "function" || callback[OWN_HANDLER]) {
                return rawOn.call(engine, name, callback, context);
            }

            return rawOn.call(engine, name, filtering, context);
        };

        if (!rawOn) { return false; }

        engine.on = wrapped;

        return engine.on === wrapped;
    };

    /**
     * How long one file of an app (its app.json, a script) may take to answer. Apps load one
     * after another, and `ready` -- which the app drawer is built on -- fires after the last:
     * a request that neither loads nor fails would hold up every app after it and the drawer
     * with them, for the life of the page. Files come from the game's own packages and answer
     * in milliseconds; this is far beyond any real load, so it only ever ends a hang.
     */
    const LOAD_TIMEOUT_MS = 15000;
    const MS_PER_S = 1000;
    /**
     * The wait is counted in steps of this length, not set as one timer. A page that stands
     * still (a loading screen, the game without focus) fires every timer that came due
     * meanwhile the moment it moves again, and it may do that before it hands over the answers
     * that were waiting just as long: one timer for the whole wait would then give up on files
     * that had arrived. Counted in steps, a standstill of any length uses up one step, and the
     * answers get their turn before the next. After the last step there is one short look more
     * (LOAD_LAST_LOOK_MS) before giving up, so a standstill that began during the last step is
     * covered as well, and so is a caller's own wait that is a single step long.
     *
     * This rests on the engine handing over waiting answers before a timer that was set again
     * after them; that is how timers and events are ordered everywhere, but it has not been
     * measured in the game (a standstill cannot be made to order there).
     */
    const LOAD_STEP_MS = 1000;
    const LOAD_LAST_LOOK_MS = 100;

    /**
     * `onDone(answer)` once: with what the request gave, or with `late` when it has not answered
     * within `timeoutMs` (logged; an answer that still comes is then ignored). Returns the
     * function the request's own events call.
     */
    const answerOnce = function (url, timeoutMs, late, onDone) {
        // a wait that is no length of time (none given, zero, not a number, without end) is the default one
        const wait = timeoutMs > 0 && isFinite(timeoutMs) ? timeoutMs : LOAD_TIMEOUT_MS;
        const steps = Math.max(1, Math.ceil(wait / LOAD_STEP_MS));
        const stepMs = wait / steps;
        let left = steps;
        let lastLook = false;
        let settled = false;
        let timer = 0;
        const finish = function (answer) {
            if (settled) { return; }

            settled = true;
            window.clearTimeout(timer);
            onDone(answer);
        };
        const step = function () {
            if (settled) { return; }

            left -= 1;

            if (left > 0) {
                timer = window.setTimeout(step, stepMs);

                return;
            }

            if (!lastLook) {
                lastLook = true;
                timer = window.setTimeout(step, LOAD_LAST_LOOK_MS);

                return;
            }

            log("no answer for " + url + " after " + Math.round(wait / MS_PER_S) + " s: going on without it");
            finish(late);
        };

        timer = window.setTimeout(step, stepMs);

        return finish;
    };

    /** GET a text resource relative to the page; onDone(text|null). Missing, or no answer in time => null. */
    const fetchText = function (url, onDone, timeoutMs) {
        const xhr = new XMLHttpRequest();
        const finish = answerOnce(url, timeoutMs, null, onDone);

        xhr.open("GET", url);
        xhr.onload = function () {
            const ok = xhr.status === HTTP_OK || (xhr.status === 0 && xhr.responseText);

            finish(ok ? xhr.responseText : null);
        };
        xhr.onerror = function () { finish(null); };
        xhr.send();
    };

    const parseJson = function (text, what) {
        try {
            return JSON.parse(text);
        } catch (ignore) { /* reported below */ }

        log(what + ": invalid JSON");

        return null;
    };

    /**
     * The apps bundled in the loader's own package, from the index the build writes.
     * `onFound([{ name, version }])` always runs: no index at all -- an older package, or
     * any page that is not served from one -- simply means no bundled apps.
     */
    const bundled = function (onFound) {
        fetchText(BUILTIN_ROOT + BUILTIN_INDEX, function (text) {
            const info = text === null ? null : parseJson(text, BUILTIN_ROOT + BUILTIN_INDEX);
            const apps = info ? listOf(info.apps) : [];

            onFound(apps.filter(function (entry) {
                return Boolean(entry) && typeof entry.name === "string" && entry.name.length > 0;
            }));
        });
    };

    /**
     * Find the installed app names by asking the game for the video preset list.
     * onFound(names, source) is called exactly once; source is "presets" or "none".
     *
     * The first silence is not the end. The stock UI asks for the same list on its video
     * settings page and, when its answer arrives, clears EVERY handler for it
     * (`engine.off(name)` with no callback, components.js `MessageHandler.onResponse`),
     * ours included; and a busy engine can simply be late -- one session's log has the
     * timeout firing on the pit-lane page. So after PRESET_TIMEOUT_MS the handler is
     * registered again and the question asked once more, with a longer window, before
     * the loader decides there is nothing installed.
     */
    const discover = function (onFound) {
        let settled = false;
        let handle = null;
        let attempt = 0;
        const finish = function (names, source) {
            if (settled) { return; }

            settled = true;
            if (handle && typeof handle.clear === "function") { handle.clear(); }
            onFound(names, source);
        };
        // Only about the installed apps: the apps bundled in the package are found without
        // the game's help, so "no answer" no longer means nothing runs. Whether anything
        // does is decided once both sources are in, in start().
        const nothing = function (reason, hint) {
            log(reason + "; no installed apps" + (hint || ""));
            finish([], "none");
        };
        const onAnswer = function (response) {
            finish(markerNames(response ? response.filenames : null), "presets");
        };
        const listen = function () {
            if (handle && typeof handle.clear === "function") { handle.clear(); }

            handle = rawOn.call(engine, PRESET_RESPONSE, onAnswer);
        };
        const send = function () {
            if (settled) { return; }

            engine.trigger("OnUICommand", PRESET_REQUEST, { __Type: PRESET_REQUEST, version: 0 });
        };
        const ask = function () {
            const waitMs = attempt === 0 ? PRESET_TIMEOUT_MS : PRESET_RETRY_MS;

            attempt += 1;
            listen();
            window.setTimeout(function () {
                if (settled) { return; }

                if (attempt < PRESET_ATTEMPTS) {
                    log("no preset list answer in " + waitMs + " ms; asking again");
                    ask();

                    return;
                }

                nothing("no preset list answer in " + waitMs + " ms (attempt " + attempt + " of " + PRESET_ATTEMPTS + ")", NO_ANSWER_HINT);
            }, waitMs);

            if (engine.whenReady && typeof engine.whenReady.then === "function") {
                engine.whenReady.then(send);
            } else {
                send();
            }
        };

        if (!rawOn) {
            nothing("no engine on this page");

            return;
        }

        onAnswer[OWN_HANDLER] = true;
        ask();
    };

    /**
     * Whether a style that is not one of the plan's own stands behind this stylesheet, which the
     * plan put ahead: an EARLIER app added it to the page while it started. One after another it
     * would stand before this app's stylesheet, and of two rules of the same weight the later
     * wins: the order is part of what the page looks like.
     */
    const overtaken = function (link) {
        try {
            // In the head only, where the stylesheets are: a style in the body follows every one of them whichever way
            // the apps were loaded. By tag and not by a selector on rel, which is set as a property here.
            const all = Array.prototype.filter.call(document.head.children, function (node) {
                return node.tagName === "STYLE" || (node.tagName === "LINK" && String(node.rel).toLowerCase() === "stylesheet");
            });
            const at = all.indexOf(link);

            return at >= 0 && all.slice(at + 1).some(function (node) { return !node.hasAttribute(EARLY_ATTR); });
        } catch (e) {
            return false;
        }
    };
    /** Stylesheets the plan put ahead for an app that did not load after all: off the page again, as if never added. */
    const dropUnusedStyles = function () {
        Object.keys(state.earlyStyles).forEach(function (url) {
            const link = state.earlyStyles[url];

            delete state.earlyStyles[url];

            if (link && link.parentNode) { link.parentNode.removeChild(link); }
        });

        if (state.styleAgain.length) {
            log("[styles] added a second time at their app's turn, behind a style an earlier app added while starting (the order one after another has): " + state.styleAgain.join(", "));
            state.styleAgain = [];
        }
    };

    const addStylesheet = function (url) {
        const early = state.earlyStyles[url];
        const link = document.createElement("link");

        // Put on the page already by the experiment's plan (earlyStyles), ahead of the scripts: not a second time.
        // Unless an earlier app has added a style of its own since: then once more, here, where one after another has
        // it. The one put ahead stays until this one has arrived (the app is never without its styles) and then goes.
        if (early) {
            const behind = overtaken(early);

            delete state.earlyStyles[url];
            // its app's from here on, whichever of the two happens: not one the end of loading or a later app counts as put ahead
            early.removeAttribute(EARLY_ATTR);

            if (!behind) { return; }

            state.styleAgain.push(String(url).split("/").slice(-2).join("/"));
            // A moment after it says it has arrived, not at once: in the game a stylesheet's rules are not yet at work when
            // its link says so (Capabilities Probe, 2026-12-29: at work a frame later, in three runs of three)
            link.onload = function () {
                window.setTimeout(function () {
                    if (early.parentNode) { early.parentNode.removeChild(early); }
                }, EARLY_KEEP_MS);
            };
        }

        link.rel = "stylesheet";
        link.type = "text/css";
        link.href = url;
        document.head.appendChild(link);
    };

    /** What became of a script: its load event came, its error event came, or neither did in time. */
    const SCRIPT_LOADED = "loaded";
    const SCRIPT_FAILED = "failed";
    const SCRIPT_SILENT = "silent";

    /**
     * Append a classic script and wait for it, so an app's files run in app.json order.
     * `onDone(false)` when it fails, or has not answered within `timeoutMs` (LOAD_TIMEOUT_MS
     * when not given): the apps after it are not held up by it.
     */
    const addScript = function (url, onDone, timeoutMs) {
        watchScript(url, function (answer) { onDone(answer === SCRIPT_LOADED); }, timeoutMs);
    };

    /** addScript, saying which of the three it was: `onAnswer(SCRIPT_LOADED | SCRIPT_FAILED | SCRIPT_SILENT)`. */
    const watchScript = function (url, onAnswer, timeoutMs, ofAnApp) {
        // only for an app's own scripts in their turn (loadScripts): `addScript` is anyone's, and adds as it always did
        const plan = ofAnApp === true ? state.together : null;
        const queued = plan ? plan.queue[url] : null;

        // the experiment (planTogether): the script is on the page already
        if (queued && !queued.taken) {
            queued.taken = true;
            queued.finish = answerOnce(url, timeoutMs, SCRIPT_SILENT, function (answer) {
                // with no load event for one, nothing says where the scripts after it are: the apps after it may be credited wrongly
                if (answer === SCRIPT_SILENT) { tripTogether("no load event for " + url); }

                onAnswer(answer);
            });

            if (queued.answer) { queued.finish(queued.answer); }

            return;
        }

        if (plan && plan.left > 0) { tripTogether("a script that was not planned was asked for (" + url + ") while planned ones are still to run"); }

        const script = document.createElement("script");
        const finish = answerOnce(url, timeoutMs, SCRIPT_SILENT, onAnswer);

        script.src = url;
        script.onload = function () { finish(SCRIPT_LOADED); };
        script.onerror = function () { finish(SCRIPT_FAILED); };
        document.body.appendChild(script);
    };

    // ---- the experiment: every app's scripts added to the page at once -------------------

    /**
     * OFF unless asked for (`setTogether(true)`), and then only an experiment (2026-12-27).
     *
     * Each script the loader adds is handed over with a frame of the page, and the HUD draws a
     * frame every 130 to 500 ms while a session loads: 36 scripts took 5 s (in game, three
     * sessions). Scripts added together arrive in one frame, in the order they were added, each
     * one's load event before the next runs, each seeing its own address, whatever their sizes
     * and with one among them throwing or refused (Capabilities Probe, three rows, same day).
     *
     * So only the adding is brought forward. Everything else is done as it always was, in the
     * same order, by the same code, at the same moments: an app's turn (its entry, stylesheets,
     * root, the log lines, whose script is running) still begins in the load event of the script
     * before it, which is before its own first script runs. For that the plan has to know, before
     * anything is added, exactly which scripts will be asked for:
     *   - every app.json is read first, a pack's members too (kept, so the turn does not wait)
     *   - an app is planned by the same rules its turn applies (plannedScripts); should the two
     *     ever disagree, that is said and the experiment switches itself off
     *   - every script is asked for as text first: if one cannot be read, or one is listed twice, or
     *     what will load changed meanwhile, nothing is added and the page loads as it always did
     *
     * A script cannot be taken back once it is added, so there is no falling back half way.
     * What is watched for instead (tripTogether): a load event out of turn or before the app's
     * turn, a script with no load event or that fails after it was read, a script asked for that
     * was not planned, one that was added and never asked for. Any of them is logged and switches the experiment off from
     * the next page on.
     */
    /** Marks a stylesheet the experiment's plan put on the page ahead of the scripts (earlyStyles). */
    const EARLY_ATTR = "data-ace-early";

    /** How long after the last stylesheet said it arrived the scripts are added: by then its rules are at work. */
    const STYLES_SETTLE_MS = 30;

    /** How long a stylesheet put ahead is kept once the one added in its place has said it arrived. */
    const EARLY_KEEP_MS = 150;

    /** How long the scripts wait for the apps' stylesheets, put on the page ahead of them, before they are added all the same. */
    const STYLES_WAIT_MS = 400;

    const tripTogether = function (reason) {
        const plan = state.together;

        if (!plan || plan.tripped) { return; }

        plan.tripped = true;
        log("[together] out of step: " + reason + ". Apps load one after another again from the next page on");
        ACEUIAppLoader.safely("[together] switching off", function () { setTogether(false, reason); });
    };

    /** A slot's text when it has it, without taking the turn's place in the queue for it. */
    const whenSlot = function (slot, onText) {
        if (slot.done) { onText(slot.text); return; }

        const before = slot.waiting;

        slot.waiting = function (text) {
            if (before) { before(text); }

            onText(text);
        };
    };

    const quietJson = function (text) {
        try {
            return text === null ? null : JSON.parse(text);
        } catch (ignore) { /* said when its turn comes */ }

        return null;
    };

    /** The scripts an app's turn will ask for, by the rules of loadApp: their addresses in order (none, for an app without any), or null when it will not load. */
    const plannedScripts = function (item, info) {
        if (!info || isPack(info)) { return null; }

        const styles = listOf(info.styles);
        const scripts = listOf(info.scripts);

        // Whether it is switched off is asked as its turn asks it: with its entry in the list. The drawer reads from the
        // entry that an app is a developer tool, which are off with the developer switch; without the entry a tool that
        // is off was planned, added and run (caught by the pack test on a menu page, the day this was written)
        const stub = { name: item.name, info: info, status: "pending" };
        let skipped = false;

        state.apps.push(stub);

        try {
            skipped = skippedHere(item.name);
        } finally {
            state.apps.splice(state.apps.indexOf(stub), 1);
        }

        if (!styles.concat(scripts).every(isFileName) || (info.name && info.name !== item.name) || !wantsPage(info) || skipped
            || (info.root !== false && idTaken(item.name))) { return null; }

        return scripts.map(function (file) { return item.root + item.name + "/" + file; });
    };

    /**
     * Read everything, decide, ask for every script as text, add the ones that are there: then
     * `go()`, which is the loading as it always was. `wanted` and `slots` are loadApps' own and
     * are not changed.
     */
    const planTogether = function (wanted, slots, go) {
        const started = Date.now();
        const plan = { queue: Object.create(null), order: [], next: 0, left: 0, names: Object.create(null), tripped: false };
        const list = wanted.map(function (item, index) { return { name: item.name, root: item.root, pack: item.pack || "", text: null, slot: slots[index] }; });
        let gone = false;
        // without the experiment, as it always was: nothing has been added, so this is free. Once, whoever calls
        const plain = function (why, off) {
            if (gone) { return; }

            gone = true;
            log("[together] not used on this page: " + why);

            if (off) { ACEUIAppLoader.safely("[together] switching off", function () { setTogether(false, why); }); }

            go();
        };
        // every step of the plan runs in the answer to a request: a throw there would leave the page with no apps at all
        const guarded = function (what, fn) {
            return function (a, b2) {
                try {
                    fn(a, b2);
                } catch (e) {
                    plain("planning (" + what + ") threw: " + ACEUIAppLoader.errorText(e), true);
                }
            };
        };
        const decided = function () {
            return list.map(function (item) {
                const info = quietJson(item.text);
                const urls = plannedScripts(item, info);

                // an app with a stylesheet and no script is in the plan too: the stylesheets keep the order the apps have,
                // which is the order a rule of a later app wins over an earlier one's
                return { name: item.name, urls: urls || [], loads: urls !== null, styles: urls ? listOf(info.styles).map(function (file) { return item.root + item.name + "/" + file; }) : [] };
            }).filter(function (app) { return app.loads; });
        };
        /**
         * The apps' stylesheets go on the page first, and the scripts wait for them (a moment at most).
         * One after another, an app's stylesheet is asked for a frame before its script runs and is there
         * when the app draws. Added together, the script ran in the very frame its stylesheet was asked
         * for: the app drew without its styles for a few frames. On a menu the Dev Console, drawn without
         * them, took room beside the game's page and pushed it 94 px to the left for five frames (player's
         * recording, 2026-12-28: "the screens shift back and forth").
         */
        const styled = { left: 0, at: 0, then: null, count: 0, failed: 0, said: "" };
        const stylesIn = function (waitedEnough) {
            if (styled.then && (styled.left <= 0 || waitedEnough === true)) {
                const then = styled.then;

                styled.then = null;
                styled.said = !styled.count ? "" : "; " + styled.count + " stylesheet(s) put ahead of them, "
                    + (styled.left <= 0 ? "all in after " + (Date.now() - styled.at) + " ms" : styled.left + " not in after " + (Date.now() - styled.at) + " ms: not waited for")
                    + (styled.failed ? " (" + styled.failed + " could not be read)" : "");

                // A moment more when there was a stylesheet to wait for: in the game its rules are at work a frame AFTER
                // its link says it has arrived (Capabilities Probe, 2026-12-29), and a script must not run before that
                if (styled.count) { window.setTimeout(then, STYLES_SETTLE_MS); } else { then(); }
            }
        };
        const earlyStyles = function (apps) {
            styled.at = Date.now();
            apps.forEach(function (app) {
                app.styles.forEach(function (url) {
                    if (state.earlyStyles[url]) { return; }

                    const link = document.createElement("link");
                    let settled = false;
                    const settle = function (failed) {
                        if (settled) { return; }

                        settled = true;
                        styled.left -= 1;
                        styled.failed += failed ? 1 : 0;
                        stylesIn();
                    };

                    state.earlyStyles[url] = link;
                    styled.left += 1;
                    styled.count += 1;
                    link.rel = "stylesheet";
                    link.type = "text/css";
                    link.setAttribute(EARLY_ATTR, "");
                    link.onload = function () { settle(false); };
                    link.onerror = function () { settle(true); };
                    link.href = url;
                    document.head.appendChild(link);
                });
            });
        };
        const whenStyled = function (then) {
            styled.then = guarded("adding the scripts", then);
            // an engine that tells nobody when a stylesheet has arrived: the scripts are not held up for long
            // (told so, not left to read the clock again: a clock that stepped back would hold the scripts, and the page's apps, for good)
            window.setTimeout(function () { stylesIn(true); }, STYLES_WAIT_MS);
            stylesIn();
        };
        const add = function (apps) {
            // Decided again at the last moment, and only added when nothing changed meanwhile: the scripts were read as
            // text in between, which took a frame or more, and a switch that arrived in that time (the game's storage
            // filling on a menu page) decides an app's turn differently from the plan
            const now = decided();
            const same = now.length === apps.length && now.every(function (app, index) {
                return app.name === apps[index].name && app.urls.join("|") === apps[index].urls.join("|");
            });

            if (!same) { plain("what will load changed while the scripts were being read", false); return; }

            apps.forEach(function (app) {
                if (app.urls.length) { plan.names[nameKey(app.name)] = true; }

                app.urls.forEach(function (url) {
                    plan.queue[url] = { answer: null, taken: false, finish: null };
                    plan.order.push(url);
                    plan.left += 1;
                });
            });
            // A few at a time, not all in one go: added all at once the scripts and each app's own start fell into one
            // frame of half a second (in game, 2026-12-28: the longest wait for a frame after loading 460 to 509 ms, against
            // 64 to 78 ms loaded one after another). The next few are added in the load event of the last of the few before.
            const size = togetherGroup();
            let added = 0;
            const some = function () {
                const upTo = Math.min(plan.order.length, added + (size > 0 ? size : plan.order.length));

                for (let at = added; at < upTo; at += 1) { one(plan.order[at], at); }

                added = upTo;
            };
            const one = function (url, at) {
                const queued = plan.queue[url];
                const script = document.createElement("script");

                // in a browser this is what keeps scripts added together in the order they were added
                script.async = false;
                script.src = url;
                script.onload = function () {
                    plan.left -= 1;

                    if (at !== plan.next) { tripTogether("the load event of " + url + " came out of turn (place " + (at + 1) + ", expected " + (plan.next + 1) + ")"); }

                    // its app's turn asks for it before it can run: a load event nobody is waiting for is a script that ran ahead
                    if (!queued.taken) { tripTogether(url + " ran before its app's turn"); }

                    plan.next = at + 1;
                    queued.answer = SCRIPT_LOADED;

                    if (queued.finish) { queued.finish(SCRIPT_LOADED); }

                    // after its app's turn has gone on (and is waiting for the next script): the next few
                    if (at + 1 === added && added < plan.order.length) { some(); }
                };
                script.onerror = function () {
                    // it was there a moment ago: whatever this is, the scripts after it of its app run all the same, under the next app's turn
                    tripTogether(url + " did not load although it was there when it was read");
                    plan.left -= 1;
                    plan.next = at + 1;
                    queued.answer = SCRIPT_FAILED;

                    if (queued.finish) { queued.finish(SCRIPT_FAILED); }

                    if (at + 1 === added && added < plan.order.length) { some(); }
                };
                document.body.appendChild(script);
            };

            some();
            state.together = plan;
            state.timing.planned = Date.now() - started;
            log("[together] " + plan.order.length + " script(s) of " + Object.keys(plan.names).length + " app(s) added " + (added < plan.order.length ? size + " at a time" : "at once")
                + ", planned in " + state.timing.planned + " ms" + styled.said);
            gone = true;
            go();
        };
        const prefetch = function (apps) {
            const all = [];
            const seen = Object.create(null);
            let twice = "";
            let left = 0;

            apps.forEach(function (app) {
                app.urls.forEach(function (url) {
                    if (seen[url]) { twice = url; }

                    seen[url] = true;
                    all.push(url);
                });
            });
            left = all.length;

            if (!left) { plain("no app with a script", false); return; }

            // one file listed twice: the two could not be told apart by their address
            if (twice) { plain(twice + " is listed twice", false); return; }

            earlyStyles(apps);

            let missing = "";

            all.forEach(function (url) {
                fetchText(url, guarded("reading the scripts", function (text) {
                    if (text === null && !missing) { missing = url; }

                    left -= 1;

                    if (left > 0) { return; }

                    // An app with a file that is not there fails in a way of its own (the files after it are not run), and
                    // a file read as empty cannot be told from one that is not there: both are left to the loading as it was
                    if (missing) { plain(missing + " could not be read", false); return; }

                    whenStyled(function () { add(apps); });
                }));
            });
        };
        const decide = guarded("deciding", function () { prefetch(decided()); });
        // a pack's members come into the list after the pack, as loadApps puts them there
        const expand = guarded("the packs", function (index) {
            if (index >= list.length) { decide(); return; }

            const item = list[index];
            const info = quietJson(item.text);

            if (!isPack(info) || item.pack || (info.name && info.name !== item.name)) { expand(index + 1); return; }

            const known = Object.create(null);

            list.forEach(function (other) { known[nameKey(other.name)] = true; });

            const members = packMembers(item.name, info, true);
            const fresh = members.filter(function (member) { return !known[nameKey(member)]; }).map(function (member) {
                return { name: member, root: item.root, pack: item.name, text: null, slot: null };
            });
            let left = fresh.length;

            Array.prototype.splice.apply(list, [index + 1, 0].concat(fresh));

            if (!left) { expand(index + 1); return; }

            fresh.forEach(function (member) {
                const url = member.root + member.name + "/" + APP_FILE;

                fetchText(url, function (text) {
                    member.text = text;
                    state.appTexts[url] = { text: text };
                    left -= 1;

                    if (left === 0) { expand(index + 1); }
                });
            });
        });
        let waiting = list.length;

        if (!waiting) { go(); return; }

        list.forEach(function (item) {
            whenSlot(item.slot, function (text) {
                item.text = text;
                waiting -= 1;

                if (waiting === 0) { expand(0); }
            });
        });
    };

    /** An app.json list field: the array itself, or empty when absent (optional keys). */
    const listOf = function (value) {
        return Array.isArray(value) ? value : [];
    };

    /** A file entry an app.json may list: a plain relative file name with an extension, never a folder. */
    const isFileName = function (file) {
        return typeof file === "string" && file.indexOf("/") < 0 && file.indexOf("\\") < 0
            && file !== "." && file !== ".." && file.indexOf(".") > 0 && file.lastIndexOf(".") < file.length - 1;
    };

    /**
     * An app's scripts, one after another in the order given: `onDone(ok, silent)`.
     *
     * A script whose file is missing or broken ends the app there, `ok` false, as it always
     * did. One that gives neither a load nor an error event in time is another matter: its
     * script may have run all the same (another mod's author reports load events going missing
     * in this engine; none did in 516 app loads here, 2026-12-19), so the scripts after it are
     * still loaded and `silent` says it happened. Whether the app then counts as loaded is
     * for the caller, who can see whether it registered (statusAfter).
     */
    const loadScripts = function (base, files, index, onDone, timeoutMs, wasSilent) {
        if (index >= files.length) { onDone(true, wasSilent === true); return; }

        watchScript(base + files[index], function (answer) {
            if (answer === SCRIPT_FAILED) { log("failed to load " + base + files[index]); onDone(false, wasSilent === true); return; }

            loadScripts(base, files, index + 1, onDone, timeoutMs, wasSilent === true || answer === SCRIPT_SILENT);
        }, timeoutMs, true);
    };

    /**
     * What an app's entry reads once its scripts have been through: "loaded" or "failed". With a
     * script that never answered, the app is loaded only when it has registered its start
     * through `mount` (its code ran); without that there is nothing to show it did.
     */
    const statusAfter = function (entry, ok, silent) {
        if (!ok) { return "failed"; }

        if (silent && typeof entry.attach !== "function") { return "failed"; }

        // a script of its own was refused whole by the engine, and nothing of the app ever spoke to the loader: it did not start
        if (entry.error && refused(entry.error) && !started(entry)) { return "failed"; }

        return "loaded";
    };

    // ---- a script that stopped with an error ---------------------------------------------

    /**
     * Every app's script runs in the same page. One that declares a name at the top of its
     * file that the page already has (two apps with `const me`) is refused whole by the
     * engine: nothing of it runs, and its load event comes all the same, so the app counted
     * as loaded and showed nothing, with nothing said (wiki review, 2026-12-25).
     *
     * The engine does tell the page: an `error` event on the window with the message, the
     * script's own address and the line, for a script that is refused and for one that throws
     * as it runs (in game, 2026-12-25, Capabilities Probe "a script that stops with an error").
     * The address says whose script it was.
     *
     * Only while an app's scripts are being added, and only the first for each app: an error an
     * app throws later, while it is running, is the app's own business as it always was.
     *
     * What it changes is narrow. The error is always said in the log. The app counts as failed
     * only when the engine refused the script whole (a name declared twice, or any other
     * SyntaxError: nothing of such a script runs) AND nothing of the app had spoken to the
     * loader (asked for its handle, or registered its start: another of its scripts ran). A
     * script that throws as it runs has run in part, and its app may be working: it stays
     * loaded, as it always did, whatever it had or had not asked the loader (review, 2026-12-25:
     * a plain script that builds its UI and then throws once was a working app before).
     */
    const DECLARED_TWICE = new RegExp("Identifier '([^']+)' has already been declared");
    const PROBLEM_TWICE_START = "did not start: another script on the page already uses the name \"";
    const PROBLEM_TWICE_END = "\"";
    const PROBLEM_STOPPED = "did not start: its script has an error the game could not run";
    const SYNTAX_ERROR = "SyntaxError";
    const WRAP_HINT = ": wrap the app's script in (function () { ... }()); so that its names are its own";

    /** Whether the engine refused the script whole, so that nothing of it ran: a name declared twice, or any other error of syntax. */
    const refused = function (error) {
        return Boolean(error.declared) || error.message.indexOf(SYNTAX_ERROR) >= 0;
    };

    /** Whether anything of an app spoke to the loader while its scripts were added. */
    const started = function (entry) {
        return typeof entry.attach === "function" || entry.asked === true;
    };

    /** The app whose folder a script's address lies in, or null: `ACEUIAppLoader/<name>/` after a slash, or at the very start. */
    const entryOfScript = function (file) {
        const address = String(file || "");

        if (!address) { return null; }

        return state.apps.filter(function (entry) {
            // (the list is the apps' to read, and so to spoil: an entry that is not one is passed over)
            if (!entry || typeof entry.base !== "string" || !entry.base) { return false; }

            const at = address.indexOf(entry.base);

            return at === 0 || (at > 0 && address.charAt(at - 1) === "/");
        })[0] || null;
    };

    /** What a player is told on the app's row, for the error that stopped it. */
    const problemOf = function (error) {
        return error.declared ? PROBLEM_TWICE_START + error.declared + PROBLEM_TWICE_END : PROBLEM_STOPPED;
    };

    const onScriptError = function (e) {
        const entry = e ? entryOfScript(e.filename) : null;

        // not an app's script, or an app that is past loading: nothing of the loader's
        if (!entry || entry.status !== "pending" || entry.error) { return; }

        // one line of it: the text is the app's own, and the log is read by line
        const message = String(e.message || (e.error && e.error.message) || "an error").replace(/\s+/g, " ");
        const twice = DECLARED_TWICE.exec(message);
        const file = String(e.filename);

        entry.error = { message: message, file: file, line: typeof e.lineno === "number" ? e.lineno : 0, declared: twice ? twice[1] : "" };
        log("app " + entry.name + ": " + file.slice(file.lastIndexOf("/") + 1) + (entry.error.line ? ":" + entry.error.line : "") + " stopped with an error: " + message
            + (twice ? ". Another script on this page already declares \"" + twice[1] + "\"" + WRAP_HINT : ""));
    };

    /** Listen for the page's script errors, once. Safe to call again. */
    const watchScriptErrors = function () {
        if (state.watchingErrors) { return; }

        state.watchingErrors = true;
        window.addEventListener("error", function (e) { ACEUIAppLoader.safely("a script's error", function () { onScriptError(e); }); });
    };

    const wantsPage = function (info) {
        const pages = Array.isArray(info.pages) && info.pages.length ? info.pages : DEFAULT_PAGES;

        return pages.indexOf(ACEUIAppLoader.page) >= 0 || pages.indexOf(ANY_PAGE) >= 0;
    };

    /**
     * An element already carrying the app's id that the loader did not create: a stock
     * element, most likely, and not ours to hand to an app whose attach will write its own
     * markup into whatever it is given.
     */
    const idTaken = function (name) {
        const existing = document.getElementById(name);

        return Boolean(existing) && existing.getAttribute(APP_ATTR) !== name;
    };

    /** The app's root element, created inside the HUD container unless the app opts out or one exists. */
    const mountRoot = function (name, info) {
        const existing = document.getElementById(name);
        const container = document.querySelector(CONTAINER_SELECTOR) || document.body;
        const root = document.createElement("div");

        if (existing || info.root === false) { return existing; }

        root.id = name;
        root.setAttribute(APP_ATTR, name);
        container.appendChild(root);

        // An app switched off in the app drawer must be hidden the moment its root exists,
        // not when the drawer is built: the drawer builds on ready(), which fires only
        // after every app has loaded, so the app would flash on for that whole time.
        if (ACEUIAppLoader.drawer) { ACEUIAppLoader.drawer.applyStored(name); }

        return root;
    };

    const findEntry = function (name) {
        return state.apps.filter(function (entry) { return entry.name === name; })[0] || null;
    };

    /** The drawer owns the on/off switches; without it every app is on. */
    const enabled = function (name) {
        return !ACEUIAppLoader.drawer || ACEUIAppLoader.drawer.isVisible(name);
    };

    /** How long a menu page waits for the game's storage before loading with what it knows. */
    const SWITCH_WAIT_MS = 1000;

    /** A stock menu page: no drawer there, and the UI APPS tab is where apps are switched. */
    const onMenuPage = function (page) {
        const drawer = ACEUIAppLoader.drawer;

        return Boolean(drawer) && drawer.MENU_PAGES.indexOf(page || ACEUIAppLoader.page) >= 0;
    };

    /**
     * An app rises to the front when it is pressed (2027-01-01). App roots stand beside the
     * game's HUD with no layer of their own, so they were drawn in the order they loaded and a
     * press changed nothing. Moving a root in the document is not the way: a browser restarts
     * what is inside it and loses the click. So the root is given a layer instead, and only by
     * two inline properties, both seen to work in game on roots positioned or not:
     *
     * - `isolation: isolate` on every root that takes part, so that a part inside an app with a
     *   z-index of its own stays inside it (without it that part is drawn over the app's
     *   neighbours, raised or not);
     * - `z-index` on the few most recently pressed: the layers from 1 up to one under the lowest
     *   layer the game gives a widget of its HUD (its MFD is at 5, so 1 to 4 there; a widget of
     *   the free-roam HUD is at 2, so only 1), never more than RAISE_LAYERS_MAX. An app stays
     *   under the game's layered widgets, its dialogs and the loader's own drawer and windows,
     *   as it always was. One pressed longer ago than there are layers goes back to load order.
     *
     * Nothing is written before the first press on an app or on a widget of the game's, nothing while the page's apps are
     * loading or to an app that did not load (a stylesheet may give a root a layer of its own),
     * and nothing at all on the game's menu pages. A root is left alone, with no inline style from
     * here, when its app.json says `"raise": false`, when it has a layer of its own (from its
     * stylesheet, or an inline one that is not the one written here, for as long as it is
     * there), or while its app is switched off.
     *
     * The game's own widgets come to the front the same way (2027-01-01, measured in game with the
     * Capabilities Probe): each is an element two levels under the game's HUD, a layer written on
     * one stands among the page's layers, and the game neither writes one itself nor takes ours
     * off. Only the widget pressed is written on, and only its `z-index` (which keeps its inner
     * layers in by itself; the game shows them so while its HUD fades in). One pressed is the one
     * the game itself took the press for (`targettedwidget` on its HUD element). A widget with a
     * layer of the game's own (its MFD, chat, warnings) is left alone, as an app's is. They share
     * the layers and the order with the apps, under keys that no app's name can be (RAISE_GAME
     * and the widget's id).
     */
    const RAISE_KEY = "raise";
    const RAISE_LAYERS_MAX = 4;
    const RAISE_HUD_ID = "mainHUD";
    const RAISE_ISOLATION = "isolate";
    const RAISE_NO_LAYER = "auto";
    /** What a key of one of the game's widgets begins with: a character no folder's name can hold, so no app's. */
    const RAISE_GAME = "*";
    /**
     * In the game a computed z-index is a frame behind the inline one (measured 2027-01-01: "4"
     * written reads "auto" at once, and taken off it still reads the old layer). For this long
     * after a layer was taken off here, a computed value that is that very layer is not the
     * element's own.
     */
    const RAISE_LAG_MS = 500;

    const isGameKey = function (key) {
        return String(key).charAt(0) === RAISE_GAME;
    };

    /** A key as the log names it. */
    const raiseNamed = function (key) {
        return isGameKey(key) ? "the game's widget #" + String(key).slice(RAISE_GAME.length) : String(key);
    };
    const raiseState = { order: [], marks: Object.create(null), said: false, saidGame: false, saidNoWidget: false, saidUnnamed: false, restored: false, restoring: false, saved: "", why: "", whys: Object.create(null), lowest: "" };

    /**
     * An inline style as text, "" where none is set. The game's engine reads an unset one as undefined
     * and a desktop browser as "" (measured 2027-01-01 with the Capabilities Probe); what was written
     * reads back as the text written in both.
     */
    const raiseInline = function (node, property) {
        const value = node.style[property];

        return value === undefined || value === null ? "" : String(value);
    };

    /** A value as the engine gave it, with its kind: what an inline style reads as differs between engines. */
    const raiseRead = function (value) {
        return typeof value + " " + (typeof value === "string" ? "\"" + value + "\"" : String(value));
    };

    /** Whether `node` is `ancestor` or inside it, by walking up. */
    const raiseInside = function (ancestor, node) {
        let current = node;

        while (current && current !== ancestor) { current = current.parentNode; }

        return Boolean(current) && current === ancestor;
    };

    const raiseTag = function (node) {
        return node && node.tagName ? "<" + String(node.tagName).toLowerCase() + (node.id ? "#" + node.id : "") + ">" : String(node);
    };

    /** Once for each reason: why a press on an app did not bring it to the front. */
    const raiseNot = function (reason) {
        if (raiseState.whys[reason]) { return; }

        raiseState.whys[reason] = true;
        log("[loader] an app pressed is not brought to the front: " + reason);
    };

    /** Where apps are panels a player arranges: the HUD and a page of our own, never one of the game's menu pages. */
    const raiseHere = function () {
        return ACEUIAppLoader.page === HUD_PAGE || (Boolean(ACEUIAppLoader.drawer) && !onMenuPage());
    };

    const layerOf = function (node) {
        let layer = NaN;

        try { layer = parseInt(window.getComputedStyle(node).zIndex, 10); } catch (e) { layer = NaN; }

        return layer;
    };

    /** How many layers apps may take: up to one under the lowest the game gives a widget of its HUD (the HUD's children and theirs). */
    const raiseLayers = function () {
        const hud = document.getElementById(RAISE_HUD_ID);
        let lowest = RAISE_LAYERS_MAX + 1;

        // a widget written on here is not one of the game's layers, by the record and not by what its style reads
        // (that is a frame behind, and says the old layer of one just lowered)
        // Only one that carries a layer from here, or did a moment ago: a widget on record for a press that was refused
        // (it has a layer of the game's own) still counts as the game's.
        const now = Date.now();
        const ours = Object.keys(raiseState.marks).filter(function (key) {
            const mark = raiseState.marks[key];

            return isGameKey(key) && (mark.layer !== "" || (mark.last !== "" && now - mark.loweredAt < RAISE_LAG_MS));
        }).map(function (key) { return raiseState.marks[key].root; });

        raiseState.lowest = hud ? "" : "no #" + RAISE_HUD_ID + " in the page";

        if (hud) {
            Array.prototype.forEach.call(hud.children, function (child) {
                [child].concat(Array.prototype.slice.call(child.children)).forEach(function (node) {
                    if (ours.indexOf(node) >= 0) { return; }

                    const layer = layerOf(node);

                    if (layer > 0 && layer < lowest) {
                        lowest = layer;
                        raiseState.lowest = "<" + String(node.tagName).toLowerCase() + (node.id ? "#" + node.id : "") + "> of the game's HUD has layer " + layer;
                    }
                });
            });
        }

        return Math.min(RAISE_LAYERS_MAX, lowest - 1);
    };

    /**
     * Take the layer written here off an app's root, if it is still the one written here; on
     * the element it was written on, in the page or not. A layer the app has put over it since
     * is the app's: what was written stays on record, so that it is taken off if the app puts
     * it back (one that sets a layer for a moment and restores what it found).
     */
    const lower = function (name) {
        const mark = raiseState.marks[name];

        if (!mark || mark.layer === "") { return; }

        if (raiseInline(mark.root, "zIndex") === mark.layer) { mark.root.style.zIndex = ""; }

        if (raiseInline(mark.root, "zIndex") === "") {
            mark.last = mark.layer;
            mark.loweredAt = Date.now();
            mark.layer = "";
        }
    };

    /** The root of an app that takes part right now, or null: see the rules above. Writes nothing to an app's root that takes no part. */
    const raiseRoot = function (name) {
        const entry = findEntry(name);
        const root = document.getElementById(name);

        raiseState.why = "";

        // loaded: its stylesheet is there, so a layer it gives its root can be seen
        if (!entry || !entry.info || entry.status !== STATUS_LOADED || entry.info[RAISE_KEY] === false
            || !root || root.getAttribute(APP_ATTR) !== name || !enabled(name)) {
            // said only where neither the app nor the player chose it
            raiseState.why = entry && entry.info && entry.info[RAISE_KEY] !== false && enabled(name)
                ? "its status is " + entry.status + ", its root " + (root ? "is there" : "is not in the page") : "";

            return null;
        }

        return raiseMarked(name, root);
    };

    /** The game's widget of a key, when it takes part right now, or null: an element two levels under the game's HUD, unless the player switched this off. */
    const raiseWidget = function (key) {
        const hud = document.getElementById(RAISE_HUD_ID);
        const node = document.getElementById(String(key).slice(RAISE_GAME.length));
        const drawer = ACEUIAppLoader.drawer;

        raiseState.why = "";

        if (!hud || !node || !node.parentNode || node.parentNode.parentNode !== hud
            || (drawer && typeof drawer.raiseGameOn === "function" && !drawer.raiseGameOn())) { return null; }

        return raiseMarked(key, node);
    };

    const raiseTarget = function (key) {
        return isGameKey(key) ? raiseWidget(key) : raiseRoot(key);
    };

    /** The element of a key, unless it has a layer of its own: what is written on it is kept on record under the key. */
    const raiseMarked = function (name, root) {
        let mark = raiseState.marks[name];

        // a root made anew: what was written on the old one is taken off it
        if (mark && mark.root !== root) {
            lower(name);
            mark = null;
        }

        if (!mark) {
            mark = { root: root, layer: "", last: "", loweredAt: 0 };
            raiseState.marks[name] = mark;
        }

        if (raiseInline(root, "zIndex") !== mark.layer) {
            // another value is the app's own, for as long as it is there
            if (raiseInline(root, "zIndex") !== "") {
                raiseState.why = "its root's inline z-index reads " + raiseRead(root.style.zIndex) + ", what was written here " + raiseRead(mark.layer);

                return null;
            }

            // wiped (an app that writes its root's whole style over): it keeps its place and is written again
            mark.last = mark.layer;
            mark.loweredAt = Date.now();
            mark.layer = "";
        }

        if (mark.layer === "") {
            let computed = null;

            try { computed = String(window.getComputedStyle(root).zIndex); } catch (e) { computed = null; }

            // a layer from the stylesheet is its own; the one just taken off here, still read a frame later, is not
            if (computed !== RAISE_NO_LAYER && !(computed === mark.last && Date.now() - mark.loweredAt < RAISE_LAG_MS)) {
                raiseState.why = "its root has a layer of its own: computed z-index " + raiseRead(computed) + ", inline " + raiseRead(root.style.zIndex);

                return null;
            }
        }

        return root;
    };

    /**
     * Bring an app to the front of the apps: true when it is there now. False, with nothing
     * written to its root, for an app that does not take part, while the page's apps are loading,
     * on a page where apps are not raised, or where the game leaves no layer under its own.
     */
    const raise = function (name) {
        return isGameKey(name) ? false : raiseKey(name);
    };

    /**
     * Take what was written here off every widget of the game's that no longer takes part (the
     * player switched them off, or the widget is gone), at once: they are then exactly as the
     * game draws them. The drawer calls it when its switch changes; every press does too.
     */
    const lowerWidgets = function () {
        const gone = raiseState.order.filter(function (key) { return isGameKey(key) && raiseTarget(key) === null; });

        Object.keys(raiseState.marks).forEach(function (key) {
            if (isGameKey(key) && raiseState.order.indexOf(key) < 0) { lower(key); }
        });

        if (!gone.length) { return; }

        gone.forEach(lower);
        // those still raised keep their layers, and so their order: the next press gives them out anew
        raiseState.order = raiseState.order.filter(function (key) { return gone.indexOf(key) < 0; });
    };

    /*
     * The order is kept between sessions (2027-01-01), where the game keeps the places of its own
     * widgets: in its HUD's layout store, which is one for a race and another for free roam, so
     * each HUD has its own order; and in localStorage, under the store's name, for the reload
     * that a pause causes. It is put back once a page, when the page's apps have loaded and the
     * store is there, by the same steps a press takes, so every rule above holds for it. Until
     * then nothing is saved: a press that came first would write over what is to be put back.
     */
    const RAISE_STORE_ID = HUD_ID_PREFIX + "aceloader" + REMEMBER_SEPARATOR + "raise";
    const RAISE_LOCAL_KEY = "aceloader.raise.";
    /** After the apps have loaded: a stylesheet's rules are at work a frame after its link says so, and a root's own layer is one of them. */
    const RAISE_RESTORE_MS = 300;

    const raiseSave = function () {
        const persist = ACEUIAppLoader.persist;
        const now = raiseState.order.join("\n");

        if (!raiseState.restored || raiseState.restoring || raiseState.saved === now) { return; }

        raiseState.saved = now;
        persist.save(RAISE_STORE_ID, RAISE_LOCAL_KEY + persist.hudContainer(), { order: raiseState.order.slice() });
    };

    /**
     * Put back the order kept for this HUD; true when something was put back. The loader does it
     * once a page, behind whatever was pressed before the store was there. Called again, it starts
     * from what is kept alone: everything raised is lowered first.
     */
    const restoreRaised = function () {
        const persist = ACEUIAppLoader.persist;

        if (!raiseHere()) { return false; }

        if (raiseState.restored) {
            Object.keys(raiseState.marks).forEach(lower);
            raiseState.order = [];
        }

        const record = persist.readHud(RAISE_STORE_ID) || persist.readLocal(RAISE_LOCAL_KEY + persist.hudContainer());
        const kept = record && Array.isArray(record.order) ? record.order.filter(function (key) { return typeof key === "string" && key !== ""; }).slice(0, RAISE_LAYERS_MAX) : [];
        const wanted = raiseState.order.concat(kept.filter(function (key) { return raiseState.order.indexOf(key) < 0; }));

        raiseState.restoring = true;

        try {
            // the last first, so that the first ends in front
            wanted.slice().reverse().forEach(function (key) { raiseKeyNow(key); });
        } finally {
            raiseState.restoring = false;
            raiseState.restored = true;
        }

        raiseState.saved = kept.join("\n");

        if (kept.length) {
            log("[loader] the order things were last brought to the front in on this HUD (" + (persist.hudContainer() || "no store") + "), kept: "
                + kept.map(raiseNamed).join(", ") + "; in front now: " + (raiseState.order.map(raiseNamed).join(", ") || "none"));
        }

        raiseSave();

        return kept.length > 0 && raiseState.order.length > 0;
    };

    // on the HUD, once its apps have loaded and the game's store is there (or never comes: localStorage then)
    state.readyCallbacks.push(function () {
        if (ACEUIAppLoader.page !== HUD_PAGE) { return; }

        const go = function () {
            window.setTimeout(function () { ACEUIAppLoader.safely("[loader] putting the order back", restoreRaised); }, RAISE_RESTORE_MS);
        };

        ACEUIAppLoader.persist.whenHudReady(go, { onTimeout: go });
    });

    const raiseKey = function (name) {
        const done = raiseKeyNow(name);

        raiseSave();

        return done;
    };

    const raiseKeyNow = function (name) {
        // while the page's apps are loading nothing is raised: a stylesheet that gives a root its own layer may be a
        // frame behind its app (in the game a sheet's rules are at work a frame after its link says so)
        if (!raiseHere() || state.timing.counting) { return false; }

        lowerWidgets();

        const pressed = raiseTarget(name);

        if (pressed === null) {
            if (raiseState.why) { raiseNot(raiseNamed(name) + ": " + raiseState.why); }

            return false;
        }

        // in front already, its layer as written: nothing to work out
        if (raiseState.order[0] === name && raiseState.marks[name].layer !== "" && raiseInline(pressed, "zIndex") === raiseState.marks[name].layer) { return true; }

        const layers = raiseLayers();
        // read first, write after: the roots that take part, then the order
        const taking = state.apps.map(function (entry) { return { name: entry.name, root: raiseRoot(entry.name) }; })
            .filter(function (one) { return one.root !== null; });
        // of the game's widgets only those pressed take part: the one pressed now and those still in the order
        const widgets = raiseState.order.filter(function (other) { return isGameKey(other) && other !== name && raiseTarget(other) !== null; });
        const names = taking.map(function (one) { return one.name; }).concat(widgets, isGameKey(name) ? [name] : []);
        const order = layers < 1 ? [] : [name].concat(raiseState.order.filter(function (other) { return other !== name; }))
            .filter(function (other) { return names.indexOf(other) >= 0; }).slice(0, layers);

        // every layer written here that is no longer in the order comes off, whichever app it is on
        Object.keys(raiseState.marks).forEach(function (other) {
            if (order.indexOf(other) < 0) { lower(other); }
        });
        raiseState.order = order;

        if (layers < 1) {
            raiseNot("no layer is free under the game's own (" + raiseState.lowest + ")");

            return false;
        }

        // every root that takes part keeps its inner layers in, pressed or not: only where the app's inline style sets none
        taking.forEach(function (one) {
            if (raiseInline(one.root, "isolation") === "") {
                one.root.style.isolation = RAISE_ISOLATION;
            } else if (raiseInline(one.root, "isolation") !== RAISE_ISOLATION) {
                raiseNot(one.name + " keeps its own inline isolation, which reads " + raiseRead(one.root.style.isolation));
            }
        });

        order.forEach(function (other, index) {
            const mark = raiseState.marks[other];
            const layer = String(layers - index);

            if (raiseInline(mark.root, "zIndex") !== layer) { mark.root.style.zIndex = layer; }

            mark.layer = layer;
        });

        if (!raiseState.said) {
            raiseState.said = true;
            log("[loader] an app pressed comes to the front of the apps: layers 1 to " + layers + ", under the game's own");
        }

        if (isGameKey(name) && !raiseState.saidGame) {
            raiseState.saidGame = true;
            log("[loader] a widget of the game's pressed comes to the front with the apps: a z-index on it, taken off when it is pressed longer ago than there are layers");
        }

        return true;
    };

    /** The apps raised, the front one first. */
    const raised = function () {
        return raiseState.order.filter(function (key) { return !isGameKey(key); });
    };

    /** The ids of the game's widgets raised, the front one first. */
    const raisedWidgets = function () {
        return raiseState.order.filter(isGameKey).map(function (key) { return key.slice(RAISE_GAME.length); });
    };

    // capturing: an app that keeps its presses to itself still rises. The root is the element the loader made for the
    // app, not a part inside it that carries the attribute for a purpose of the app's own
    window.addEventListener("mousedown", function (e) {
        let node = ACEUIAppLoader.closestWithAttribute(e.target, APP_ATTR);

        while (node && node.id !== node.getAttribute(APP_ATTR)) {
            node = ACEUIAppLoader.closestWithAttribute(node.parentNode, APP_ATTR);
        }

        if (node) { ACEUIAppLoader.safely("[loader] raising an app", function () { raise(node.id); }); }
    }, true);

    // not capturing: by now the game has taken the press for one of its widgets, or has not (it takes one on the
    // widget itself, not on a part inside it), and says which on its HUD element
    window.addEventListener("mousedown", function (e) {
        const hud = document.getElementById(RAISE_HUD_ID);
        const named = hud ? hud.targettedwidget : null;
        // the one the game names; or, where it names none by now, the element pressed when that is a widget by what the
        // game's own handler goes by: the press is on the element itself, two levels under the HUD, and it takes presses
        const own = hud && e.target && e.target.parentNode && e.target.parentNode.parentNode === hud && typeof e.target.onmousedown === "function" ? e.target : null;
        const widget = named || own;

        ACEUIAppLoader.safely("[loader] raising a game widget", function () {
            if (!hud || !raiseInside(hud, e.target)) { return; }

            // said once each, with what was read: a press inside the game's HUD that raises nothing
            if (!widget) {
                // once, whatever it was on: the parts of a widget and of the game's MFD are pressed all the time
                if (!raiseState.saidNoWidget) {
                    raiseState.saidNoWidget = true;
                    raiseNot("a press inside the game's HUD, the first on " + raiseTag(e.target) + ": the game names no widget for it (targettedwidget reads " + raiseRead(widget) + ")");
                }

                return;
            }

            if (!widget.id) { raiseNot("the game's widget " + raiseTag(widget) + " has no id"); return; }

            // the widget itself, or a part inside it (walked by hand: what an engine's contains() says is not relied on)
            if (!raiseInside(widget, e.target)) {
                raiseNot("the game's widget #" + widget.id + ": the press was on " + raiseTag(e.target) + ", which is not inside it");

                return;
            }

            if (!named && !raiseState.saidUnnamed) {
                raiseState.saidUnnamed = true;
                log("[loader] the game named no widget at a press on its " + raiseTag(widget) + " (targettedwidget reads " + raiseRead(named) + "): taken for one by where it stands");
            }

            if (!raiseKey(RAISE_GAME + widget.id) && !raiseState.why) {
                const drawer = ACEUIAppLoader.drawer;
                const node = document.getElementById(widget.id);

                raiseNot("the game's widget #" + widget.id + ": here " + raiseHere() + ", apps loading " + Boolean(state.timing.counting)
                    + ", the player's switch " + (drawer && typeof drawer.raiseGameOn === "function" ? drawer.raiseGameOn() : "none")
                    + ", the element of that id is " + (node === widget ? "the widget" : raiseTag(node))
                    + ", two levels under the HUD " + Boolean(widget.parentNode && widget.parentNode.parentNode === hud)
                    + ", layers " + raiseLayers());
            }
        });
    });

    /**
     * On a menu page an app switched off is not loaded at all: nothing there could start it
     * again, and an app that changes a menu would change it anyway if its scripts ran. On the
     * HUD it is loaded and not started, so the drawer can switch it on at once.
     */
    const skippedHere = function (name, page) {
        return onMenuPage(page) && !enabled(name);
    };

    /**
     * Run `go` once the switches are known. On a menu page after a restart they are only in
     * the game's own storage, which fills a moment after this runs; wait for it, a second at
     * most, then go with whatever is known.
     */
    const whenSwitchesKnown = function (go) {
        const persist = ACEUIAppLoader.persist;
        const drawer = ACEUIAppLoader.drawer;
        const adopted = function () {
            if (drawer) { ACEUIAppLoader.safely("[loader] adopting the switches", drawer.adoptGameStore); }

            go();
        };

        if (!onMenuPage() || persist.storeLoaded()) {
            adopted();

            return;
        }

        persist.whenStoreReady(adopted, { waitMs: SWITCH_WAIT_MS, onTimeout: go });
    };

    /**
     * Whether an app calls itself a developer tool. The app drawer keeps those behind its
     * own switch, so this is what tells it which rows those are.
     */
    const isDeveloper = function (name) {
        const entry = findEntry(name);

        return Boolean(entry && entry.info && entry.info.developer);
    };

    /**
     * Where an app shows until the player says otherwise: app.json `show`, one of "on" (the
     * default), "off", "racing" or "freeroam". A lap-time app has nothing to show on a free roam
     * drive, and a game is not something to find running on a first session.
     */
    const SHOW_VALUES = ["on", "off", "racing", "freeroam"];

    const defaultShow = function (name) {
        const entry = findEntry(name);
        const show = entry && entry.info ? entry.info.show : undefined;

        return SHOW_VALUES.indexOf(show) >= 0 ? show : SHOW_VALUES[0];
    };

    /**
     * Start an app that is loaded but not running. Returns false when there is nothing to
     * start -- no entry, no attach recorded, or it is running already.
     */
    /**
     * What an app made under its name in the game's navigation and dialog, taken away: the
     * sections, an open dialog, the watching. Whatever its detach forgot or never reached: a
     * section left behind would go on taking Back on this page, a dialog would wait for an
     * answer nobody hears, a watcher would go on being told.
     *
     * Asked this carefully because these names are new: an app from before them may have put
     * something of its own under one, and starting or stopping an app must not fail for that.
     */
    const sweepOwner = function (name) {
        ["nav", "dialog"].forEach(function (part) {
            const owner = ACEUIAppLoader[part];

            if (owner && typeof owner.leaveOwner === "function") {
                ACEUIAppLoader.safely(part + ".leaveOwner for " + name, function () { owner.leaveOwner(name); });
            }
        });
    };

    const activate = function (name) {
        const entry = findEntry(name);
        const root = document.getElementById(name);

        if (!entry || typeof entry.attach !== "function" || !root) { return false; }

        if (root.hasAttribute(MOUNTED_ATTR)) { return false; }

        root.setAttribute(MOUNTED_ATTR, "");

        // an attach that throws leaves nothing mounted: the mark goes with it, or the drawer could
        // neither start the app again nor stop it for the life of the page
        try {
            entry.instance = entry.attach(root);
        } catch (e) {
            root.removeAttribute(MOUNTED_ATTR);
            // nor what it made before it threw: it is not running, and would make it all again at the next try
            sweepOwner(name);
            throw e;
        }

        log("app " + name + " started");

        return true;
    };

    /**
     * Stop a running app through its own detach, so its listeners, loops and sounds go
     * with it. Returns false when the app never gave us a detach -- the drawer then falls
     * back to hiding it, which is all it can do -- or when it is not running.
     *
     * "Running" is the mark on its root, not what its attach returned: an attach that returns
     * nothing is allowed, and such an app could be started but never stopped, nor started again
     * (2026-12-18). Its detach is then called with whatever attach gave, undefined included.
     */
    const deactivate = function (name) {
        const entry = findEntry(name);
        const root = document.getElementById(name);

        if (!entry || typeof entry.detach !== "function") { return false; }

        if (!entry.instance && !(root && root.hasAttribute(MOUNTED_ATTR))) { return false; }

        try {
            entry.detach(entry.instance);
        } catch (e) {
            log("app " + name + " detach threw: " + ACEUIAppLoader.errorText(e));
        }

        sweepOwner(name);

        entry.instance = null;

        if (root) { root.removeAttribute(MOUNTED_ATTR); }

        log("app " + name + " stopped");

        return true;
    };

    /** What a loaded entry's status reads; anything else never ran its scripts to the end. */
    const STATUS_LOADED = "loaded";

    /** name -> the function an app gave `me.widgets`, asked each time the drawer wants to know. */
    const widgetGetters = {};

    /**
     * Ask an app for its widgets through what it gave `me.widgets`: `{ nodes, failed }`. `nodes`
     * is the elements it named right now ([] when it named none, or gave no function); `failed`
     * is true when its function threw, which is logged here, once per call.
     */
    const askWidgets = function (name) {
        const get = Object.prototype.hasOwnProperty.call(widgetGetters, name) ? widgetGetters[name] : null;
        // `asked`: the app has said what its widgets are (`me.widgets`), whatever it then names, nothing included
        const answer = { nodes: [], failed: false, asked: Boolean(get) };

        if (!get) { return answer; }

        try {
            const given = get();
            const list = Array.isArray(given) ? given : (given ? [given] : []);

            answer.nodes = list.filter(function (node) {
                return Boolean(node) && node.nodeType === 1 && typeof node.getBoundingClientRect === "function";
            });
        } catch (e) {
            answer.failed = true;
            log(name + ": widgets failed: " + ACEUIAppLoader.errorText(e));
        }

        return answer;
    };

    /** The elements an app named as its widgets through `me.widgets`, right now; [] when it named none. */
    const widgetsOf = function (name) {
        return askWidgets(name).nodes;
    };

    /**
     * Is this app running on this page, right now? For apps that depend on each other ("leave
     * the minimap alone while that map app is up"), asked from `ACEUIAppLoader.ready()` on, when
     * every app has had its turn to load.
     *
     * Neither `loaded` nor `shown()` on the handle answers this: `loaded` is true for an app that
     * failed or is switched off, and `shown()` is true for one that is not installed (measured
     * 2026-12-18; both stay as they are, apps read them).
     *
     * An app that uses `mount` is running while its root carries the loader's mark. One that
     * never called `mount` cannot be stopped, so it is running once its scripts have loaded,
     * unless it is switched off (it is then hidden, which is all the loader can do to it).
     */
    const running = function (name) {
        const entry = findEntry(name);

        if (!entry || entry.status !== STATUS_LOADED) { return false; }

        if (typeof entry.attach === "function") {
            const root = document.getElementById(name);

            return Boolean(root) && root.hasAttribute(MOUNTED_ATTR);
        }

        return enabled(name);
    };

    /**
     * Everything an app's script needs to know about itself, derived from the folder name
     * and app.json: `ACEUIAppLoader.app()` while its scripts run, `ACEUIAppLoader.app("x")` any
     * time. Unknown names (preview pages without the loader) get a "dev" description.
     */
    const describe = function (name, entry) {
        const info = entry && entry.info ? entry.info : {};
        const title = info.title || name;
        const key = function (suffix) { return KEY_PREFIX + name + "." + suffix; };
        const log = ACEUIAppLoader.logger("[" + title + "]");

        /**
         * A small value this app wants back: after the HUD reloads on Escape/resume, and
         * after a game restart. It goes to both stores (see ACEUIAppLoader.persist): the
         * stock HUD layout store, the only one the game writes to disk, and localStorage,
         * read synchronously so the value is there the moment the script asks. The HUD
         * store holds element records, so the value travels there wrapped as
         * `{ value, app, suffix }` -- the two names are what `adoptRemembered` needs to
         * copy it into localStorage when the store turns up after the script has read its
         * fallback. localStorage holds the bare value, as it always did. Anything large
         * belongs in the engine's own container (ACEUIAppLoader.persist.writeStore).
         */
        const rememberedId = function (suffix) { return HUD_ID_PREFIX + name + REMEMBER_SEPARATOR + suffix; };

        const recall = function (suffix, fallback) {
            const fromHud = ACEUIAppLoader.persist.readHud(rememberedId(suffix));
            const value = fromHud && Object.prototype.hasOwnProperty.call(fromHud, "value")
                ? fromHud.value
                : ACEUIAppLoader.persist.readLocal(key(suffix));

            return value === null || value === undefined ? fallback : value;
        };

        const remember = function (suffix, value) {
            ACEUIAppLoader.persist.writeHud(rememberedId(suffix), { value: value, app: name, suffix: suffix });

            return ACEUIAppLoader.persist.writeLocal(key(suffix), value);
        };

        const forget = function (suffix) {
            ACEUIAppLoader.persist.writeHud(rememberedId(suffix), { value: null, app: name, suffix: suffix });
            ACEUIAppLoader.persist.removeLocal(key(suffix));
        };

        /**
         * Panel scale, which three apps had each written for themselves.
         *
         * One `font-size` in rem on the root scales a whole panel, provided everything
         * inside is sized in em -- the technique the dev console and DOOM arrived at
         * separately. This applies it, keeps it inside the bounds, follows the app's own
         * `scale` setting when it declared one (so the settings window and a -/+ button
         * move the same value), and remembers it either way.
         *
         *     const scale = me.scale(root);
         *     scale.nudge(1);            // the + button
         *     scale.set(1.4);
         *     scale.value();
         *     scale.stop();              // in detach
         */
        const scale = function (root, options) {
            const opts = options || {};
            const bounds = {
                min: typeof opts.min === "number" ? opts.min : SCALE_MIN,
                max: typeof opts.max === "number" ? opts.max : SCALE_MAX,
                step: typeof opts.step === "number" ? opts.step : SCALE_STEP
            };
            const settings = ACEUIAppLoader.settings;
            const declared = function () {
                return settings && settings.specs(name).filter(function (spec) {
                    return spec.key === SCALE_KEY;
                }).length > 0;
            };
            const stored = function () {
                const value = declared() ? settings.get(name, SCALE_KEY) : recall(SCALE_KEY, opts.value);

                return typeof value === "number" ? value : (opts.value || SCALE_DEFAULT);
            };
            const handle = { applied: 0, unsubscribe: null };

            const apply = function (value) {
                const next = Number(ACEUIAppLoader.clamp(value, bounds.min, bounds.max).toFixed(SCALE_DIGITS));

                handle.applied = next;
                root.style.fontSize = next + "rem";

                if (typeof opts.onScale === "function") { opts.onScale(next); }

                return next;
            };

            const set = function (value) {
                const next = apply(value);

                if (declared()) {
                    settings.set(name, SCALE_KEY, next);
                } else {
                    remember(SCALE_KEY, next);
                }

                return next;
            };

            apply(stored());

            if (settings) {
                handle.unsubscribe = settings.onChange(name, function (key, value) {
                    if (key === SCALE_KEY && value !== handle.applied) { apply(value); }
                });
            }

            return {
                value: function () { return handle.applied; },
                set: set,
                nudge: function (steps) { return set(handle.applied + steps * bounds.step); },
                bounds: bounds,
                stop: function () {
                    if (handle.unsubscribe) { handle.unsubscribe(); }

                    handle.unsubscribe = null;
                }
            };
        };

        /**
         * The settings spec for that scale, to drop into the app's own `define` call, so
         * the same value is the one the settings window shows.
         */
        const scaleSpec = function (options) {
            const opts = options || {};

            return {
                key: SCALE_KEY,
                type: "range",
                label: opts.label || "Panel scale",
                value: typeof opts.value === "number" ? opts.value : SCALE_DEFAULT,
                min: typeof opts.min === "number" ? opts.min : SCALE_MIN,
                max: typeof opts.max === "number" ? opts.max : SCALE_MAX,
                step: typeof opts.step === "number" ? opts.step : SCALE_STEP,
                digits: SCALE_DIGITS
            };
        };

        /**
         * The whole widget lifecycle: a draggable panel that remembers where the player
         * put it, and the frame loop that drives it.
         *
         *     state.ui = me.panel(root, function (now) { tick(state, now); });
         *     ...
         *     state.ui.stop();          // in detach
         *
         * Two things this owns that every app used to repeat, and that go wrong quietly
         * when they are forgotten: the panel has to be ticked every frame until its
         * position restore settles (miss it and the widget never moves to where it was
         * left), and the loop has to be stopped in detach (miss it and an app switched off
         * in the app drawer keeps running for ever).
         *
         * `stop()` is safe to call twice. The handle carries `panel` for the rare app that
         * needs the panel itself -- to save a position by hand, say.
         *
         * A right-click on the panel opens the app's settings window beside it and shuts it
         * again; `options.rightClick: false` turns that off for this panel (see
         * ACEUIAppLoader.settings for the other ways).
         */
        /**
         * For an app whose widget is not a loader panel (it draws into a stock element, or
         * positions its own): tell the loader which elements are its widgets, so the app drawer
         * can show where they are while the pointer is on the app's row.
         *
         *     me.widgets(function () { return [myMap, myToolbar]; });
         *
         * The function is called while the pointer is on the row, about once a second, so it
         * returns what exists at that moment and should be cheap (a few element references, no
         * searching the page); the loader keeps nothing it returned. Anything that is not an
         * element is ignored; if it throws, it is logged and not asked again until the pointer
         * comes back. An app that uses `me.panel` needs none of this: its panel is found without
         * it. Returns false when given no function.
         */
        const widgetsFor = function (getElements) {
            if (typeof getElements !== "function") { return false; }

            widgetGetters[name] = getElements;

            return true;
        };

        /** What `options(open)` was given: this app's own settings screen, or null. */
        let ownOptions = null;

        /**
         * For an app with a settings screen of its own (not the loader's settings window):
         *
         *     me.options(function () { myScreen.open(); });
         *
         * puts the OPTIONS button on the app's row in the drawer, and makes a right-click on
         * the app's panel (`me.panel`) call the same function, as it opens the loader's window
         * for an app that declares settings. An app that declares settings with
         * `settings.define` needs none of this and is not changed by it: its right-click keeps
         * opening the loader's window. Returns false when `open` is not a function.
         */
        const optionsFor = function (open) {
            if (typeof open !== "function") { return false; }

            ownOptions = open;

            if (ACEUIAppLoader.drawer) { ACEUIAppLoader.drawer.registerOpener(name, open); }

            return true;
        };

        /** A right-click on the panel of an app that has no loader settings but gave `options`. */
        const rightClickOwn = function () {
            const drawer = ACEUIAppLoader.drawer;

            if (!ownOptions) { return false; }

            // the player's "right-click opens settings" switch in the drawer covers this too
            if (drawer && typeof drawer.rightClickOn === "function" && !drawer.rightClickOn()) { return false; }

            ACEUIAppLoader.safely(name + " options", ownOptions);

            return true;
        };

        const panelFor = function (root, onFrame, options) {
            const opts = options || {};
            const panel = ACEUIAppLoader.panel.attach(root, {
                hudId: HUD_ID_PREFIX + name,
                owner: name,
                storageKey: key(POSITION_SUFFIX),
                log: log,
                onSaved: opts.onSaved || null,
                // a right-click on the app opens its settings beside it, and shuts them (settings.rightClick says when).
                // `{ rightClick: false }` here, the name define's layout uses, keeps only this panel out: the window's
                // own right-click follows define
                onRightClick: opts.rightClick === false ? null : function () {
                    const settings = ACEUIAppLoader.settings;

                    // the loader's window first, exactly as before; only an app without one gets its own screen
                    if (settings && settings.rightClick(name, root)) { return true; }

                    if (settings && settings.specs(name).length) { return false; }

                    return rightClickOwn();
                }
            });
            const handle = { panel: panel, loop: null, stopped: false };

            handle.loop = ACEUIAppLoader.loop.start(function (now) {
                ACEUIAppLoader.panel.update(panel, now);

                if (onFrame) { onFrame(now); }
            }, name);

            handle.stop = function () {
                if (handle.stopped) { return false; }

                handle.stopped = true;
                ACEUIAppLoader.loop.stop(handle.loop);
                ACEUIAppLoader.panel.detach(panel);

                return true;
            };

            return handle;
        };
        /**
         * Show or hide this app, exactly as the drawer's switch does: the root is hidden and
         * the app is stopped through its own detach, or started again on the way back.
         *
         *     me.show(false);            // what a panel's close button should do
         *
         * A panel that hides itself instead leaves the drawer saying the app is on while
         * nothing is on screen, and the drawer is where anyone looks to get it back.
         */
        const show = function (on) {
            const drawer = ACEUIAppLoader.drawer;

            if (!drawer) { return true; }

            const now = drawer.setVisible(name, Boolean(on));

            // a developer app cannot be shown while the drawer's developer switch is off:
            // it would be on the screen with no row to switch it off again, which is the
            // unreachable panel this whole lifecycle exists to prevent
            if (on && !now) {
                log("not shown: developer apps are switched off in the app drawer");
            }

            return now;
        };

        /** Whether this app is on. Without a drawer -- a preview page -- everything is on. */
        const shown = function () {
            return enabled(name);
        };

        /**
         * Bind a key that shows and hides this app, for as long as the page lives.
         *
         *     me.toggle(function () { return options.toggleKey; });
         *
         * The loader holds it rather than the app, because an app that is switched off is not
         * running to hold anything -- which is what made a closed panel unreachable except
         * through the drawer. Call it once, beside `mount`; it returns an unbind for tests.
         */
        const toggleKey = function (getKey) {
            let saidBlocked = false;

            return ACEUIAppLoader.keys.bind(getKey, function (e) {
                const drawer = ACEUIAppLoader.drawer;

                // a developer app while developer apps are off: the key can do nothing, so it
                // does nothing. Going through show() logged a line and saved the switches again
                // on every press, and the Profiler's key was the game's walk key (2026-12-18).
                // The key is left to the game, and the reason is logged once per page.
                if (drawer && Boolean(info.developer) && !drawer.developerShown()) {
                    if (!saidBlocked) {
                        saidBlocked = true;
                        log("show/hide key ignored: developer apps are switched off in the app drawer");
                    }

                    return;
                }

                show(!shown());
                e.preventDefault();
            });
        };

        /**
         * `mount(attach, detach)`: call `attach(root)` with `#<name>` once the DOM has it
         * (now, or on DOMContentLoaded), once per root.
         *
         * Passing detach is what lets the app drawer really turn an app off: hiding its root
         * leaves its key handlers, frame loop and sounds running (DOOM still answered Insert
         * while "disabled"). With both halves the loader can stop and restart an app, and an
         * app switched off is never attached in the first place.
         */
        const mount = function (attach, detach) {
            // every app logged this line for itself; mount is called once, at the end of a
            // app's script, so it says "the script ran" even for an app switched off in the
            // drawer -- which is exactly when you want to know
            log("script loaded, version " + (info.version || DEV_VERSION)
                + ", library " + ACEUIAppLoader.VERSION + ", page " + ACEUIAppLoader.page);

            const boot = function () {
                const root = document.getElementById(name);

                if (!root) {
                    // in game the loader creates this before the app's scripts run, so a
                    // missing root means a preview page whose markup does not match the name
                    log("nothing to attach to: no element with id \"" + name + "\" on this page");

                    return;
                }

                if (root.hasAttribute(MOUNTED_ATTR)) { return; }

                if (entry) {
                    entry.attach = attach;
                    entry.detach = detach || null;
                }

                // switched off in the drawer: loaded, but deliberately not started
                if (!enabled(name)) { return; }

                root.setAttribute(MOUNTED_ATTR, "");

                let instance = null;

                // as in activate: a throw must not leave the app marked as mounted
                try {
                    instance = attach(root);
                } catch (e) {
                    root.removeAttribute(MOUNTED_ATTR);
                    throw e;
                }

                if (entry) { entry.instance = instance; }
            };

            if (document.readyState === "loading") {
                document.addEventListener("DOMContentLoaded", boot);
            } else {
                boot();
            }
        };

        /**
         * A line in the game's own notifications with this app's title above it (see
         * ACEUIAppLoader.notify). `label` in the options says another, or none with "".
         * A label that is not set (undefined, null) is the title. Never throws.
         */
        const notify = function (text, options) {
            const own = String(title);

            if (!ACEUIAppLoader.notify || typeof ACEUIAppLoader.notify.show !== "function") { return false; }

            try {
                if (options === undefined || options === null) { return ACEUIAppLoader.notify.show(text, { label: own }) === true; }

                // anything that is not an object is for the call itself to refuse and say
                if (typeof options !== "object") { return ACEUIAppLoader.notify.show(text, options) === true; }

                return ACEUIAppLoader.notify.show(text, {
                    label: options.label === undefined || options.label === null ? own : options.label,
                    priority: options.priority,
                    ms: options.ms
                }) === true;
            } catch (e) {
                log("notify failed: " + ACEUIAppLoader.errorText(e));

                return false;
            }
        };

        /**
         * A question in the game's own dialog, under this app's name (see ACEUIAppLoader.dialog):
         * the loader closes it when it stops the app. With no title given, the app's title.
         * Always a promise, always fulfilled.
         */
        const dialog = function (options) {
            if (!ACEUIAppLoader.dialog || typeof ACEUIAppLoader.dialog.open !== "function") { return Promise.resolve("unavailable"); }

            try {
                // anything that is not an object is for the call itself to refuse and say
                const asked = !options || typeof options !== "object" ? ACEUIAppLoader.dialog.open(options) : ACEUIAppLoader.dialog.open({
                    owner: name,
                    title: options.title === undefined || options.title === null ? String(title) : options.title,
                    message: options.message,
                    confirm: options.confirm,
                    discard: options.discard,
                    cancel: options.cancel
                });

                // (what is under the name may not be the library's: then there is no dialog to speak of)
                return asked && typeof asked.then === "function" ? asked : Promise.resolve("unavailable");
            } catch (e) {
                log("dialog failed: " + ACEUIAppLoader.errorText(e));

                return Promise.resolve("refused");
            }
        };

        /**
         * `me.dialog.watch(fn)`: told when any dialog opens or closes (ACEUIAppLoader.dialog.watch),
         * under this app's name, so the loader stops it when it stops the app.
         */
        dialog.watch = function (fn) {
            const part = ACEUIAppLoader.dialog;
            const nothing = function () { return undefined; };

            try {
                const stop = part && typeof part.watch === "function" ? part.watch(fn, name) : nothing;

                return typeof stop === "function" ? stop : nothing;
            } catch (e) {
                log("dialog.watch failed: " + ACEUIAppLoader.errorText(e));

                return nothing;
            }
        };

        return {
            name: name,
            title: title,
            show: show,
            shown: shown,
            toggle: toggleKey,
            version: info.version || DEV_VERSION,
            developer: Boolean(info.developer),
            // whichever root this one came from: a bundled app's files are not where an
            // installed app's are, and an app that loads a file of its own needs the right one
            base: entry ? entry.base : "",
            loaded: Boolean(entry),
            running: function () { return running(name); },
            root: document.getElementById(name),
            prefix: "[" + title + "]",
            log: log,
            hudId: HUD_ID_PREFIX + name,
            storageKey: key(POSITION_SUFFIX),
            key: key,
            scale: scale,
            scaleSpec: scaleSpec,
            recall: recall,
            remember: remember,
            forget: forget,
            panel: panelFor,
            options: optionsFor,
            widgets: widgetsFor,
            notify: notify,
            dialog: dialog,
            mount: mount
        };
    };

    const app = function (name) {
        const wanted = name || (state.current ? state.current.name : "");
        const entry = findEntry(wanted);

        // asked for while its scripts are being added: its script is running (see statusAfter)
        if (entry && entry.status === "pending") {
            // the first time its own script speaks to the loader: the file has arrived and is running
            if (entry.asked !== true && entry.timed) { entry.timed.spoke = Date.now() - entry.timed.at; }

            entry.asked = true;
        }

        return describe(wanted, entry);
    };

    /**
     * The HUD layout store has turned up: every remembered value it holds (see `remember`)
     * is copied into localStorage, so a script that read its fallback before the store
     * existed finds the stored value the next time it asks -- on its next attach, or on
     * the HUD reload. A value already in localStorage is newer (written this session) and
     * is left alone. Returns the localStorage keys written.
     */
    const adoptRemembered = function () {
        const elements = ACEUIAppLoader.persist.hudElements() || {};
        const written = [];

        Object.keys(elements).forEach(function (id) {
            const record = elements[id];

            if (!record || typeof record !== "object" || !record.app || !record.suffix) { return; }

            if (!Object.prototype.hasOwnProperty.call(record, "value") || record.value === null) { return; }

            const localKey = KEY_PREFIX + record.app + "." + record.suffix;

            if (ACEUIAppLoader.persist.readLocal(localKey) !== null) { return; }

            ACEUIAppLoader.persist.writeLocal(localKey, record.value);
            written.push(localKey);
        });

        if (written.length > 0) { ACEUIAppLoader.log("[loader] remembered values adopted from the HUD store: " + written.join(", ")); }

        return written;
    };

    ACEUIAppLoader.persist.whenHudReady(adoptRemembered);

    /**
     * Every app's app.json, asked for at once: `[{ done, text, waiting }]`, one per entry of
     * `wanted`, read through `appFileOf`.
     *
     * The apps themselves still load strictly one after another, in the same order, each one's
     * scripts in app.json order: an app may call `ACEUIAppLoader.app()` with no name, later
     * roots sit above earlier ones, and apps that depend on each other rely on both. Only the
     * waiting changes. Each request to the game is answered on a later frame of the page, so
     * seventeen app.json files asked for in turn were seventeen frames of nothing between the
     * apps: 1.2 s of the 2.9 s a HUD load took with 17 apps installed, and the same again on
     * every menu page for apps that do not even run there (measured from six sessions' logs,
     * 2026-12-19).
     */
    const fetchAppFiles = function (wanted) {
        return wanted.map(function (item) {
            const slot = { done: false, text: null, waiting: null };
            const had = state.appTexts[item.root + item.name + "/" + APP_FILE];

            // read already by the experiment's plan: there at once, so the app's turn does not wait a frame for it
            if (had) { return { done: true, text: had.text, waiting: null }; }

            fetchText(item.root + item.name + "/" + APP_FILE, function (text) {
                const waiting = slot.waiting;

                slot.done = true;
                slot.text = text;
                slot.waiting = null;

                if (waiting) { waiting(text); }
            });

            return slot;
        });
    };

    /** `onText(text|null)` with an app.json asked for by fetchAppFiles: now when it has answered, else when it does. */
    const appFileOf = function (slot, onText) {
        if (slot.done) {
            onText(slot.text);
        } else {
            slot.waiting = onText;
        }
    };

    /**
     * A PACK: one marker for several apps. A folder whose app.json has an `apps` list is not an
     * app but a list of apps, each in its own folder beside it, exactly as if each had a marker
     * of its own:
     *
     *     ACEUIAppLoader\ringmate\app.json     { "title": "RingMate", "apps": ["ringmate-laps", "ringmate-tyres"] }
     *     Video\ACEUIAppLoader-ringmate.settingspreset
     *
     * (asked for by the author of a pack of seven apps, which needed seven markers, 2026-12-23).
     * What it is held to, and why:
     *
     *   - A PACK IS NOT AN APP. It has no entry in `apps`, no root, no row, no switch; nothing
     *     of its own is loaded, its `scripts` included. So a pack file may carry what a loader
     *     from before packs needs: that loader reads the folder as an app (measured in the game
     *     on 0.29.1: a row in the drawer and its scripts run, unless its `pages` name no page
     *     that exists, when nothing shows in the car). `pages` and `root` are not read either:
     *     the UI APPS tab lists every app from the menus, so a pack is looked into on every page.
     *   - ITS SWITCH IS NEVER ASKED. A player on such an older loader may have switched the
     *     pack's row off; that must not take its apps away after an update.
     *   - AN APP IS LOADED ONCE, however many ways it is found: by a marker of its own, by two
     *     packs, or bundled. One that is known already is left where it is, so a pack shipped
     *     together with the old markers changes nothing about the order.
     *   - ITS APPS LOAD AT THE PACK'S PLACE, in the order listed.
     *   - THE NAMES ARE NEW INPUT. A marker's name is what the file system let it be; a list in a
     *     file is anything. Each is held to the rule for an app's name before a file is asked
     *     for (so nothing but `<name>/app.json` is ever requested), and beyond it: the engine
     *     opens the same folder for a name in other case and for one with a dot at its end
     *     (measured in the game, 2026-12-23), so names are compared without their case and one
     *     ending in a dot is refused. Otherwise one app could be loaded twice under two ids.
     *   - NO PACK IN A PACK, and at most PACK_MAX apps.
     *   - An entry that is not right is left out and said in the log; the rest still load.
     *   - Every other key of a pack file is ignored, so a later loader can give one a meaning.
     */
    const PACK_MAX = 32;

    /** How a name is compared with another: the engine opens one folder for both cases. */
    const nameKey = function (name) { return String(name).toLowerCase(); };

    /** True for what `JSON.parse` gave when it is a pack file: an object with a list under `apps`. */
    const isPack = function (info) {
        return Boolean(info) && typeof info === "object" && !Array.isArray(info) && Array.isArray(info.apps);
    };

    /** The names a pack may load, in its order, each once; what is left out is said in the log. */
    const packMembers = function (name, info, quiet) {
        // Worked out already by the experiment's plan, which says nothing (`quiet`): what the pack leaves out is said
        // here, at the pack's turn, as it always was
        const memo = state.memberMemo[name];
        const kept = [];
        const say = quiet ? function (line) { kept.push(line); } : log;

        if (memo && !quiet) {
            memo.said.forEach(function (line) { log(line); });

            return memo.members.slice();
        }

        const seen = Object.create(null);
        const members = [];
        let over = false;

        seen[nameKey(name)] = true;
        info.apps.forEach(function (item, index) {
            const where = "pack " + name + ": entry " + (index + 1) + " ";

            if (members.length >= PACK_MAX) {
                if (!over) { say("pack " + name + ": more than " + PACK_MAX + " apps listed, the rest left out"); }

                over = true;

                return;
            }

            if (!isAppName(item) || item.charAt(item.length - 1) === ".") {
                say(where + "left out: " + (typeof item === "string" ? "\"" + item + "\" is not a name an app may have" : "not a name"));

                return;
            }

            if (seen[nameKey(item)]) {
                say(where + "left out: \"" + item + "\" is " + (nameKey(item) === nameKey(name) ? "the pack itself" : "listed twice"));

                return;
            }

            seen[nameKey(item)] = true;
            members.push(item);
        });

        if (quiet) { state.memberMemo[name] = { members: members.slice(), said: kept }; }

        return members;
    };

    const loadApp = function (name, root, onDone, slot, onPack, pack) {
        const base = root + name + "/";
        const entry = { name: name, info: null, status: "pending", base: base, builtin: root === BUILTIN_ROOT };
        // asked for already with all the others; on its own when called without (nothing in the library does)
        const ask = slot ? function (onText) { appFileOf(slot, onText); } : function (onText) { fetchText(base + APP_FILE, onText); };

        state.apps.push(entry);
        ask(function (text) {
            const info = text === null ? null : parseJson(text, name + "/" + APP_FILE);
            const styles = info ? listOf(info.styles) : [];
            const scripts = info ? listOf(info.scripts) : [];

            if (!info) {
                entry.status = "missing";
                log("app " + name + ": no " + APP_FILE + ", skipped");
                onDone();

                return;
            }

            entry.info = info;

            // which pack brought it, for whoever lists apps by where they came from
            if (pack) { entry.pack = pack; }

            if (isPack(info)) {
                // (the one rule an app.json is held to that is about the folder: a pack's too)
                if (info.name && info.name !== name) {
                    entry.status = "invalid";
                    log("app " + name + ": " + APP_FILE + " names it \"" + info.name + "\", skipped");
                    onDone();

                    return;
                }

                // not an app: out of the list it was put in while its file was awaited
                state.apps.splice(state.apps.indexOf(entry), 1);

                if (pack || typeof onPack !== "function") {
                    log("pack " + name + ": " + (pack ? "listed by pack " + pack + ", and a pack is not listed by a pack" : "not looked into here") + ", skipped");
                    onDone();
                } else {
                    onPack(packMembers(name, info), info);
                }

                return;
            }

            if (info && typeof info === "object" && !Array.isArray(info) && info.apps !== undefined) {
                log("app " + name + ": \"apps\" in " + APP_FILE + " is not a list, so this is an app and not a pack");
            }

            if (!styles.concat(scripts).every(isFileName)) {
                entry.status = "invalid";
                log("app " + name + ": " + APP_FILE + " lists something that is not a plain file name, skipped");
                onDone();

                return;
            }

            if (info.name && info.name !== name) {
                entry.status = "invalid";
                log("app " + name + ": " + APP_FILE + " names it \"" + info.name + "\", skipped");
                onDone();

                return;
            }

            if (!wantsPage(info)) {
                entry.status = "not-for-this-page";
                onDone();

                return;
            }

            if (skippedHere(name)) {
                entry.status = "switched-off";
                log("app " + name + ": switched off in UI APPS, not loaded on this page");
                onDone();

                return;
            }

            if (info.root !== false && idTaken(name)) {
                entry.status = "invalid";
                log("app " + name + ": the page already has an element with id \"" + name + "\" that is not an app root, skipped");
                onDone();

                return;
            }

            log("app " + name + " " + (info.version || DEV_VERSION) + ": loading " + scripts.length + " script(s), "
                + styles.length + " stylesheet(s)");
            styles.forEach(function (file) { addStylesheet(base + file); });
            watchScriptErrors();
            entry.timed = { at: Date.now(), frame: state.timing.frames, spoke: -1 };
            mountRoot(name, info);
            state.current = entry;
            loadScripts(base, scripts, 0, function (ok, silent) {
                state.current = null;
                state.timing.apps.push({ name: name, scripts: scripts.length, ms: Date.now() - entry.timed.at, frames: state.timing.frames - entry.timed.frame, spoke: entry.timed.spoke });
                entry.status = statusAfter(entry, ok, silent);

                // what its row says, where that error is why it failed (a file that did not arrive is said as it always was)
                if (ok && entry.status === "failed" && entry.error && refused(entry.error)) { entry.problem = problemOf(entry.error); }

                if (silent) {
                    log("app " + name + ": a script gave no answer in time; " + (entry.status === "loaded"
                        ? "the app registered its start all the same, so it counts as loaded"
                        : "the app never registered a start, so it counts as failed"));
                }

                log("app " + name + (entry.status === "loaded" ? " loaded" : " FAILED"));
                onDone();
            });
        });
    };

    /**
     * Whether `window.ACEUIAppLoader` is still this library once every app has loaded; said in
     * the log when it is not. The library keeps the name from being assigned over (core), so
     * this is for an engine that refused that, or a script that went out of its way.
     */
    const nameStillOurs = function () {
        const ours = window.ACEUIAppLoader === ACEUIAppLoader;

        if (!ours) {
            log("window.ACEUIAppLoader no longer holds the loader: another script replaced it, and apps that reach the loader through window get that object instead");
        }

        return ours;
    };

    /** `wanted` is [{ name, root }]: bundled apps first, then the installed apps. */
    const STACK_FRAMES_SHOWN = 2;

    /** " (at <first frames of the stack>)" for a caught error that has one, else "". */
    const thrownAt = function (e) {
        try {
            if (!e || typeof e.stack !== "string") { return ""; }

            const frames = e.stack.split("\n").map(function (line) { return line.trim(); }).filter(function (line) {
                return line.indexOf("at ") === 0;
            });

            return frames.length ? " (" + frames.slice(0, STACK_FRAMES_SHOWN).join(" < ") + ")" : "";
        } catch (ignore) { /* a stack that cannot be read: the message alone */ }

        return "";
    };

    /**
     * Count the page's frames while the apps load, and the longest wait between two: a script's
     * load event comes with a frame, so a page that draws slowly (the HUD while the session is
     * still loading) loads its apps slowly, whatever their size.
     */
    /**
     * Whether the game's own page moved while the apps loaded, and by how much: looked at with every
     * frame from the first app to three seconds after the last. An app that draws before its
     * stylesheet has arrived is an ordinary block beside the game's page, and the game centres the
     * two: the page jumps aside and back (player's recording, 2026-12-28: 94 px for five frames on
     * every menu, with the apps' scripts added together). Nothing here stops that; it is said in the
     * log, in numbers, so that it is seen the day it happens again and not on a recording.
     */
    const pageWatch = { node: null, seen: false, x: 0, y: 0, right: 0, bottom: 0, dx: 0, dy: 0 };

    const watchPage = function () {
        try {
            const container = document.querySelector(CONTAINER_SELECTOR);
            const page = container ? Array.prototype.filter.call(container.children, function (node) { return !node.hasAttribute(APP_ATTR); })[0] : null;

            if (!page) { return; }

            const box = page.getBoundingClientRect();

            if (!(box.width > 0 && box.height > 0)) { return; }

            // another page of the game's in its place is another thing to watch: from where it is
            if (page !== pageWatch.node || !pageWatch.seen) {
                pageWatch.node = page;
                pageWatch.seen = true;
                pageWatch.x = box.left;
                pageWatch.y = box.top;
                pageWatch.right = box.right;
                pageWatch.bottom = box.bottom;

                return;
            }

            // either edge: a page that cannot give way is pushed aside, one that can is squeezed, its left edge where it was
            pageWatch.dx = Math.max(pageWatch.dx, Math.abs(Math.round(box.left - pageWatch.x)), Math.abs(Math.round(box.right - pageWatch.right)));
            pageWatch.dy = Math.max(pageWatch.dy, Math.abs(Math.round(box.top - pageWatch.y)), Math.abs(Math.round(box.bottom - pageWatch.bottom)));
        } catch (ignore) { /* a page with nothing to measure: nothing to say */ }
    };

    /**
     * The apps whose root takes room in the game's row: [{ name, width, height }]. The game's
     * container lays its children out in a row, centred, and an app's root is one of them. A root
     * its app's stylesheet takes out of the row (position: absolute or fixed) or leaves empty takes
     * no room; any other pushes the game's own page aside for as long as it is there.
     */
    const rootsInRow = function () {
        const container = document.querySelector(CONTAINER_SELECTOR);

        if (!container) { return []; }

        return Array.prototype.filter.call(container.children, function (node) { return node.hasAttribute(APP_ATTR); }).map(function (node) {
            const style = window.getComputedStyle(node);
            const box = node.getBoundingClientRect();
            const inRow = style.display !== "none" && style.position !== "absolute" && style.position !== "fixed";

            return inRow && box.width >= 1 ? { name: node.getAttribute(APP_ATTR), width: Math.round(box.width), height: Math.round(box.height) } : null;
        }).filter(Boolean);
    };

    const countFrames = function () {
        const timing = state.timing;

        if (timing.counting || typeof window.requestAnimationFrame !== "function") { return; }

        const tick = function () {
            if (!timing.counting) { return; }

            const now = Date.now();

            timing.frames += 1;
            timing.longest = Math.max(timing.longest, now - timing.last);
            timing.last = now;
            watchPage();
            window.requestAnimationFrame(tick);
        };

        watchPage();
        timing.counting = true;
        timing.started = Date.now();
        timing.last = timing.started;
        window.requestAnimationFrame(tick);
    };

    const TIMING_SLOWEST = 5;

    /** One line of how the loading went, and the whole of it kept (`loader.timing`) for whoever wants each app's. */
    const logTiming = function () {
        const timing = state.timing;

        timing.counting = false;
        timing.ms = timing.started ? Date.now() - timing.started : 0;

        if (!timing.apps.length) { return; }

        const slowest = timing.apps.slice().sort(function (a, b) { return b.ms - a.ms; }).slice(0, TIMING_SLOWEST).map(function (app) {
            return app.name + " " + app.ms + " ms (" + app.frames + " frame(s)" + (app.spoke >= 0 ? ", running after " + app.spoke + " ms" : "") + ")";
        });

        log("load times: " + timing.apps.length + " app(s) in " + timing.ms + " ms over " + timing.frames + " frame(s), the longest wait for a frame "
            + timing.longest + " ms; slowest: " + slowest.join(", "));
    };

    /**
     * The moments after the apps have loaded: how many frames the page drew and the longest it
     * waited for one. Loaded one after another, the apps' own first work is spread over seconds;
     * added together it falls into one frame, which is felt as a stall (player, 2026-12-28: "a
     * hang for like a second" coming back from the pause menu with the experiment on). One line,
     * the same either way, so the two can be compared.
     */
    const TIMING_AFTER_MS = 3000;

    const countAfter = function () {
        const after = { frames: 0, longest: 0, last: Date.now(), on: true };
        const tick = function () {
            if (!after.on) { return; }

            const now = Date.now();

            after.frames += 1;
            after.longest = Math.max(after.longest, now - after.last);
            after.last = now;
            watchPage();
            window.requestAnimationFrame(tick);
        };

        if (typeof window.requestAnimationFrame !== "function" || !state.timing.apps.length) { return; }

        state.timing.after = after;
        window.requestAnimationFrame(tick);
        window.setTimeout(function () {
            after.on = false;
            watchPage();
            log("load times, the " + (TIMING_AFTER_MS / MS_PER_S) + " s after: " + after.frames + " frame(s), the longest wait for a frame " + after.longest + " ms"
                + (pageWatch.seen ? "; the game's page moved " + pageWatch.dx + " px sideways and " + pageWatch.dy + " px up or down since the apps began to load" : ""));
            ACEUIAppLoader.safely("roots in the game's row", function () {
                const inRow = rootsInRow();

                if (inRow.length) {
                    log("[layout] " + inRow.length + " app(s) take room beside the game's page and push it aside: "
                        + inRow.map(function (root) { return root.name + " (" + root.width + " x " + root.height + " px)"; }).join(", "));
                }
            });
        }, TIMING_AFTER_MS);
    };

    const loadApps = function (wanted, index, slots) {
        if (index === 0) { ACEUIAppLoader.safely("load times", countFrames); }

        // between two apps too, not only with every frame: an engine that draws few frames while it loads still has the page looked at
        watchPage();

        if (index >= wanted.length) {
            const waiting = state.readyCallbacks;

            ACEUIAppLoader.safely("load times", logTiming);
            ACEUIAppLoader.safely("stylesheets put ahead", dropUnusedStyles);
            ACEUIAppLoader.safely("load times after", countAfter);

            // the experiment is over with the last app: what is added from here on is added as it always was
            if (state.together) {
                if (state.together.left > 0) { tripTogether(state.together.left + " script(s) that were added were never asked for by an app's turn"); }

                state.together = null;
            }

            state.done = true;
            state.readyCallbacks = [];
            const readyAt = Date.now();

            // each on its own: one app's callback that throws must not cost the others theirs, nor the page its app drawer
            waiting.forEach(function (cb) {
                try {
                    cb(state.apps);
                } catch (e) {
                    // with where it was thrown: uncaught, the engine printed that; caught here, it has to be said
                    log("a ready callback failed: " + ACEUIAppLoader.errorText(e) + thrownAt(e));
                }
            });

            // what is done once every app has loaded (the drawer is built here) is one piece of work in one frame: how long
            if (state.timing.apps.length) {
                state.timing.ready = Date.now() - readyAt;
                log("load times, what waited for every app (" + waiting.length + " callback(s), the app drawer among them): " + state.timing.ready + " ms");
            }
            ACEUIAppLoader.safely("name check", nameStillOurs);

            return;
        }

        const item = wanted[index];
        const next = function () { loadApps(wanted, index + 1, slots); };

        loadApp(item.name, item.root, next, slots ? slots[index] : null, function (members, info) {
            // every app there is to load, loaded already or still to come: one of those is left where it is
            const known = Object.create(null);

            wanted.forEach(function (other) { known[nameKey(other.name)] = true; });

            const fresh = members.filter(function (member) { return !known[nameKey(member)]; });
            const items = fresh.map(function (member) { return { name: member, root: item.root, pack: item.name }; });

            log("pack " + item.name + ": " + fresh.length + " app(s)" + (fresh.length ? ": " + fresh.join(", ") : "")
                + (members.length > fresh.length ? "; known already: " + members.filter(function (member) { return known[nameKey(member)]; }).join(", ") : ""));
            state.packs.push({ name: item.name, title: typeof info.title === "string" && info.title ? info.title : item.name, author: typeof info.author === "string" ? info.author : "", apps: fresh.slice(), listed: members.slice() });

            // asked for at once, as the first round was; then each in its turn, after the pack and before what follows it
            if (slots) { Array.prototype.splice.apply(slots, [index + 1, 0].concat(fetchAppFiles(items))); }

            Array.prototype.splice.apply(wanted, [index + 1, 0].concat(items));
            next();
        }, item.pack || "");
    };

    /**
     * What to load, from the two sources: the apps bundled in the package and the apps
     * installed loosely. An installed app of the same name replaces the bundled app
     * rather than joining it -- same name, same root element, and only one can have it --
     * and that is the supported way to work on a bundled app: install it loose, reload,
     * and the loose copy is what runs. Bundled apps come first so the rest of the page
     * has the developer tools before anything else starts.
     */
    const merge = function (apps, names) {
        const loose = names.map(function (name) { return { name: name, root: ROOT }; });
        const kept = apps.filter(function (entry) {
            const overridden = names.indexOf(entry.name) >= 0;

            if (overridden) {
                log(entry.name + ": installed copy overrides the bundled "
                    + (entry.version || DEV_VERSION));
            }

            return !overridden;
        });

        return kept.map(function (entry) {
            return { name: entry.name, root: BUILTIN_ROOT };
        }).concat(loose);
    };

    const noticeText = function (built, running) {
        return "ACE UI App Loader was built for game " + built + " but this is " + running
            + ". If the HUD or the menus look wrong, delete ACEUIAppLoader.kspkg from Saved Games\\ACE\\mods"
            + " and install the release for this game version. Click to dismiss.";
    };

    /**
     * A strip across the top of the HUD, in the loader's own red, gone with a click. The
     * one thing a stale package can still do for the player is tell them what it is: the
     * two stock files it carries are the old game's, and if the HUD around this notice
     * looks wrong, that is why. Inline styles, like every surface the loader draws.
     */
    const showMoved = function (built, running) {
        const dom = ACEUIAppLoader.dom;
        const notice = dom.make("div", {
            position: "fixed",
            left: "0",
            right: "0",
            top: "0",
            padding: "0.5rem 1rem",
            background: dom.THEME.accent,
            color: dom.THEME.white,
            fontFamily: dom.THEME.font,
            fontSize: "0.8rem",
            textAlign: "center",
            zIndex: NOTICE_Z_INDEX,
            cursor: "pointer"
        }, noticeText(built, running));

        notice.setAttribute(NOTICE_ATTR, "");
        notice.addEventListener("click", function () {
            if (notice.parentNode) { notice.parentNode.removeChild(notice); }
        });
        document.body.appendChild(notice);

        return notice;
    };

    /** Take the red strip off the HUD if it is showing; how many were removed. For the option being switched off in the car. */
    const hideMoved = function () {
        const shown = ACEUIAppLoader.toArray(document.querySelectorAll("[" + NOTICE_ATTR + "]"));

        shown.forEach(function (notice) {
            if (notice.parentNode) { notice.parentNode.removeChild(notice); }
        });

        return shown.length;
    };

    /** The release a version string names: "0.9.1" of "0.9.1+release.6", or of "0.9.1". */
    const releaseOf = function (version) {
        return String(version).split(VERSION_BUILD_SEPARATOR)[0];
    };

    /** The series a version belongs to: "0.10" of "0.10.2+release.122". A patch stays inside one. */
    const SERIES_PARTS = 2;
    const VERSION_PART_SEPARATOR = ".";

    const seriesOf = function (version) {
        return releaseOf(version).split(VERSION_PART_SEPARATOR).slice(0, SERIES_PARTS).join(VERSION_PART_SEPARATOR);
    };

    /**
     * The loader's own options, in the game's storage (every page, saved to disk) and in
     * localStorage (read at once, for the rest of the session): `{ updateBar }`, whether a game
     * update that left this package behind may put the red strip on the HUD. On by default.
     */
    const OPTIONS_STORE_KEY = "aceuiapploader.options";
    const OPTIONS_LOCAL_KEY = "aceloader.options";

    const storedOptions = function () {
        const persist = ACEUIAppLoader.persist;
        const fromStore = persist.storeLoaded() ? persist.readStore(OPTIONS_STORE_KEY) : null;
        const found = fromStore || persist.readLocal(OPTIONS_LOCAL_KEY);

        return found && typeof found === "object" ? found : {};
    };

    const updateBarOn = function () {
        return storedOptions().updateBar !== false;
    };

    const setUpdateBar = function (on) {
        const persist = ACEUIAppLoader.persist;
        const options = Object.assign({}, storedOptions(), { updateBar: Boolean(on) });

        persist.writeLocal(OPTIONS_LOCAL_KEY, options);

        // only once the engine has filled the container: see the drawer's switches
        if (persist.storeLoaded()) { persist.writeStore(OPTIONS_STORE_KEY, options); }

        return options.updateBar;
    };

    /** The experiment of adding every app's scripts at once (planTogether): on only when it was switched on, and not known is off. */
    /** What it is for a player who has never touched the switch. Off, while it is an experiment. */
    const TOGETHER_DEFAULT = false;

    const togetherOn = function () {
        const local = ACEUIAppLoader.persist.readLocal(OPTIONS_LOCAL_KEY);
        const stored = storedOptions().together;

        // switched off in this session (by hand, or by itself) and the game's storage not written yet: off
        if (local && local.together === false) { return false; }

        return typeof stored === "boolean" ? stored : TOGETHER_DEFAULT;
    };

    /** Why it switched itself off, when it did (what was out of step), or "": for whoever shows the switch. */
    const togetherWhy = function () {
        const options = storedOptions();

        return options.together === false && typeof options.togetherOff === "string" ? options.togetherOff : "";
    };

    /** How many scripts the experiment adds at a time: what was asked for with `setTogether(true, n)`, else TOGETHER_GROUP; 0 is all at once. */
    // Twelve: measured in game (2026-12-28, 36 scripts on the HUD) 3 at a time took 2.07 s, 6 took 1.18 s, 12 took 0.63 s and
    // all at once 0.27 s, and the longest wait for a frame was 330 to 360 ms with 3 and with 6 alike: the page draws that
    // slowly as a session comes back whatever is added, so a smaller group buys nothing and costs a slow frame each. All at
    // once put the scripts' own work (140 ms) on top of one such frame, which was felt.
    const TOGETHER_GROUP = 12;

    const togetherGroup = function () {
        const asked = storedOptions().togetherGroup;

        return typeof asked === "number" && asked >= 0 && isFinite(asked) ? Math.floor(asked) : TOGETHER_GROUP;
    };

    /**
     * Switch the experiment on or off, from the next page on. Off: `why`, when it switched itself off, is kept beside
     * it. On: a number in its place is how many scripts are added at a time (0: all at once); none given, as it was.
     */
    const setTogether = function (on, why) {
        const persist = ACEUIAppLoader.persist;
        const options = Object.assign({}, storedOptions(), { together: Boolean(on), togetherOff: on ? "" : String(why || "") });

        if (on && typeof why === "number") { options.togetherGroup = why; }

        persist.writeLocal(OPTIONS_LOCAL_KEY, options);

        if (persist.storeLoaded()) { persist.writeStore(OPTIONS_STORE_KEY, options); }

        return options.together;
    };

    /** The option can be read for real: this session's copy is there, or the game's storage has loaded (or does not exist). */
    const optionsKnown = function () {
        const persist = ACEUIAppLoader.persist;

        return persist.readLocal(OPTIONS_LOCAL_KEY) !== null || persist.storeLoaded() || !persist.storePresent();
    };

    /**
     * How far the game has moved from the build this package was made for: GAME_SAME,
     * GAME_PATCHED (another release of the same series, 0.10.1 -> 0.10.2) or GAME_MOVED_ON
     * (another series, 0.10 -> 0.11); GAME_SAME too while either version is unknown.
     */
    const GAME_SAME = "same";
    const GAME_PATCHED = "patched";
    const GAME_MOVED_ON = "moved on";

    const gameMove = function () {
        const built = ACEUIAppLoader.builtFor;
        const model = window.ModelUIState;
        const running = model && typeof model.game_version === "string" && model.game_version ? model.game_version : null;

        if (!built || !running || releaseOf(running) === releaseOf(built)) { return GAME_SAME; }

        return seriesOf(running) === seriesOf(built) ? GAME_PATCHED : GAME_MOVED_ON;
    };

    /** The version the game publishes on ModelUIState, or null until the model is filled in. */
    const runningGameVersion = function () {
        const model = window.ModelUIState;

        return model && typeof model.game_version === "string" && model.game_version ? model.game_version : null;
    };

    /**
     * Say so when the package was built for a different game build -- in the log, and on
     * the HUD itself.
     *
     * The override this library arrives through is resolved against the base package's
     * whole file table, so a game update can leave the package loading nothing at all;
     * worse, the two stock files the package carries are the OLD game's, so a stale
     * package that still wins can leave the HUD blank or every page broken. Neither
     * symptom says what it is. `builtFor` is stamped in by the build; the game publishes
     * its own version on ModelUIState, which is registered well before this runs.
     * Returns whether they differ.
     *
     * The strip is for a game that has moved on to another series (0.10 -> 0.11), where the
     * stock pages do change. A patch inside a series (0.10.1 -> 0.10.2) changed nothing this
     * package carries when it was measured (2026-12-18), and a red strip on every HUD after
     * every small patch teaches players to ignore it: a patch is said in the log and on the UI
     * APPS tab instead. The player can switch the strip off altogether (`setUpdateBar`).
     */
    const warnIfGameMoved = function () {
        const built = ACEUIAppLoader.builtFor;
        const running = runningGameVersion();
        const moved = Boolean(built && running && releaseOf(running) !== releaseOf(built));

        if (moved) {
            log("built for game " + built + " but running on " + running
                + ": rebuild the package if anything is missing");

            if (ACEUIAppLoader.page === HUD_PAGE && document.body && gameMove() === GAME_MOVED_ON && updateBarOn()) { showMoved(built, running); }
        }

        return moved;
    };

    /**
     * The model objects exist before this runs, but the stock bundle fills them in from
     * its per-frame sync, which has not happened yet at DOMContentLoaded -- so the version
     * can be missing for the first frames, and a check made once there would silently say
     * nothing. Look until it is there, then compare once. Returns what the comparison said,
     * or false while it is still waiting.
     */
    const watchGameVersion = function (deadline) {
        if (!ACEUIAppLoader.builtFor) { return false; }

        // the option that may switch the strip off is in the game's storage, which fills a moment after the page loads
        if (runningGameVersion() !== null && (optionsKnown() || Date.now() >= deadline)) { return warnIfGameMoved(); }

        if (Date.now() < deadline) {
            window.setTimeout(function () { watchGameVersion(deadline); }, GAME_VERSION_POLL_MS);
        }

        return false;
    };

    /** What the build stamps on each copy of the library: which of the two ways in it is. */
    const VIA_HOST = "cohtml";
    const VIA_PAGE = "page";

    /** Scripts the stock HUD page and the loader put on the page; anything else is another mod's. */
    const KNOWN_SCRIPTS = ["js/cohtml.js", "js/components.js", ROOT, BUILTIN_ROOT];

    /**
     * Which of the package's two ways in reached this page: `{ known, cohtml, page, pageCopy, standIn }`.
     *
     * Either is enough for the loader to run in the car. Only the cohtml.js one puts it on
     * the menus, so without it there is no UI APPS tab and no app on a menu page. Losing one
     * is not a fault in itself: the game picks between files of the same name by a sort that
     * other packages in the mods folder tip, and a mod that replaces the same file takes it
     * outright. `known` is false on a page not built by build_loader (a test or preview page).
     */
    const ways = function () {
        const via = ACEUIAppLoader.via;
        const known = via === VIA_HOST || via === VIA_PAGE;

        return {
            known: known,
            cohtml: via === VIA_HOST,
            // the page's copy runs second and only leaves a mark when the library was there already
            page: via === VIA_PAGE || ACEUIAppLoader.pageRoute === true,
            // the version of the page's copy when it found the library there (0.29.1 on), else null: another
            // version than this one means the library running came from a file this package did not install
            pageCopy: typeof ACEUIAppLoader.pageCopy === "string" ? ACEUIAppLoader.pageCopy : null,
            // member names of another mod's stand-in under the loader's name that this library replaced, else null
            standIn: Array.isArray(ACEUIAppLoader.standIn) ? ACEUIAppLoader.standIn.slice() : null
        };
    };

    /** `src` of every script on the page that is neither the game's nor the loader's, for the log. */
    const otherScripts = function () {
        return ACEUIAppLoader.toArray(document.querySelectorAll("script[src]")).map(function (node) {
            return node.getAttribute("src") || "";
        }).filter(function (src) {
            return src && !KNOWN_SCRIPTS.some(function (known) { return src.indexOf(known) >= 0; });
        });
    };

    /** On the HUD, say which ways in arrived and what else is on the page: what a bug report needs. */
    const logWays = function () {
        const arrived = ways();

        // on any page, and on one the build did not make: another mod's stand-in was under the loader's name
        if (arrived.standIn) {
            // which cohtml.js the game uses is only known on a page the build made, and only said when this copy
            // is not the one that came through it (review, 2026-12-20: it was said regardless). Whose it is
            // instead is not known: usually that mod's, but the game's own when ours lost the lookup
            log("another mod had put its own object under the name ACEUIAppLoader on this page (with: " + (arrived.standIn.join(", ") || "nothing listed")
                + "); the loader replaced it."
                + (arrived.known && !arrived.cohtml ? " The loader's own js/cohtml.js is not the one the game uses, so the menus have no loader" : ""));
        }

        if (ACEUIAppLoader.page !== HUD_PAGE || !arrived.known) { return; }

        const others = otherScripts();

        log("ways in: cohtml.js " + (arrived.cohtml ? "yes" : "no") + ", hud.html " + (arrived.page ? "yes" : "no"));

        if (!arrived.cohtml) {
            log("running in the car only: without cohtml.js the menus have no loader, so no UI APPS tab and no apps on menu pages");
        }

        if (others.length) { log("other scripts on this page: " + others.join(", ")); }
    };

    /**
     * The loader's first line on a page. The build stamps how many table records each override
     * carries: the primary and the alternate release differ in nothing else a log could show.
     * Tools outside the game read this line and the "built for game" one (a SimHub plugin
     * that installs the loader does, 2026-12-24): their wording is pinned in the contract tests.
     */
    const bootLine = function () {
        return "loader " + ACEUIAppLoader.VERSION + " on /" + ACEUIAppLoader.page
            + (ACEUIAppLoader.records ? " (" + ACEUIAppLoader.records + " records)" : "");
    };

    const start = function () {
        log(bootLine());
        ACEUIAppLoader.safely("ways in", logWays);
        watchGameVersion(Date.now() + GAME_VERSION_WAIT_MS);
        state.filtering = hideMarkersFromStock();

        if (rawOn && !state.filtering) {
            log("could not wrap engine.on; markers will show in the video presets menu");
        }

        // Both sources are asked at once and loading waits for the pair. Asking in turn
        // would put a file read in front of the preset list, which is an engine round trip
        // with a 1.5 s timeout behind it and the slower of the two by far; and the bundled
        // apps are in our own package, so they arrive whatever the engine does or does not
        // answer.
        let apps = null;
        let installed = null;
        const begin = function () {
            if (apps === null || installed === null) { return; }

            const wanted = merge(apps, installed);

            if (!wanted.length) { log("nothing to load"); }

            // asked for now, not after the wait for the switches: the answers are there by the time the first app is due
            const slots = fetchAppFiles(wanted);

            whenSwitchesKnown(function () {
                // an experiment, off unless switched on; read here, where the stores it is kept in have been waited for
                if (ACEUIAppLoader.safely("[together] the option", togetherOn) === true) {
                    planTogether(wanted, slots, function () { loadApps(wanted, 0, slots); });

                    return;
                }

                loadApps(wanted, 0, slots);
            });
        };

        bundled(function (list) {
            apps = list;

            if (list.length) {
                log("bundled: " + list.length + " app(s)");
            }

            begin();
        });

        discover(function (names, source) {
            state.source = source;
            installed = names;

            if (source !== "none") {
                log(source + ": " + names.length + " app(s)");
            }

            begin();
        });
    };

    /** Runs after all apps for this page have been processed -- now, if that already happened. */
    const ready = function (callback) {
        if (state.done) {
            callback(state.apps);

            return;
        }

        state.readyCallbacks.push(callback);
    };

    /** "presets" (the game listed the markers) or "none" (no engine or no answer); "" until discovered. */
    const source = function () {
        return state.source;
    };

    /** True when stock handlers for the preset list get the marker-free copy. */
    const filtering = function () {
        return state.filtering;
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }

    return {
        ROOT: ROOT,
        BUILTIN_ROOT: BUILTIN_ROOT,
        BUILTIN_INDEX: BUILTIN_INDEX,
        APP_FILE: APP_FILE,
        DEFAULT_PAGES: DEFAULT_PAGES,
        PRESET_REQUEST: PRESET_REQUEST,
        PRESET_RESPONSE: PRESET_RESPONSE,
        MARKER_PREFIX: MARKER_PREFIX,
        MARKER_EXT: MARKER_EXT,
        PRESET_TIMEOUT_MS: PRESET_TIMEOUT_MS,
        PRESET_RETRY_MS: PRESET_RETRY_MS,
        SWITCH_WAIT_MS: SWITCH_WAIT_MS,
        skippedHere: skippedHere,
        HUD_PAGE: HUD_PAGE,
        NOTICE_ATTR: NOTICE_ATTR,
        CONTAINER_SELECTOR: CONTAINER_SELECTOR,
        APP_ATTR: APP_ATTR,
        MOUNTED_ATTR: MOUNTED_ATTR,
        DEV_VERSION: DEV_VERSION,
        apps: state.apps,
        packs: state.packs,
        timing: state.timing,
        pageWatch: pageWatch,
        watchPage: watchPage,
        rootsInRow: rootsInRow,
        raise: raise,
        raised: raised,
        raisedWidgets: raisedWidgets,
        lowerWidgets: function () { ACEUIAppLoader.safely("[loader] lowering the game's widgets", function () { lowerWidgets(); raiseSave(); }); },
        restoreRaised: restoreRaised,
        togetherOn: togetherOn,
        setTogether: setTogether,
        togetherGroup: togetherGroup,
        togetherWhy: togetherWhy,
        TOGETHER_DEFAULT: TOGETHER_DEFAULT,
        PACK_MAX: PACK_MAX,
        app: app,
        adoptRemembered: adoptRemembered,
        source: source,
        filtering: filtering,
        isMarker: isMarker,
        isAppName: isAppName,
        markerNames: markerNames,
        discover: discover,
        idTaken: idTaken,
        warnIfGameMoved: warnIfGameMoved,
        onScriptError: onScriptError,
        watchScriptErrors: watchScriptErrors,
        entryOfScript: entryOfScript,
        bootLine: bootLine,
        gameMove: gameMove,
        seriesOf: seriesOf,
        updateBarOn: updateBarOn,
        setUpdateBar: setUpdateBar,
        GAME_SAME: GAME_SAME,
        GAME_PATCHED: GAME_PATCHED,
        GAME_MOVED_ON: GAME_MOVED_ON,
        OPTIONS_STORE_KEY: OPTIONS_STORE_KEY,
        OPTIONS_LOCAL_KEY: OPTIONS_LOCAL_KEY,
        releaseOf: releaseOf,
        watchGameVersion: watchGameVersion,
        showMoved: showMoved,
        hideMoved: hideMoved,
        optionsKnown: optionsKnown,
        withoutMarkers: withoutMarkers,
        isFileName: isFileName,
        merge: merge,
        ready: ready,
        enabled: enabled,
        isDeveloper: isDeveloper,
        defaultShow: defaultShow,
        SHOW_VALUES: SHOW_VALUES,
        activate: activate,
        deactivate: deactivate,
        running: running,
        widgetsOf: widgetsOf,
        askWidgets: askWidgets,
        HUD_ID_PREFIX: HUD_ID_PREFIX,
        ways: ways,
        nameStillOurs: nameStillOurs,
        logWays: logWays,
        thrownAt: thrownAt,
        loadScripts: loadScripts,
        statusAfter: statusAfter,
        LOAD_TIMEOUT_MS: LOAD_TIMEOUT_MS,
        LOAD_STEP_MS: LOAD_STEP_MS,
        LOAD_LAST_LOOK_MS: LOAD_LAST_LOOK_MS,
        otherScripts: otherScripts,
        addStylesheet: addStylesheet,
        addScript: addScript
    };
}());

/* Convenience aliases so apps can stay on the flat `ACEUIAppLoader.*` API. */
ACEUIAppLoader.ROOT = ACEUIAppLoader.loader.ROOT;
ACEUIAppLoader.apps = ACEUIAppLoader.loader.apps;
ACEUIAppLoader.app = ACEUIAppLoader.loader.app;
ACEUIAppLoader.ready = ACEUIAppLoader.loader.ready;
ACEUIAppLoader.addStylesheet = ACEUIAppLoader.loader.addStylesheet;
ACEUIAppLoader.addScript = ACEUIAppLoader.loader.addScript;
