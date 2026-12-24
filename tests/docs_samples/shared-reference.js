/* The samples of docs/reference/shared-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const shared = ACEUIAppLoader.shared;

    t("shared reference, the simple example: offered while the app runs, gone after detach", function () {
        const me = ACEUIAppLoader.app("laptimer");
        const got = run(S.simple, { me: me }, ["attach", "detach"]);
        const state = got.attach(document.createElement("div"));

        state.laps = 4;
        eq(shared.has("laptimer"), true); eq(shared.get("laptimer").lapCount(), 4, "it reads the app's own state, not a copy");
        ok(shared.names().indexOf("laptimer") >= 0);
        got.detach(state);
        eq(shared.get("laptimer"), null); eq(shared.has("laptimer"), false);
    });

    t("shared reference, the advanced example: a new best is heard by the other app, a listener that throws stops nobody, and an app that is gone is coped with", function () {
        const me = ACEUIAppLoader.app("laptimer");
        const state = { best: 0 };
        const board = { text: "", stop: null };
        const hadReady = ACEUIAppLoader.ready;
        let got = null;

        // every app has loaded: on this page that is now
        ACEUIAppLoader.ready = function (fn) { fn([]); };
        try { got = run(S.advanced, { me: me, state: state, board: board }, ["newBest", "lapText", "listeners"]); } finally { ACEUIAppLoader.ready = hadReady; }

        eq(typeof board.stop, "function", "the other app is listening");
        eq(got.lapText(), "0");
        shared.get("laptimer").onNewBest(function () { throw new Error("somebody else's mistake"); });
        got.newBest(83456);
        eq(board.text, "BEST 83456"); eq(got.lapText(), "83456");
        board.stop();
        got.newBest(82000);
        eq(board.text, "BEST 83456", "stopped hearing"); eq(got.listeners.length, 1);

        // the player switches the lap timer off
        shared.unregister("laptimer");
        eq(got.lapText(), "-");

        // and a lap timer of another version is left alone
        shared.register("laptimer", { VERSION: 2, onNewBest: function () { throw new Error("not for this app"); } });
        board.stop = null;
        ACEUIAppLoader.ready = function (fn) { fn([]); };
        try { run(S.advanced.split("// ---- the other app ----")[1], { shared: shared, board: board }, []); } finally { ACEUIAppLoader.ready = hadReady; }
        eq(board.stop, null);
        shared.unregister("laptimer");
    });

    H.finish(window.__warn.map(function (w) { return "WARN " + w; }));
}());
