/*
 * The six patterns of docs/practice/patterns-we-use.md, run word for word (see kit.js). `window.__samples` is { heading: code }.
 */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const pattern = function (heading) {
        if (typeof S[heading] !== "string") { throw new Error("no pattern under \"" + heading + "\""); }

        return S[heading];
    };

    t("patterns: a module that returns what it offers; its state is made by attach and handed to everything", function () {
        const made = run(pattern("A module that returns what it offers, and state that is passed"), {}, ["MyTimer"]).MyTimer;
        const root = document.createElement("div");
        const state = made.attach(root);
        const other = made.attach(document.createElement("div"));

        eq(Object.keys(made).sort().join(), "attach,detach,tick", "what it offers, and nothing else");
        made.tick(state); made.tick(state);
        eq(state.ticks, 2); eq(other.ticks, 0, "two states are two apps: nothing is kept in the module");
        eq(state.root, root);
        made.detach(state); made.detach(other);
        eq(made.attach(root).ticks, 0, "started again, it begins clean");
    });

    t("patterns: leaving early when the game is not ready", function () {
        const speedOf = run(pattern("Leave early when the game is not ready"), {}, ["speedOf"]).speedOf;
        const had = window.ModelCurrentCar;

        try {
            window.ModelCurrentCar = undefined; eq(speedOf(), null);
            window.ModelCurrentCar = { has_focused_car: false, display_speed_kmh: 90 }; eq(speedOf(), null, "not in a car");
            window.ModelCurrentCar = { has_focused_car: true }; eq(speedOf(), null, "the field is gone: null, not NaN and not a throw");
            window.ModelCurrentCar = { has_focused_car: true, display_speed_kmh: 0 }; eq(speedOf(), 0, "a real zero is a speed");
            window.ModelCurrentCar = { has_focused_car: true, display_speed_kmh: 123.4 }; eq(speedOf(), 123.4);
        } finally { window.ModelCurrentCar = had; }
    });

    t("patterns: one bag for every listener, taken off in one call", function () {
        const got = run(pattern("One bag for every listener"), {}, ["watchPanel", "unwatchPanel"]);
        const root = document.createElement("div");
        const state = { clicks: 0, resized: false };

        got.watchPanel(state, root);
        root.dispatchEvent(new MouseEvent("click"));
        window.dispatchEvent(new Event("resize"));
        eq(state.clicks, 1); eq(state.resized, true);
        eq(state.bag.count(), 2);
        got.unwatchPanel(state);
        state.resized = false;
        root.dispatchEvent(new MouseEvent("click"));
        window.dispatchEvent(new Event("resize"));
        eq(state.clicks, 1, "both are off"); eq(state.resized, false);
    });

    t("patterns: a callback that throws does not stop the ones after it, and the log says which", function () {
        const tellAll = run(pattern("Other people's code runs inside `safely`"), {}, ["tellAll"]).tellAll;
        const got = [];
        const from = window.__log.length;

        tellAll([function (v) { got.push("a" + v); }, function () { throw new Error("broken"); }, function (v) { got.push("c" + v); }], 7);
        eq(got.join(), "a7,c7");
        ok(window.__log.slice(from).some(function (line) { return line.indexOf("my-app: a listener failed: Error: broken") >= 0; }), window.__log.slice(from).join(" | "));
    });

    t("patterns: a function that returns its own undo, and a stored value read as if a stranger wrote it", function () {
        const follow = run(pattern("A function that returns its own undo"), {}, ["follow"]).follow;
        const state = { followers: [] };
        const a = function () {}, b = function () {};
        const stopA = follow(state, a);

        follow(state, b);
        eq(state.followers.length, 2);
        stopA(); eq(state.followers.length, 1); eq(state.followers[0], b, "only its own");
        stopA(); eq(state.followers.length, 1, "called twice, it takes nothing more away");

        const stored = run(pattern("Never trust what was stored"), {}, ["storedLaps", "MAX_LAPS"]);
        const me = function (value) { return { recall: function (key, fallback) { return key === "laps" ? (value === undefined ? fallback : value) : fallback; } }; };

        eq(stored.MAX_LAPS, 999);
        eq(stored.storedLaps(me(undefined)), 0); eq(stored.storedLaps(me(12)), 12); eq(stored.storedLaps(me("12")), 12);
        eq(stored.storedLaps(me(12.6)), 13); eq(stored.storedLaps(me(999)), 999);
        eq(stored.storedLaps(me(1000)), 0, "over the limit"); eq(stored.storedLaps(me(-1)), 0);
        eq(stored.storedLaps(me("many")), 0, "not a number"); eq(stored.storedLaps(me({ laps: 3 })), 0); eq(stored.storedLaps(me(null)), 0);
    });

    H.finish([]);
}());
