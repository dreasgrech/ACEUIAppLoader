/* The samples of docs/reference/uiapps-reference.md, run word for word (see kit.js), on a list of apps as the loader hands one over. */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const A = ACEUIAppLoader;
    const entries = [
        { name: "zeta", status: "loaded", info: { title: "Zeta Graph", version: "1.2.0", pages: ["hud.html"] } },
        { name: "menus", status: "loaded", info: { title: "Alpha Menus", pages: ["menu.html"] } },
        { name: "rm-laps", status: "loaded", info: { title: "Laps", version: "1.0.0" } },
        { name: "broken", status: "invalid", info: null },
        { name: "tool", status: "loaded", info: { title: "A Tool", developer: true } }
    ];
    const withReady = function (body) {
        const had = { ready: A.ready, place: A.drawer.placeOf, sw: A.drawer.switchOf, packs: A.loader.packs.slice() };

        A.ready = function (fn) { fn(entries); };
        A.drawer.placeOf = function (name) { return name === "zeta" ? "racing" : "on"; };
        A.drawer.switchOf = function () { return false; };
        A.loader.packs.push({ name: "ringmate", title: "RingMate", apps: ["rm-laps"], listed: ["rm-laps"] });
        try { body(); } finally {
            A.ready = had.ready; A.drawer.placeOf = had.place; A.drawer.switchOf = had.sw;
            A.loader.packs.length = 0; had.packs.forEach(function (pack) { A.loader.packs.push(pack); });
        }
    };

    t("uiapps reference, the simple example: a line for every app, with its version where it has one and where it runs", function () {
        withReady(function () {
            const lines = [];

            run(S.simple, { me: { log: function (text) { lines.push(text); } } }, []);
            eq(lines.length, entries.length);
            eq(lines[0], "zeta: Version 1.2.0, runs in the car"); eq(lines[1], "menus: Runs in the menus"); eq(lines[3], "broken: Runs in the car");
        });
    });

    t("uiapps reference, the advanced example: loose apps, then the pack's under its title, each with its place, and the reason for one that did not load", function () {
        withReady(function () {
            const drawn = [];

            run(S.advanced, { addHeading: function (text) { drawn.push("[" + text + "]"); }, addRow: function (title, state, where) { drawn.push(title + " | " + state + " | " + where); } }, []);
            eq(drawn.join("\n"), [
                "Zeta Graph | RACING ONLY | in the car",
                "Alpha Menus | OFF | in the menus",
                "broken | " + A.uiapps.PROBLEMS.invalid + " | ",
                "[RINGMATE]",
                "Laps | ON | in the car"
            ].join("\n"), "the developer's tool is left out, and the game has not moved on so nothing is said of that");
        });
    });

    H.finish([]);
}());
