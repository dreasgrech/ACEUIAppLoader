/* The samples of docs/controls/a-gauge.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok, near = H.near;
    const S = window.__samples, run = window.__runSample;
    const degrees = function (node) { return parseFloat(node.style.transform.replace("rotate(", "")); };

    t("a needle: it turns between the two angles, kept inside them, and writes nothing for the same angle", function () {
        const root = document.createElement("div");
        const needle = run(S.simple, {}, ["makeNeedle"]).makeNeedle(root, -120, 120);
        const node = root.querySelector(".myapp-needle");

        needle.set(0); eq(degrees(node), -120);
        needle.set(0.5); eq(degrees(node), 0);
        needle.set(7); eq(degrees(node), 120);
        node.style.transform = "rotate(33deg)";
        needle.set(1);
        eq(degrees(node), 33, "the same angle again writes nothing");
    });

    t("a gauge: the needle eases towards the value by the time that passed, the number follows at once, and the red zone is a class", function () {
        const root = document.createElement("div");
        const make = run(S.advanced, {}, ["makeGauge"]).makeGauge;
        const gauge = make(root, { min: 0, max: 100, redline: 90, unit: "%" });
        const dial = root.firstChild, needle = dial.querySelector(".myapp-needle"), number = dial.querySelector(".myapp-dial-number");

        gauge.update(50, 16);
        eq(number.textContent, "50%");
        ok(degrees(needle) > -120 && degrees(needle) < 0, "on its way, not there yet: " + needle.style.transform);

        // the same time in one step or in ten comes to the same place
        const a = make(root, { min: 0, max: 100, redline: 90, settleMs: 100 }), b = make(root, { min: 0, max: 100, redline: 90, settleMs: 100 });
        let i;

        a.update(100, 200);
        for (i = 0; i < 10; i += 1) { b.update(100, 20); }

        near(degrees(root.children[1].firstChild), degrees(root.children[2].firstChild), 0.2, "whatever the frame rate");

        for (i = 0; i < 200; i += 1) { gauge.update(95, 16); }

        eq(degrees(needle), 108, "settled on the value"); eq(dial.classList.contains("myapp-redline"), true);
        needle.style.transform = "rotate(33deg)";
        gauge.update(95, 16);
        eq(degrees(needle), 33, "a needle that has settled is not written again");
        gauge.update(20, 0);
        eq(dial.classList.contains("myapp-redline"), false); eq(number.textContent, "20%");
    });

    H.finish([]);
}());
