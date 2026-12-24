/*
 * The samples of docs/reference/persist-reference.md, run word for word (see kit.js). The game's storage is stood in
 * for by a map with the three calls the part asks of it (get, set, save) and a size, as `window.STORAGE` has.
 */
(function () {
    const H = window.__harness, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample, later = window.__sampleCase;
    const P = ACEUIAppLoader.persist;
    const had = window.STORAGE;
    const wait = function (ms) { return new Promise(function (resolve) { window.setTimeout(resolve, ms); }); };

    const makeStorage = function (initial) {
        const map = new Map(Object.keys(initial || {}).map(function (key) { return [key, initial[key]]; }));

        map.saves = [];
        map.save = function (key) { map.saves.push(key); return Promise.resolve(); };

        return map;
    };

    later("persist reference, the simple example: nothing kept is zero, what is kept comes back, and a page with no storage says no", function () {
        window.STORAGE = makeStorage({ "something.else": 1 });

        const got = run(S.simple, {}, ["load", "keep"]);

        eq(got.load(), 0);
        eq(got.keep(12), true); eq(got.load(), 12); eq(window.STORAGE.saves.join(","), "myapp.laps");
        window.STORAGE.set("myapp.laps", "nonsense");
        eq(got.load(), 0, "something of another shape is not trusted");
        eq(got.keep(function () { return 1; }), true, "a function inside a record is not what is asked here");
        window.STORAGE = undefined;
        eq(got.keep(3), false); eq(got.load(), 0);
    }).then(function () {
        return later("persist reference, the advanced example: this page's copy at once, the game's a moment later, nothing trusted, and one write for many changes", function () {
            const applied = [];
            const logged = [];
            const me = { log: function (text) { logged.push(text); } };

            localStorage.setItem("myapp.options", JSON.stringify({ unit: "mph", size: 9, extra: true }));
            window.STORAGE = makeStorage({});

            const got = run(S.advanced, { me: me, apply: function (o) { applied.push(o.unit + "/" + o.size); } }, ["valid", "change", "cleanUp"]);

            eq(JSON.stringify(got.valid({ unit: "mph", size: 9, extra: true })), "{\"unit\":\"mph\",\"size\":1}", "what has the right shape is taken, the rest is not");
            eq(JSON.stringify(got.valid("nonsense")), "{\"unit\":\"kmh\",\"size\":1}");
            eq(applied.length, 0, "the game's storage has nothing in it yet");

            // the game's storage arrives, with the options a restart ago
            window.STORAGE.set("myapp.options", { unit: "kmh", size: 1.5 });

            return wait(400).then(function () {
                eq(applied.join(","), "kmh/1.5", "taken from the game's storage when it came");

                got.change("unit", "mph"); got.change("size", 2); got.change("size", 99);
                eq(applied.slice(1).join(","), "mph/1.5,mph/2,mph/1", "a size that is not allowed is the default again");
                eq(JSON.parse(localStorage.getItem("myapp.options")).unit, "mph", "this page's copy is written at once");
                eq(window.STORAGE.saves.length, 0, "the game's storage is not written on every change");

                return wait(700);
            }).then(function () {
                eq(window.STORAGE.saves.length, 1, "one save for the three changes");
                eq(window.STORAGE.get("myapp.options").unit, "mph");
                got.change("unit", "kmh");
                got.cleanUp();

                return wait(700);
            }).then(function () {
                eq(window.STORAGE.saves.length, 1, "nothing is written after the app has stopped");

                // a page with no game storage: said once the wait is over, and what this page remembers is used
                window.STORAGE = undefined;
                applied.length = 0;
                run(S.advanced.replace("waitMs: 5000", "waitMs: 100"), { me: me, apply: function (o) { applied.push(o.unit); } }, []);

                return wait(600);
            }).then(function () {
                ok(logged.indexOf("no game storage on this page") >= 0, logged.join(" | ")); eq(applied.length, 0);
            });
        });
    }).then(function () { window.STORAGE = had; localStorage.removeItem("myapp.options"); H.finish([]); });
}());
