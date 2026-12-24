/*
 * The samples of docs/reference/dialog-reference.md, run word for word (see kit.js).
 *
 * The dialog here is the app handle's call stood in for: it checks what it is asked (only the options the reference
 * lists, and nothing that is not text where text is meant) and answers with what the case chose, from the part's own
 * list of answers. What the part itself does with the game's dialog is the subject of tests/lib/dialog.html.
 */
(function () {
    const H = window.__harness, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample, later = window.__sampleCase;
    const D = ACEUIAppLoader.dialog;
    const OPTIONS = ["title", "message", "confirm", "discard", "cancel"];

    const makeMe = function (answers, asked) {
        const me = { log: function (text) { asked.push("log: " + text); } };

        me.dialog = function (options) {
            const answer = answers.shift();

            Object.keys(options).forEach(function (key) { ok(OPTIONS.indexOf(key) >= 0, "an option the reference does not list: " + key); });
            ok(typeof options.message === "string" || Array.isArray(options.message), "a message is a text or a list of lines");
            ok(D.ANSWERS.indexOf(answer) >= 0, "not one of the part's answers: " + answer);
            asked.push(options);

            return Promise.resolve(answer);
        };
        me.dialog.watch = function (fn) { me.watcher = fn; return function () { me.watcher = null; }; };

        return me;
    };

    later("dialog reference, the simple example: the lap is deleted on confirm, and on nothing else", function () {
        const deleted = [];
        const asked = [];
        const all = D.ANSWERS.slice();
        const me = makeMe(all.slice(), asked);

        all.forEach(function () { run(S.simple, { me: me, deleteLap: function () { deleted.push(asked.length); } }, []); });

        return Promise.resolve().then(function () { return null; }).then(function () {
            eq(asked.length, all.length); eq(asked[0].confirm, "DELETE"); eq(asked[0].cancel, "KEEP");
            eq(deleted.length, 1, "once, for the one confirm among every answer there is");
        });
    }).then(function () {
        return later("dialog reference, the advanced example: every answer leads somewhere, the work is kept when the player was never asked, and the watching stops", function () {
            const asked = [];
            const saves = [];
            const root = document.createElement("div");
            const me = makeMe(D.ANSWERS.slice(), asked);
            const got = run(S.advanced, { me: me, root: root, save: function () { saves.push(1); } }, ["askToSave", "stopWatching", "cleanUp"]);
            const outcomes = {};

            me.watcher(true); eq(root.classList.contains("under-dialog"), true);
            me.watcher(false); eq(root.classList.contains("under-dialog"), false);

            return D.ANSWERS.reduce(function (chain, answer) {
                return chain.then(function () {
                    const before = saves.length;

                    return got.askToSave().then(function (leave) { outcomes[answer] = String(leave) + (saves.length > before ? "+saved" : ""); });
                });
            }, Promise.resolve()).then(function () {
                eq(outcomes.confirm, "true+saved"); eq(outcomes.discard, "true"); eq(outcomes.cancel, "false"); eq(outcomes.closed, "false");
                ["taken", "busy", "unavailable", "refused"].forEach(function (answer) { eq(outcomes[answer], "true+saved", answer + ": never asked, so the work is kept"); });
                eq(Object.keys(outcomes).length, D.ANSWERS.length, "every answer the part can give was tried");
                ok(Array.isArray(asked[0].message) && asked[0].message.length <= D.MAX_LINES);
                eq(got.cleanUp(), false, "no dialog of the loader's was open to close");
                eq(me.watcher, null, "the watching stopped");
            });
        });
    }).then(function () { H.finish([]); });
}());
