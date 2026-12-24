/* The samples of docs/controls/a-readout-and-a-bar.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    // a browser hands a transform back in its own spelling ("scaleX(0.5)" for "scaleX(0.500)"): compare the number in it
    const num = function (text) { return text === "" ? null : parseFloat(String(text).replace(/^[a-zA-Z]+\(/, "")); };

    t("a readout: built once, the label and the value as text, and written only on a change", function () {
        const root = document.createElement("div");
        const readout = run(S.simple, {}, ["makeReadout"]).makeReadout(root, "SPEED");
        const value = root.querySelector(".myapp-readout-value");

        eq(root.querySelector(".myapp-readout-name").textContent, "SPEED");
        readout.set("184 km/h");
        eq(value.textContent, "184 km/h");
        value.textContent = "untouched";
        readout.set("184 km/h");
        eq(value.textContent, "untouched", "the same text is not written again");
        readout.set("185 km/h");
        eq(value.textContent, "185 km/h"); eq(root.children.length, 1);
    });

    t("a bar: scaled not resized, a marker that holds the highest value for a moment, a warning class above the limit", function () {
        const root = document.createElement("div");
        const bar = run(S.advanced, {}, ["makeBar"]).makeBar(root, "THR", { warnAt: 0.9, holdMs: 1000 });
        const box = root.firstChild, fill = box.children[0], peak = box.children[1];

        bar.set(0.5, 1000);
        eq(num(fill.style.transform), 0.5); eq(num(peak.style.transform), 50); ok(fill.style.transform.indexOf("scaleX(") === 0 && peak.style.transform.indexOf("translateX(") === 0);
        eq(fill.style.width, "", "no width is ever written");
        bar.set(0.2, 1500);
        eq(num(fill.style.transform), 0.2); eq(num(peak.style.transform), 50, "the marker holds");
        bar.set(0.2, 2100);
        eq(num(peak.style.transform), 20, "and comes down when its time is up");
        fill.style.transform = "scaleX(0.123)";
        bar.set(0.2005, 2200);
        eq(num(fill.style.transform), 0.123, "a change too small to see writes nothing");
        bar.set(0.95, 2300);
        eq(box.classList.contains("myapp-warn"), true);
        bar.set(1.7, 2400);
        eq(num(fill.style.transform), 1, "kept between 0 and 1");
        bar.set(0.1, 2500);
        eq(box.classList.contains("myapp-warn"), false);

        // with no limit given it never warns
        const plain = run(S.advanced, {}, ["makeBar"]).makeBar(root, "BRK");

        plain.set(1, 100);
        eq(root.lastChild.classList.contains("myapp-warn"), false);
    });

    H.finish([]);
}());
