/* The samples of docs/reference/loader-reference.md, run word for word (see kit.js), on a list of apps put into the loader's own record for the length of a case. */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const A = ACEUIAppLoader, L = A.loader;
    const entries = [
        { name: "alpha", status: "loaded", info: { title: "Alpha", version: "1.2.0" }, base: "ACEUIAppLoader/alpha/" },
        { name: "rm-laps", status: "loaded", info: { title: "Laps" }, base: "x/", pack: "ringmate" },
        { name: "broken", status: "invalid", info: null, base: "y/" },
        { name: "off", status: "switched-off", info: { title: "Off", version: "0.1.0" }, base: "z/" }
    ];
    const withApps = function (body) {
        const hadApps = L.apps.slice(), hadPacks = L.packs.slice(), hadReady = A.ready;

        L.apps.length = 0; entries.forEach(function (entry) { L.apps.push(entry); });
        L.packs.push({ name: "ringmate", title: "RingMate", apps: ["rm-laps"], listed: ["rm-laps"] });
        A.ready = function (fn) { fn(L.apps); };
        try { body(); } finally {
            A.ready = hadReady;
            L.apps.length = 0; hadApps.forEach(function (entry) { L.apps.push(entry); });
            L.packs.length = 0; hadPacks.forEach(function (pack) { L.packs.push(pack); });
        }
    };

    t("loader reference, the simple example: the apps that loaded are named, and an app that is not running is done without", function () {
        withApps(function () {
            const lines = [];

            run(S.simple, { me: { log: function (text) { lines.push(text); } } }, []);
            eq(lines.join("|"), "2 app(s) loaded: alpha, rm-laps|Pedal Graph is not running: showing our own pedal bars");
        });
    });

    t("loader reference, the advanced example: the extras asked for from the app's own folder, a report of every app, and the profiler used only while it runs", function () {
        withApps(function () {
            const hadScript = A.addScript, hadSheet = A.addStylesheet;
            const asked = [];
            const lines = [];
            const done = [];
            let answer = true;

            A.addStylesheet = function (url) { asked.push("css " + url); };
            A.addScript = function (url, onDone) { asked.push("js " + url); onDone(answer); };
            try {
                const got = run(S.advanced, { me: { base: "ACEUIAppLoader/myapp/", log: function (text) { lines.push(text); } } }, ["loadExtras", "report", "withProfiler"]);

                got.loadExtras(function (ok) { done.push(ok); });
                answer = false;
                got.loadExtras(function (ok) { done.push(ok); });
                eq(asked.slice(0, 2).join("|"), "css ACEUIAppLoader/myapp/extras.css|js ACEUIAppLoader/myapp/extras.js");
                eq(done.join(","), "true,false"); eq(lines.join("|"), "the extras did not load");

                const report = got.report();

                eq(report.slice(0, 4).join("|"), "alpha 1.2.0: loaded|rm-laps: loaded (pack ringmate)|broken: invalid|off 0.1.0: switched-off");
                eq(report[4], "packs: RingMate");
                eq(report[5], "game since this loader was built: " + L.GAME_SAME, "neither version is known on a test page");
                eq(report.length, 6, "and how the loader got in is not known here, so nothing is said of it");

                // no profiler in this list: not used
                let used = 0;

                eq(got.withProfiler(function () { used += 1; }), false); eq(used, 0);
            } finally { A.addScript = hadScript; A.addStylesheet = hadSheet; }
        });
    });

    H.finish([]);
}());
