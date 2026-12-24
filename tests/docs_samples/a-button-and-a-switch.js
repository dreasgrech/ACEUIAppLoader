/* The samples of docs/controls/a-button-and-a-switch.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const click = function (node, button) { node.dispatchEvent(new MouseEvent("click", { bubbles: true, button: button || 0 })); };

    t("a button: pressed by the left button only, never the start of a drag, and a handler that throws breaks nothing", function () {
        const root = document.createElement("div");
        const make = run(S.simple, {}, ["makeButton"]).makeButton;
        let presses = 0;
        const button = make(root, "RESET", function () { presses += 1; });

        eq(button.textContent, "RESET"); eq(button.hasAttribute(ACEUIAppLoader.panel.NO_DRAG_ATTR), true, "the panel will not drag from it");
        click(button); click(button, 2); click(button, 1);
        eq(presses, 1);
        make(root, "BROKEN", function () { throw new Error("my mistake"); });
        click(root.lastChild);
        ok(window.__log.some(function (line) { return line.indexOf("[MyApp] BROKEN failed") >= 0; }), "said in the log");
    });

    t("a switch: it shows its state, tells the app of a click, remembers across a reload, and is set from code without telling", function () {
        const root = document.createElement("div");
        const me = ACEUIAppLoader.app("switchsample");
        const make = run(S.advanced, { me: me }, ["makeSwitch"]).makeSwitch;
        const told = [];
        const first = make(root, "Sound", "sound", true, function (on) { told.push(on); });
        const box = root.firstChild;

        eq(first.isOn(), true); eq(box.classList.contains("myapp-on"), true); eq(box.querySelector(".myapp-switch-knob").textContent, "ON");
        eq(box.hasAttribute("data-nodrag"), true);
        click(box); click(box, 2);
        eq(first.isOn(), false); eq(told.join(","), "false"); eq(box.querySelector(".myapp-switch-knob").textContent, "OFF");

        // built again, as after a reload: the player's choice, not the default
        const again = make(root, "Sound", "sound", true, function () { return undefined; });

        eq(again.isOn(), false, "remembered");
        again.set(true);
        eq(again.isOn(), true); eq(told.length, 1, "set from code: nobody is told");
        eq(make(root, "Sound", "sound", false, function () { return undefined; }).isOn(), true, "and that is remembered too");
        me.forget("sound");
    });

    H.finish([]);
}());
