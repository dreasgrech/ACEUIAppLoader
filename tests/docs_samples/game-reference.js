/*
 * The samples of docs/reference/game-reference.md, run word for word (see kit.js), against an engine stood in for:
 * a command is `engine.trigger("OnUICommand", name, payload)`, and its answer an engine event under the answer's name.
 */
(function () {
    const H = window.__harness, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample, later = window.__sampleCase;
    const G = ACEUIAppLoader.game;
    const had = window.engine;
    const wait = function (ms) { return new Promise(function (resolve) { window.setTimeout(resolve, ms); }); };

    /** An engine that answers the commands in `answers` ({ command: [answer name, answer] }) a moment later, and says nothing to any other. */
    const makeEngine = function (answers) {
        const engine = { listeners: [], sent: [], whenReady: Promise.resolve() };

        engine.on = function (name, fn) {
            const entry = { name: name, fn: fn };

            engine.listeners.push(entry);

            return { clear: function () { engine.listeners = engine.listeners.filter(function (l) { return l !== entry; }); } };
        };
        engine.off = function (name, fn) { engine.listeners = engine.listeners.filter(function (l) { return !(l.name === name && l.fn === fn); }); };
        engine.trigger = function (channel, name, payload) {
            engine.sent.push(channel + " " + name);

            if (!answers[name]) { return; }

            window.setTimeout(function () {
                engine.listeners.slice().forEach(function (l) { if (l.name === answers[name][0]) { l.fn(answers[name][1]); } });
            }, 5);
        };

        return engine;
    };

    later("game reference, the simple example: the answer's fields are logged; with no engine it says why", function () {
        const lines = [];
        const me = { log: function (text) { lines.push(text); } };

        window.engine = makeEngine({ SettingsRequestVideoPresetList: ["SettingsResponseVideoPresetList", { response: "ClientCommandsResponse_OK", presets: ["a", "b"] }] });
        run(S.simple, { me: me }, []);

        return wait(60).then(function () {
            eq(lines.join("|"), "the game answered with: response, presets");
            eq(window.engine.sent.join("|"), "OnUICommand SettingsRequestVideoPresetList");
            eq(window.engine.listeners.length, 0, "its listener is taken off");
            window.engine = undefined;
            lines.length = 0;
            run(S.simple, { me: me }, []);

            return wait(20);
        }).then(function () {
            eq(lines.join("|"), "no answer (no-engine)");
        });
    }).then(function () {
        return later("game reference, the advanced example: yes, no, no engine, a name that breaks the rule, and a command with no answer", function () {
            window.engine = makeEngine({
                SettingsRequestVideoPresetList: ["SettingsResponseVideoPresetList", { response: "ClientCommandsResponse_OK" }],
                CarCustomizationRequestGoToGarage: ["CarCustomizationResponseToGarage", { response: "ClientCommandsResponse_FAILED" }]
            });

            const got = run(S.advanced, {}, ["ask", "presets", "answerName", "goToGarage", "tell", "busy"]);

            eq(got.answerName, "SettingsResponseVideoPresetList");
            eq(got.busy(), true, "one is out");

            return got.presets.then(function (result) {
                eq(result.ok, true); eq(result.answer.response, "ClientCommandsResponse_OK");

                return got.goToGarage();
            }).then(function (result) {
                eq(result.ok, false, "the game answered, and said no"); eq(result.why, "the game said ClientCommandsResponse_FAILED");
                eq(got.tell("SomeCommandWithNoAnswer", { a: 1 }), true);

                return wait(20);
            }).then(function () {
                ok(window.engine.sent.indexOf("OnUICommand SomeCommandWithNoAnswer") >= 0, "handed to the engine");
                eq(got.busy(), false);

                return got.ask("", {});
            }).then(function (result) {
                eq(result.ok, false); eq(result.why, "bad-name");
                window.engine = undefined;

                return got.ask("SettingsRequestVideoPresetList", {});
            }).then(function (result) {
                eq(result.ok, false); eq(result.why, "no-engine");
                eq(got.tell("Anything", {}), false, "no engine to hand it to");
            });
        });
    }).then(function () { window.engine = had; H.finish([]); }, function () { window.engine = had; H.finish([]); });
}());
