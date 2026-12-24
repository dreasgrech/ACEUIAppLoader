/* The samples of docs/reference/loop-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok, near = H.near;
    const S = window.__samples, run = window.__runSample;
    const me = ACEUIAppLoader.app("loopsample");
    let at = 1000;
    const frame = function (ms) { at += ms; window.__clock.step(at); };

    t("loop reference, the simple example: one count a frame, and none after detach", function () {
        const root = document.createElement("div");
        const got = run(S.simple, { me: me }, ["attach", "detach"]);
        const state = got.attach(root);

        frame(16); frame(16); frame(16);
        eq(root.textContent, "3 frames");
        eq(state.loop.owner, "loopsample", "the frames carry the app's name");
        got.detach(state);
        frame(16); frame(16);
        eq(root.textContent, "3 frames", "stopped"); eq(state.loop.running, false);
    });

    t("loop reference, the advanced example: thirty readings a second whatever the frame rate, none without a car, a pause not replayed", function () {
        const had = window.ModelCurrentCar;
        const drawn = [];

        window.ModelCurrentCar = { has_focused_car: true, gas_percent: 0.5 };
        try {
            const got = run(S.advanced, { me: me, draw: function (history, between) { drawn.push([history.length, between]); } }, ["state", "loop", "KEEP"]);
            const state = got.state;

            frame(16);                              // the clock starts at the first frame
            eq(state.history.length, 0);

            // one second at 100 frames a second, then one at 20: thirty readings each
            let i;

            for (i = 0; i < 100; i += 1) { frame(10); }

            eq(state.history.length, 30);
            for (i = 0; i < 20; i += 1) { frame(50); }

            // two a frame where two are due; 59 or 60 by where the last tick falls, since a period is not a whole number of milliseconds
            ok(state.history.length === 59 || state.history.length === 60, "two a frame where two are due: " + state.history.length);

            const read = state.history.length;
            ok(drawn.every(function (d) { return d[1] >= 0 && d[1] <= 1; }), "how far to the next reading is 0 to 1");

            // a pause: not replayed
            frame(5000);
            eq(state.history.length, read);

            // no car: nothing read, nothing drawn
            const draws = drawn.length;

            window.ModelCurrentCar.has_focused_car = false;
            for (i = 0; i < 10; i += 1) { frame(50); }

            eq(state.history.length, read); eq(drawn.length, draws);

            // and never more than KEEP
            window.ModelCurrentCar.has_focused_car = true;
            for (i = 0; i < 400; i += 1) { frame(33.4); }

            eq(state.history.length, got.KEEP); eq(state.history[0], 0.5);
            got.loop.stop(state.loop);
        } finally { window.ModelCurrentCar = had; }
    });

    H.finish(window.__warn.map(function (w) { return "WARN " + w; }));
}());
