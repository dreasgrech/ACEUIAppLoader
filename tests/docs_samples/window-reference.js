/* The samples of docs/surfaces/window-reference.md, run word for word (see kit.js), in a container the size of a screen. */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const W = ACEUIAppLoader.window;
    let at = 1000;
    const frames = function (n) { let i; for (i = 0; i < n; i += 1) { at += 16; window.__clock.step(at); } };

    t("window reference, the simple example: the help window opens with its title and text, and the same call shuts it", function () {
        const me = ACEUIAppLoader.app("winsimple");
        const got = run(S.simple, { me: me }, ["showHelp", "toggleHelp"]);

        got.toggleHelp();
        frames(5);
        eq(W.isOpen("winsimple.help"), true); eq(W.ids().join(","), "winsimple.help");

        const win = W.get("winsimple.help");

        ok(win.header.textContent.indexOf("My App help") >= 0); ok(win.body.textContent.indexOf("Right-click it for its options") > 0);
        eq(got.showHelp(), win, "opening one that is open hands back the same window");
        got.toggleHelp();
        eq(W.isOpen("winsimple.help"), false); eq(W.get("winsimple.help"), null);
    });

    t("window reference, the advanced example: it opens where asked, its title follows the laps, shutting it stops its work, and it is opened again after a reload", function () {
        const me = Object.assign({}, ACEUIAppLoader.app("winadvanced"), { log: function () { return undefined; } });
        const hadSet = window.setInterval, hadClear = window.clearInterval;
        const ticks = [];
        const cleared = [];
        let laps = ["1:31.2"];

        window.setInterval = function (fn, ms) { ticks.push({ fn: fn, ms: ms }); return 700 + ticks.length; };
        window.clearInterval = function (id) { cleared.push(id); };
        try {
            const got = run(S.advanced, { me: me, lapTimes: function () { return laps; } }, ["showLaps", "cleanUp", "ID"]);
            const win = got.showLaps();

            frames(5);
            eq(got.ID, "winadvanced.laps"); eq(W.isOpen(got.ID), true); eq(win.root.style.width, "22rem");
            eq(ticks.length, 1); eq(ticks[0].ms, 1000);
            ticks[0].fn();
            ok(win.header.textContent.indexOf("Laps (1)") >= 0, win.header.textContent); eq(win.body.textContent, "1:31.2");
            laps = ["1:31.2", "1:30.8"];
            ticks[0].fn();
            ok(win.header.textContent.indexOf("Laps (2)") >= 0);
            eq(got.showLaps(), win, "asked again while open: the same window, and no second timer"); eq(ticks.length, 1);

            // the page goes away with the window open, and the script runs again on the next page
            W.discardAll();
            eq(W.isOpen(got.ID), false); eq(cleared.length, 1, "its work stopped with it");
            const open = function () { return Object.keys(W.remembered.pages[ACEUIAppLoader.page] || {}); };

            ok(open().indexOf(got.ID) >= 0, "remembered as open");
            run(S.advanced, { me: me, lapTimes: function () { return laps; } }, []);
            frames(5);
            eq(W.isOpen(got.ID), true, "opened again");
            got.cleanUp();
            eq(W.isOpen(got.ID), false); eq(open().indexOf(got.ID), -1, "shut by the app: forgotten");
        } finally { window.setInterval = hadSet; window.clearInterval = hadClear; W.closeAll(); }
    });

    H.finish([]);
}());
