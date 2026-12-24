/* The samples of docs/controls/a-scrolling-graph.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok, near = H.near;
    const S = window.__samples, run = window.__runSample;
    // a browser hands a transform back in its own spelling ("scaleX(0.5)" for "scaleX(0.500)"): compare the number in it
    const num = function (text) { return text === "" ? null : parseFloat(String(text).replace(/^[a-zA-Z]+\(/, "")); };
    const heights = function (bars) { return bars.map(function (bar) { const n = num(bar.style.transform); return n === null ? "-" : String(n); }); };
    const all = function (root, selector) { return ACEUIAppLoader.toArray(root.querySelectorAll(selector)); };

    t("a sweep graph: the bars are placed once, each reading is one write, and the cursor wraps round with a gap ahead of it", function () {
        const root = document.createElement("div");
        const graph = run(S.simple, {}, ["makeSweepGraph"]).makeSweepGraph(root, 4);
        const bars = all(root, ".myapp-graph-bar");

        eq(bars.length, 4); eq(bars[1].style.left, "25%"); eq(bars[1].style.width, "25%");
        graph.add(0.5); graph.add(1.5);
        eq(heights(bars).join(","), "0.5,1,0,-");
        graph.add(0.1); graph.add(0.2); graph.add(0.3);
        eq(heights(bars).join(","), "0.3,0,0.1,0.2", "round again, over the oldest");
        eq(bars[1].style.left, "25%", "and nothing is ever moved or resized");
    });

    t("a scrolling graph: a reading for every tick whatever the frame rate, each written with its twin, the strip sliding by the readings and the part between", function () {
        const root = document.createElement("div");
        const graph = run(S.advanced, {}, ["makeScrollingGraph"]).makeScrollingGraph(root, { samples: 4, hz: 10 });
        const strip = root.querySelector(".myapp-graph-strip");
        const bars = all(root, ".myapp-graph-bar");
        const shift = function () { return parseFloat(strip.style.transform.replace("translateX(", "")); };

        eq(bars.length, 8, "two halves"); eq(bars[5].style.left, "62.5%"); eq(bars[5].style.width, "12.5%");

        graph.frame(0.5, 1000);                 // the clock starts here
        eq(shift(), 0);
        graph.frame(0.5, 1050);                 // half a tick on: no reading yet, and half a bar's slide
        eq(heights(bars).join(""), "--------", "nothing read yet"); near(shift(), -6.25, 0.01);
        graph.frame(0.6, 1100);                 // one tick
        eq(num(bars[0].style.transform), 0.6); eq(num(bars[4].style.transform), 0.6, "and its twin");
        near(shift(), -12.5, 0.01);
        graph.frame(0.9, 1350);                 // a slow frame: two ticks and a half
        eq(num(bars[1].style.transform), 0.9); eq(num(bars[2].style.transform), 0.9); eq(bars[3].style.transform, "");
        near(shift(), -43.75, 0.01);
        graph.frame(0.1, 1400);                 // the fourth reading: back round to the first slot
        eq(num(bars[3].style.transform), 0.1); eq(Math.abs(shift()), 0, "wrapped, unseen: both halves are the same");

        // a still frame clock writes nothing
        strip.style.transform = "translateX(-33%)";
        graph.frame(0.1, 1400);
        eq(shift(), -33);
    });

    H.finish([]);
}());
