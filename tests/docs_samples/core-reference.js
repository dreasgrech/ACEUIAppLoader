/* The samples of docs/reference/core-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const logged = function (text) { return window.__log.filter(function (line) { return line.indexOf(text) >= 0; }).length; };

    t("core reference, the simple example: the throttle as percent, written only on a change, and nothing while the HUD is hidden", function () {
        const had = window.ModelCurrentCar;
        const state = { shown: "", value: document.createElement("div") };
        const got = run(S.simple, {}, ["tick"]);

        try {
            window.ModelCurrentCar = { gas_percent: 0.42 };
            got.tick(state);
            eq(state.value.textContent, "42%");
            state.value.textContent = "untouched";
            got.tick(state);
            eq(state.value.textContent, "untouched", "the same value is not written again");
            window.ModelCurrentCar.gas_percent = 1.7;
            got.tick(state);
            eq(state.value.textContent, "100%", "kept between 0 and 1");
            document.body.classList.add(ACEUIAppLoader.HUD_HIDDEN_CLASS);
            window.ModelCurrentCar.gas_percent = 0.1;
            got.tick(state);
            eq(state.value.textContent, "100%", "hidden: nothing drawn");
            document.body.classList.remove(ACEUIAppLoader.HUD_HIDDEN_CLASS);
            window.ModelCurrentCar = undefined;
            got.tick(state);
            eq(state.value.textContent, "100%", "no car: nothing drawn, nothing thrown");
        } finally { window.ModelCurrentCar = had; document.body.classList.remove(ACEUIAppLoader.HUD_HIDDEN_CLASS); }
    });

    t("core reference, the advanced example: rows built as text, a row chosen with the left button only, and a throw that breaks nothing", function () {
        const root = document.createElement("div");
        const chosen = [], painted = [];
        const down = function (node, button) { node.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: button })); };

        document.body.appendChild(root);

        const got = run(S.advanced, {
            root: root,
            choose: function (lap) { chosen.push(lap); },
            plugin: function () { throw new Error("the plug-in broke"); },
            risky: function () { throw "a string, not an Error"; },
            paint: function (laps) { painted.push(laps.join("+")); }
        }, ["extra", "laps", "draw", "onDown"]);

        eq(root.children.length, 2); eq(root.children[1].getAttribute("data-lap"), "2"); eq(root.children[1].className, "my-row");
        eq(got.laps.join(","), "Lap 1,Lap 2"); ok(Array.isArray(got.laps));
        eq(got.extra, undefined, "the plug-in threw: undefined came back");
        eq(logged("[MyApp] plug-in failed: Error: the plug-in broke") > 0, true, "logged: " + window.__log.filter(function (l) { return l.indexOf("MyApp") >= 0; }).join(" | "));
        eq(logged("[MyApp] risky failed: a string, not an Error") > 0, true, "logged: " + window.__log.filter(function (l) { return l.indexOf("MyApp") >= 0; }).join(" | "));
        eq(logged("[MyApp] not on the HUD, but on ") > 0, true, "this test page is not the HUD");

        down(root.children[1], 0); down(root.children[0], 2); down(root.children[0], 1); down(root, 0);
        eq(chosen.join(","), "2", "the left button on a row, and nothing else");
        got.draw();
        eq(painted.join(","), "Lap 1+Lap 2");
        root.removeEventListener("mousedown", got.onDown);
        root.remove();
    });

    H.finish([]);
}());
