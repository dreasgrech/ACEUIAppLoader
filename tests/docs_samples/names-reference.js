/* The samples of docs/reference/names-reference.md, run word for word (see kit.js). What is remembered is put there through the part's own `run`, with the game's storage stood in for. */
(function () {
    const H = window.__harness, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample, later = window.__sampleCase;
    const A = ACEUIAppLoader, N = A.names;
    const app = function (name, title, author) { const info = { title: title }; if (author) { info.author = author; } return { name: name, status: "loaded", info: info }; };
    const list = [app("timer", "Lap Timer Pro", "Bob"), app("tel", "Race Telemetry"), app("calm", "Calm"), app("rm-laps", "Laps"), { name: "broken", status: "invalid", info: null }];
    const had = { read: A.persist.readStore, write: A.persist.writeStore, available: A.notify.available };

    // what was there a restart ago: Alice's timer, and a telemetry app under another title
    A.persist.readStore = function () { return { v: 1, apps: { timer: { t: "Lap Timer", a: "Alice" }, tel: { t: "ACE UI Telemetry", a: "" }, calm: { t: "Calm", a: "" } } }; };
    A.persist.writeStore = function () { return true; };
    A.notify.available = function () { return false; };
    N.run(list);
    A.persist.readStore = had.read; A.persist.writeStore = had.write; A.notify.available = had.available;

    later("names reference, the simple example: said for an app that replaced another author's, and for no other", function () {
        const lines = [];
        const log = function (text) { lines.push(text); };

        run(S.simple, { me: { name: "timer", log: log } }, []);
        run(S.simple, { me: { name: "tel", log: log } }, []);
        run(S.simple, { me: { name: "calm", log: log } }, []);
        run(S.simple, { me: { name: "never-seen", log: log } }, []);
        eq(lines.join("|"), "this install had \"Lap Timer\" by Alice before: its saved options may not fit");
    }).then(function () {
        return later("names reference, the advanced example: who each app says it is, the pack's author counted, and what each replaced", function () {
            const hadReady = A.ready, hadTimeout = window.setTimeout;
            const packs = A.loader.packs.slice();
            let shown = null;

            A.loader.packs.push({ name: "ringmate", title: "RingMate", author: "Ring Maker", apps: [], listed: ["rm-laps"] });
            A.ready = function (fn) { fn(list); };
            window.setTimeout = function (fn, ms) { eq(ms, 1000); fn(); return 1; };
            try {
                run(S.advanced, { show: function (lines) { shown = lines; } }, ["describe"]);
            } finally {
                A.ready = hadReady; window.setTimeout = hadTimeout;
                A.loader.packs.length = 0; packs.forEach(function (pack) { A.loader.packs.push(pack); });
            }

            eq(shown.join("\n"), [
                "Lap Timer Pro by Bob, replaced Lap Timer by Alice",
                "Race Telemetry (no author named), once called ACE UI Telemetry",
                "Calm (no author named)",
                "Laps by Ring Maker"
            ].join("\n"), "the app whose app.json could not be read is left out");
        });
    }).then(function () { H.finish([]); });
}());
