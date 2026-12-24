/* The samples of docs/surfaces/settings-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const T = ACEUIAppLoader.settings;
    let at = 1000;
    const frames = function (n) { let i; for (i = 0; i < n; i += 1) { at += 16; window.__clock.step(at); } };

    t("settings reference, the simple example: the two options are read each frame, and follow a change", function () {
        const me = ACEUIAppLoader.app("setsimple");
        const state = { speed: document.createElement("div"), unit: document.createElement("div") };
        const got = run(S.simple, { me: me }, ["tick"]);

        got.tick(state);
        eq(state.speed.style.display, ""); eq(state.unit.textContent, "km/h");
        T.set("setsimple", "showSpeed", false); T.set("setsimple", "unit", "mph");
        got.tick(state);
        eq(state.speed.style.display, "none"); eq(state.unit.textContent, "mph");
        eq(T.specs("setsimple").length, 2);
        T.reset("setsimple");
        got.tick(state);
        eq(state.speed.style.display, ""); eq(state.unit.textContent, "km/h");
    });

    t("settings reference, the advanced example: every kind of row is taken, a change is acted on, a value set from code is announced, and the window opens and shuts", function () {
        const me = ACEUIAppLoader.app("setadvanced");
        const root = document.createElement("div");
        const state = { laps: [1, 2, 3] };
        const calls = [];
        const before = window.__log.filter(function (line) { return line.indexOf("[settings] setadvanced: ignoring") >= 0; }).length;

        document.getElementById("center").appendChild(root);

        const got = run(S.advanced, { me: me, root: root, state: state, resize: function (v) { calls.push("resize " + v); }, relayout: function (v) { calls.push("relayout " + v); } }, ["values", "stop", "shrink", "showOptions", "cleanUp"]);

        eq(window.__log.filter(function (line) { return line.indexOf("[settings] setadvanced: ignoring") >= 0; }).length, before, "no row was refused");
        eq(T.specs("setadvanced").length, 8);
        eq(got.values.size, 100); eq(got.values.layout, "full"); eq(got.values.toggleKey, "Insert");
        eq(calls.join(","), "resize 100");

        eq(got.shrink(), 90);
        T.set("setadvanced", "layout", "compact");
        T.set("setadvanced", "size", 9999);
        eq(calls.slice(1).join(","), "resize 90,relayout compact,resize 200", "a value out of range is brought into it");

        got.showOptions();
        frames(5);
        eq(T.isOpen("setadvanced"), true); eq(ACEUIAppLoader.window.isOpen(T.windowId("setadvanced")), true);

        const win = ACEUIAppLoader.window.get(T.windowId("setadvanced"));

        ok(win.body.textContent.indexOf("Laps recorded") >= 0 && win.body.textContent.indexOf("Clear") >= 0, "the info line and the action button are drawn");
        eq(win.root.style.width, "26rem");
        got.cleanUp();
        eq(T.isOpen("setadvanced"), false);
        T.set("setadvanced", "size", 100);
        eq(calls.length, 4, "no longer listening");
        root.remove();
    });

    H.finish([]);
}());
