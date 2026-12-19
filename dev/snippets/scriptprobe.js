/*
 * scriptprobe.js -- can an app's scripts be asked for together and still run in order?
 * Dev console, in a session:
 *
 *     .run scriptprobe
 *
 * A few seconds; it ends with "[scriptprobe] done". Nothing is changed or saved.
 *
 * Why. The loader adds an app's scripts one at a time and waits for each, because they
 * must run in app.json order and the loader must know whose script is running. Each one is
 * answered on a later frame of the page, so 29 scripts are 29 frames or more: 1.6 s of a
 * 2.9 s HUD load with 17 apps (2026-12-19). A browser can do better: script elements added
 * together with `async = false` are fetched at once and still run in the order they were
 * added, and `document.currentScript` says which one is running. Whether this engine does
 * either is not written anywhere, so this asks it, with three small files beside this one
 * (the first far larger than the others, so arrival order and added order differ):
 *
 *   1. one after another, as the loader does today -- the time to beat;
 *   2. together with `async = false` -- order kept? how long?
 *   3. together as added (`async` left alone) -- order kept? how long?
 *
 * and in each, what `document.currentScript` was while the file ran.
 */
(function () {
    const log = function (text) { console.log("[scriptprobe] " + text); };

    const lib = window.ACEUIAppLoader;
    const BASE = (lib && lib.ROOT ? lib.ROOT : "ACEUIAppLoader/") + "snippets/";
    const FILES = ["scriptprobe-a.js", "scriptprobe-b.js", "scriptprobe-c.js"];
    const WANT = "a,b,c";
    const WAIT_MS = 4000;
    const ROUNDS = 3;

    /** Add one script; `done(ok)` when it has loaded or failed. `ordered`: true, false, or null to leave `async` alone. */
    const add = function (file, ordered, done) {
        const script = document.createElement("script");

        if (ordered !== null) { script.async = !ordered; }

        script.src = BASE + file;
        script.onload = function () { done(true); };
        script.onerror = function () { done(false); };
        document.body.appendChild(script);

        return script;
    };

    const report = function (label, started, added) {
        const ran = (window.__scriptprobe || []).map(function (entry) { return entry.file; }).join(",");
        const current = (window.__scriptprobe || []).map(function (entry) { return entry.current === null ? "none" : entry.current.split("/").pop(); }).join(",");

        log(label + ": ran " + (ran || "nothing") + (ran === WANT ? " (in order)" : " (NOT in the order added)") + " in " + (Date.now() - started) + " ms"
            + "; document.currentScript while each ran: " + current);
        added.forEach(function (script) { if (script.parentNode) { script.parentNode.removeChild(script); } });
    };

    /** One after another, each added when the one before has loaded. */
    const inTurn = function (label, then) {
        const started = Date.now();
        const added = [];
        const step = function (index) {
            if (index >= FILES.length) {
                report(label, started, added);
                then();

                return;
            }

            added.push(add(FILES[index], null, function () { step(index + 1); }));
        };

        window.__scriptprobe = [];
        step(0);
    };

    /** All added in the same moment. */
    const together = function (label, ordered, then) {
        const started = Date.now();
        const added = [];
        let left = FILES.length;
        let finished = false;
        const finish = function () {
            if (finished) { return; }

            finished = true;
            report(label, started, added);
            then();
        };

        window.__scriptprobe = [];
        FILES.forEach(function (file) {
            added.push(add(file, ordered, function () {
                left -= 1;

                if (left === 0) { finish(); }
            }));
        });
        window.setTimeout(finish, WAIT_MS);
    };

    const round = function (index) {
        if (index >= ROUNDS) {
            window.__scriptprobe = [];
            log("done");

            return;
        }

        inTurn("round " + (index + 1) + ", one after another (today)", function () {
            together("round " + (index + 1) + ", together, async = false", true, function () {
                together("round " + (index + 1) + ", together, async left alone", null, function () {
                    round(index + 1);
                });
            });
        });
    };

    log("start: three files from " + BASE + ", " + ROUNDS + " rounds; document.currentScript here is "
        + (document.currentScript ? document.currentScript.getAttribute("src") : "none"));
    round(0);
}());
