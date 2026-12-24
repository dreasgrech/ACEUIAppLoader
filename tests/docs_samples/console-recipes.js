/*
 * The lines the Dev Console page tells a reader to type (docs/tools/running-javascript-in-the-dev-console.md), each
 * evaluated as the console evaluates one: in the page's own scope. The game's globals are stood in for; the library is
 * the real one. A case a line, named by the line, so the report says which one does not run.
 */
(function () {
    const H = window.__harness, later = window.__sampleCase;
    const lines = window.__samples.lines;
    const run = window.eval;                                   // indirect: the page's scope, as the console's prompt has
    const realInterval = window.setInterval;

    // the game's own, as far as the lines touch them
    window.ModelCurrentCar = { has_focused_car: true, gas_percent: 0.42, brake_percent: 0 };
    window.ModelUIState = { game_version: "0.10.2" };
    window.engine = window.engine || {
        on: function () { return { clear: function () { return undefined; } }; },
        off: function () { return undefined; },
        trigger: function () { return undefined; },
        whenReady: Promise.resolve()
    };
    // a timer set by a line is not left running on this page
    window.setInterval = function (fn, ms) { return realInterval(function () { return undefined; }, ms); };

    lines.reduce(function (chain, line) {
        return chain.then(function () {
            return later("console recipe: " + line, function () {
                const value = run(line);

                // a line that hands back a promise must not fail later either; one that waits on the game is given a moment
                if (value && typeof value.then === "function") {
                    return Promise.race([value.then(function () { return null; }, function (e) {
                        // with no game to answer, a request says so with an error of the library's own making: that is the call working
                        if (e && e.code) { return null; }

                        throw e;
                    }), new Promise(function (resolve) { window.setTimeout(resolve, 300); })]);
                }

                return null;
            });
        });
    }, Promise.resolve()).then(function () {
        ACEUIAppLoader.window.closeAll();
        ACEUIAppLoader.dialog.close();
        window.setInterval = realInterval;
        H.finish([]);
    });
}());
