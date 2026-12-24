/*
 * The recipes of docs/example/recipes-for-*.md, run word for word (see kit.js). `window.__samples` is
 * { panel: { heading: code }, game: { heading: code } }: each js block of the two pages under the heading it stands under.
 */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample, key = window.__sampleKey;
    const NAME = "my-recipes";
    const me = ACEUIAppLoader.app(NAME);
    const root = document.createElement("div");
    const cases = [];
    const recipe = function (page, heading) {
        if (typeof S[page][heading] !== "string") { throw new Error("no recipe under \"" + heading + "\" on the " + page + " page"); }

        return S[page][heading];
    };

    root.id = NAME;
    document.getElementById("center").appendChild(root);

    t("recipes for a panel: in a car or not, a write only on a change, a part shown and hidden, the two HUDs", function () {
        const inCar = run(recipe("panel", "Do nothing unless the player is in a car"), {}, ["inCar"]).inCar;
        const had = { car: window.ModelCurrentCar, ui: window.ModelUIState };

        window.ModelCurrentCar = undefined; eq(inCar(), false, "no car object yet");
        window.ModelCurrentCar = { has_focused_car: false }; eq(inCar(), false);
        window.ModelCurrentCar = { has_focused_car: true }; eq(inCar(), true);

        const node = document.createElement("div");
        let writes = 0;
        const write = run(recipe("panel", "Write to the page only on a change"), {}, ["writer"]).writer(node);

        new MutationObserver(function () {}).observe(node, { childList: true });
        Object.defineProperty(node, "textContent", { set: function (v) { writes += 1; node.setAttribute("data-text", v); }, get: function () { return node.getAttribute("data-text"); } });
        write("a"); write("a"); write("b"); write("b");
        eq(writes, 2, "two different texts, two writes"); eq(node.textContent, "b");

        const showPart = run(recipe("panel", "Show or hide a part"), {}, ["showPart"]).showPart;

        showPart(node, false); eq(node.classList.contains("my-hidden"), true);
        showPart(node, true); eq(node.classList.contains("my-hidden"), false);

        const hudKind = run(recipe("panel", "Tell the racing HUD from the free roam HUD"), {}, ["hudKind"]).hudKind;

        window.ModelUIState = undefined; eq(hudKind(), "racing");
        window.ModelUIState = { gamemode: "timing" }; eq(hudKind(), "racing");
        window.ModelUIState = { gamemode: "freeroam" }; eq(hudKind(), "freeroam");
        window.ModelCurrentCar = had.car; window.ModelUIState = had.ui;
    });

    t("recipes for a panel: a slow clock, the two kinds of key, a remembered value, the options opened, a text box that takes the keyboard", function () {
        const state = {};
        const onFrame = run(recipe("panel", "Work a few times a second, not every frame"), { state: state }, ["onFrame"]).onFrame;
        let now = 10000, i;

        for (i = 0; i < 61; i += 1) { onFrame(now); now += 16.6667; }

        ok(state.readings >= 3 && state.readings <= 5, "about a second of frames, about four readings: " + state.readings);

        run(recipe("panel", "A show/hide key the player can change"), { me: me }, []);
        eq(me.shown(), true);
        key("keydown", "Insert");
        eq(me.shown(), false, "the key hides the app");
        key("keydown", "Insert");
        eq(me.shown(), true, "and shows it again");
        ACEUIAppLoader.settings.set(NAME, "toggleKey", "F9");
        key("keydown", "Insert");
        eq(me.shown(), true, "the old key no longer does anything");
        key("keydown", "F9");
        eq(me.shown(), false, "the player's new key does");
        key("keydown", "F9");

        const unbind = run(recipe("panel", "A key that does something else"), { state: state }, ["unbind"]).unbind;

        key("keydown", "F7"); eq(state.marked, true);
        state.marked = false; unbind(); key("keydown", "F7"); eq(state.marked, false, "unbound");

        eq(run(recipe("panel", "Remember a small value"), { me: me }, ["laps"]).laps, 12);
        eq(me.recall("laps", 0), 12);
        me.forget("laps");

        const openOptions = run(recipe("panel", "Open your options from your own button"), { me: me, root: root }, ["openOptions"]).openOptions;

        openOptions(); eq(ACEUIAppLoader.settings.isOpen(NAME), true);
        ACEUIAppLoader.settings.close(NAME);

        const calls = [];
        const hadUi = window.ksUI;

        window.ksUI = { menuState: { toggleKeyboardInput: function (on) { calls.push(on); }, ignoreInputActions: function () {} } };
        try {
            const got = run(recipe("panel", "Let the player type without driving the car"), { me: me, root: root }, ["box", "release"]);

            eq(got.box.parentNode, root);
            got.box.dispatchEvent(new Event("focus"));
            eq(calls.pop(), true, "the keyboard is taken while the box has the focus");
            eq(ACEUIAppLoader.input.holders().join(), NAME, "under the app's own name, so another app's hold is not let go with it");
            got.release();
            eq(calls.pop(), false, "and given back");
            got.box.remove();
        } finally { window.ksUI = hadUi; }
    });

    t("recipes for the game and the player: each call is one the library has", function () {
        eq(typeof me.notify, "function"); eq(typeof me.dialog, "function"); eq(typeof me.log, "function");
        eq(typeof ACEUIAppLoader.game.request, "function"); eq(typeof ACEUIAppLoader.persist.updateStore, "function");
        eq(typeof ACEUIAppLoader.ready, "function"); eq(typeof ACEUIAppLoader.loader.running, "function");
    });

    cases.push(window.__sampleCase("recipes for the game and the player: told, asked, data switched on, the game asked, saved, another app asked after, a newer part, logged", function () {
        const said = [];
        const state = { laps: [1, 2] };
        const asked = [];
        // the app handle, with what goes to the game stood in for: what the recipes do with the answers is what is tested
        const fake = { name: NAME, notify: function (text) { said.push("notify " + text); }, log: function (text) { said.push("log " + text); },
            dialog: function (options) { asked.push(options); return Promise.resolve(asked.length === 1 ? "cancel" : "confirm"); } };
        const had = { ui: window.ksUI, request: ACEUIAppLoader.game.request, update: ACEUIAppLoader.persist.updateStore, running: ACEUIAppLoader.loader.running };
        const enabled = [];
        let stored = null;

        run(recipe("game", "Tell the player something"), { me: fake }, []);
        eq(said.pop(), "notify Lap saved");

        run(recipe("game", "Write a line to the log"), { me: fake, state: state }, []);
        eq(said.pop(), "log ready, 2 lap(s)");

        window.ksUI = { Models: { Disabled: ["ModelCarsOnTrack"], enable: function (name) { enabled.push(name); } } };
        run(recipe("game", "Read data the game does not always fill in"), {}, []);
        eq(enabled.join(), "ModelCarsOnTrack");
        window.ksUI = { Models: { Disabled: [], enable: function (name) { enabled.push(name); } } };
        run(recipe("game", "Read data the game does not always fill in"), {}, []);
        eq(enabled.length, 1, "already on: not asked again");
        window.ksUI = undefined;
        run(recipe("game", "Read data the game does not always fill in"), {}, []);
        window.ksUI = had.ui;

        run(recipe("game", "Use something only a newer loader has"), { state: state }, []);
        eq(state.pad, true, "this loader has the navigation");

        ACEUIAppLoader.loader.running = function (name) { return name === "pedalgraph"; };
        run(recipe("game", "Ask whether another app is running"), { state: state }, []);

        ACEUIAppLoader.game.request = function (name, payload) {
            // as the game answers it: the file names under `filenames` (what the loader itself reads to find the apps)
            return name === "SettingsRequestVideoPresetList" && payload && payload.version === 0
                ? Promise.resolve({ __Type: "SettingsResponseVideoPresetList", filenames: ["High", "ACEUIAppLoader-myapp"] }) : Promise.reject({ code: "timeout" });
        };
        run(recipe("game", "Ask the game a question"), { me: fake, state: state }, []);
        ACEUIAppLoader.persist.updateStore = function (name, change) { stored = { name: name, value: change(stored && stored.value) }; return Promise.resolve(stored.value); };
        run(recipe("game", "Save something that survives a restart"), { me: fake, state: state }, []);
        run(recipe("game", "Save something that survives a restart"), { me: fake, state: state }, []);

        run(recipe("game", "Ask before doing something"), { me: fake, state: state }, []);

        return new Promise(function (resolve) { window.setTimeout(resolve, 50); }).then(function () {
            eq(state.laps.length, 2, "the first answer was no: nothing deleted");
            run(recipe("game", "Ask before doing something"), { me: fake, state: state }, []);

            return new Promise(function (resolve) { window.setTimeout(resolve, 50); });
        }).then(function () {
            eq(state.laps.length, 0, "confirmed: deleted");
            eq(asked[0].confirm, "DELETE");
            eq(state.pedals, true, "asked once every app has loaded");
            eq(state.presets.join(), "High,ACEUIAppLoader-myapp", "the names the game sent, not the answer's field names");
            eq(state.saved, true);
            eq(stored.name, "myapp.save"); eq(stored.value.laps, 2, "a first save and then one more lap");

            // the game does not answer, the save is refused: said in the log, and nothing thrown
            ACEUIAppLoader.game.request = function () { return Promise.reject({ code: "timeout" }); };
            ACEUIAppLoader.persist.updateStore = function () { return Promise.reject({ code: "refused" }); };
            run(recipe("game", "Ask the game a question"), { me: fake, state: state }, []);
            run(recipe("game", "Save something that survives a restart"), { me: fake, state: state }, []);

            return new Promise(function (resolve) { window.setTimeout(resolve, 50); });
        }).then(function () {
            eq(said.join("|"), "log no answer (timeout)|log not saved (refused)");
        }).then(function () {
            ACEUIAppLoader.game.request = had.request; ACEUIAppLoader.persist.updateStore = had.update; ACEUIAppLoader.loader.running = had.running;
        }, function (e) {
            ACEUIAppLoader.game.request = had.request; ACEUIAppLoader.persist.updateStore = had.update; ACEUIAppLoader.loader.running = had.running;
            throw e;
        });
    }));

    Promise.all(cases).then(function () { H.finish([]); });
}());
