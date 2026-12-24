/* The samples of docs/reference/keys-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample, key = window.__sampleKey;

    t("keys reference, the simple example: the key hides and shows the app, and detach unbinds it", function () {
        const root = document.createElement("div");

        document.body.appendChild(root);

        const got = run(S.simple, {}, ["attach", "detach"]);
        const state = got.attach(root);

        key("keydown", "Insert");
        eq(root.style.display, "none");
        eq(key("keydown", "Insert").defaultPrevented, true, "the key is the app's");
        eq(root.style.display, "");
        key("keydown", "Home");
        eq(root.style.display, "", "another key is not");
        got.detach(state);
        key("keydown", "Insert");
        eq(root.style.display, "", "unbound in detach");
        root.remove();
    });

    t("keys reference, the advanced example: a key the player can change, a key held, and a key read by hand", function () {
        const calls = [];
        const me = ACEUIAppLoader.app("keysample");
        const state = {};
        const box = document.createElement("input");
        const got = run(S.advanced, {
            me: me,
            state: state,
            toggle: function () { calls.push("toggle"); },
            peek: function (s, on) { calls.push("peek " + on); },
            close: function () { calls.push("close"); }
        }, ["onKey"]);

        document.body.appendChild(box);
        key("keydown", "Insert");
        eq(calls.join(","), "toggle");

        // the player picks another key: it works at once, and the old one no longer does
        ACEUIAppLoader.settings.set(me.name, "toggleKey", "Home");
        key("keydown", "Insert"); key("keydown", "Home");
        eq(calls.join(","), "toggle,toggle");

        // not while typing
        key("keydown", "Home", box);
        eq(calls.length, 2);

        key("keydown", "Tab"); key("keyup", "Tab");
        eq(calls.slice(2).join(","), "peek true,peek false");

        calls.length = 0;
        got.onKey({ code: "Escape", target: document.body });
        got.onKey({ code: "Escape", target: box });
        eq(calls.join(","), "close", "read by hand: Escape closes, and not from a text box");

        ["unbindToggle", "unbindDown", "unbindUp"].forEach(function (name) { eq(typeof state[name], "function", name); state[name](); });
        calls.length = 0;
        key("keydown", "Home"); key("keydown", "Tab"); key("keyup", "Tab");
        eq(calls.length, 0, "all unbound");
        box.remove();
    });

    H.finish(window.__warn.map(function (w) { return "WARN " + w; }));
}());
