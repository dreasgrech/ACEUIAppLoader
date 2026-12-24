/* The samples of docs/reference/console-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const C = ACEUIAppLoader.console;

    t("console reference, the simple example: the latest error is shown, other lines are not, and detach stops it", function () {
        const root = document.createElement("div");
        const got = run(S.simple, {}, ["attach", "detach"]);
        const before = C.listenerCount();
        const state = got.attach(root);

        console.log("an ordinary line");
        eq(root.textContent, "");
        console.error("the engine said no", 42);
        eq(root.textContent, "Last error: the engine said no 42");
        got.detach(state);
        console.error("later");
        eq(root.textContent, "Last error: the engine said no 42"); eq(C.listenerCount(), before);
    });

    t("console reference, the advanced example: what is there already, each new warning and error, a line of its own, a value as text", function () {
        const shown = [];
        const kept = C.entries().length;

        console.warn("a warning from before the viewer");
        C.entries()[C.entries().length - 1].carried = true;       // as an entry from before a reload has it

        const got = run(S.advanced, { render: function (lines) { shown.push(lines.slice()); } }, ["lines", "stop", "summary", "KEEP", "line"]);

        ok(got.lines.indexOf("(before the reload) [warn] a warning from before the viewer") >= 0, "the earlier line, marked: " + got.lines.join(" | "));
        ok(C.entries().some(function (entry) { return entry.level === "info" && entry.text.indexOf("viewer opened with ") === 0; }), "its own line is in the buffer");
        ok(window.__log.every(function (text) { return text.indexOf("viewer opened with ") < 0; }), "and was not written to the page's own console");
        eq(got.summary, C.format({ lap: 3, sectors: [31.2, 40.1, 28.8] })); ok(got.summary.indexOf("lap") >= 0 && got.summary.indexOf("31.2") >= 0, got.summary);
        ok(localStorage.getItem(C.STORE_KEY) !== null, "the tail was written");

        const had = got.lines.length;

        console.log("not shown"); console.error("shown");
        eq(got.lines.length, had + 1); eq(got.lines[got.lines.length - 1], "[error] shown");
        eq(shown.length, 1, "drawn once, for the one that is shown");

        let i;

        for (i = 0; i < got.KEEP + 10; i += 1) { console.warn("w" + i); }

        eq(got.lines.length, got.KEEP, "never more than it keeps");
        got.stop();
        console.error("after stop");
        eq(got.lines[got.lines.length - 1], "[warn] w" + (got.KEEP + 9));
        ok(C.entries().length > kept);
    });

    H.finish([]);
}());
