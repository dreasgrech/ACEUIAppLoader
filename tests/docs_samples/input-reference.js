/*
 * The samples of docs/reference/input-reference.md, run word for word (see kit.js). The game's two switches are stood
 * in for by `ksUI.menuState`, which records what it is told.
 */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const I = ACEUIAppLoader.input;
    const had = window.ksUI;
    const told = [];
    const down = function (node) { node.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })); };

    window.ksUI = { menuState: { toggleKeyboardInput: function (on) { told.push("text " + on); }, ignoreInputActions: function (on) { told.push("actions " + on); } } };

    t("input reference, the simple example: the keyboard is the box's while it has the focus, and detach lets go", function () {
        const root = document.createElement("div");
        const me = ACEUIAppLoader.app("inputsimple");

        document.body.appendChild(root);

        const got = run(S.simple, { me: me }, ["attach", "detach"]);
        const state = got.attach(root);

        eq(I.isCaptured(), false);
        state.box.focus();
        eq(I.holders().join(","), "inputsimple"); eq(told.join(","), "text true,actions true", "both of the game's switches");
        state.box.blur();
        eq(I.isCaptured(), false);
        state.box.focus();
        got.detach(state);
        eq(I.isCaptured(), false, "let go at detach, focused or not"); eq(root.children.length, 0);
        root.remove();
    });

    t("input reference, the advanced example: taken on a click inside, given back on a click outside, shown to the player, and held by a rule of the app's own", function () {
        const panel = document.createElement("div"), hint = document.createElement("div"), inside = document.createElement("div");
        const me = ACEUIAppLoader.app("inputadvanced");
        let reached = 0;
        const body = function () { reached += 1; };

        panel.appendChild(inside); panel.appendChild(hint);
        document.body.appendChild(panel);

        const got = run(S.advanced, { me: me, panel: panel, hint: hint }, ["releasePanel", "tick", "openMenu", "closeMenu", "onDown", "cleanUp"]);

        got.tick();
        eq(hint.textContent, "click to type"); eq(panel.classList.contains("has-keyboard"), false);
        down(inside); got.tick();
        eq(hint.textContent, "typing here"); eq(panel.classList.contains("has-keyboard"), true);
        down(document.body); got.tick();
        eq(hint.textContent, "click to type");

        // another app has the keyboard
        I.capture("somebody");
        got.tick();
        eq(hint.textContent, "another app is typing");

        // the app's own rule, counted with the other holder
        got.openMenu(); got.openMenu();
        eq(I.holders().sort().join(","), "inputadvanced,somebody");
        got.closeMenu();
        eq(I.holders().join(","), "somebody", "the same owner counted once"); eq(I.isCaptured(), true, "the other app still has it");
        I.release("somebody");

        // a press inside the panel goes no further; one outside does
        document.body.addEventListener("mousedown", body);
        panel.addEventListener("mousedown", got.onDown);
        down(inside); eq(reached, 0);
        document.body.removeEventListener("mousedown", body);

        got.openMenu();
        got.cleanUp();
        eq(I.isCaptured(), false, "everything of the app's is let go");
        down(inside);
        eq(I.isCaptured(), false, "and unbound");
        panel.remove();
    });

    window.ksUI = had;
    H.finish([]);
}());
