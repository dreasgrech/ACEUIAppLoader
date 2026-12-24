/* The samples of docs/reference/panel-reference.md, run word for word (see kit.js), in a container the size of a screen. */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const P = ACEUIAppLoader.panel;
    const center = document.getElementById("center");
    let at = 1000;
    const frames = function (n) { let i; for (i = 0; i < n; i += 1) { at += 16; window.__clock.step(at); } };
    const box = function (id) {
        const node = document.createElement("div");

        node.id = id;
        node.style.position = "absolute"; node.style.left = "50px"; node.style.top = "60px"; node.style.width = "200px"; node.style.height = "100px";
        center.appendChild(node);

        return node;
    };
    const drag = function (node, dx, dy) {
        const r = node.getBoundingClientRect();
        const x = r.left + 10, y = r.top + 10;

        node.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }));
        window.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x + dx, clientY: y + dy }));
        window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0, clientX: x + dx, clientY: y + dy }));
    };

    t("panel reference, the simple example: the panel shows once its position is settled, drags, remembers, and lets go at detach", function () {
        const me = ACEUIAppLoader.app("panelsimple");
        const root = box("panelsimple");
        const got = run(S.simple, { me: me }, ["attach", "detach"]);
        const state = got.attach(root);

        eq(root.style.visibility, "hidden", "hidden until its stored position is applied");
        frames(200);
        eq(root.style.visibility, "", "shown");
        ok(P.attached().some(function (entry) { return entry.root === root && entry.owner === "panelsimple"; }), "attached under the app's name");
        drag(root, 300, 200);
        eq(root.style.left, "350px"); eq(root.style.top, "260px");
        ok(localStorage.getItem(me.storageKey) !== null, "and the position is stored");
        got.detach(state);
        eq(P.attached().some(function (entry) { return entry.root === root; }), false);
        eq(state.loop.running, false);
        drag(root, 50, 50);
        eq(root.style.left, "350px", "no longer draggable");
        root.remove();
    });

    t("panel reference, the advanced example: two panels under ids of their own, a button that presses instead of dragging, and a right-click handed on", function () {
        const me = ACEUIAppLoader.app("paneladvanced");
        const root = box("paneladvanced"), gauges = box("paneladvanced-gauges");
        const resetButton = document.createElement("div");
        const lines = [];
        const hadLog = me.log;
        const hadRight = ACEUIAppLoader.settings.rightClick;
        let rights = 0;

        root.appendChild(resetButton);
        ACEUIAppLoader.settings.rightClick = function (name, node) { rights += 1; eq(name, "paneladvanced"); eq(node, root); return true; };
        try {
            const got = run(S.advanced, { me: Object.assign({}, me, { log: function (text) { lines.push(text); } }), root: root, gauges: gauges, resetButton: resetButton }, ["main", "second", "tick", "where", "cleanUp"]);
            let i;

            for (i = 0; i < 200; i += 1) { at += 16; got.tick(at); }

            eq(P.attached().filter(function (entry) { return entry.owner === "paneladvanced"; }).length, 2);
            eq(got.second.hudId, me.hudId + "_gauges");

            drag(root, 400, 100);
            eq(root.style.left, "450px");
            ok(lines.some(function (line) { return line.indexOf("% across the screen") > 0; }), "onSaved was told: " + lines.join(" | "));

            // the button presses, and puts the panel back; a press on it starts no drag
            drag(resetButton, 300, 300);
            eq(root.style.left, "450px", "a drag begun on the button moves nothing");
            resetButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            eq(root.style.left, "100px"); eq(root.style.top, "100px");
            eq(Math.round(got.where().fx * 1600), 100, "as a fraction of the screen");

            root.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 2, clientX: 110, clientY: 110 }));
            eq(rights, 1, "a right-click is handed to the options window");
            got.cleanUp();
            eq(P.attached().filter(function (entry) { return entry.owner === "paneladvanced"; }).length, 0);
        } finally { ACEUIAppLoader.settings.rightClick = hadRight; root.remove(); gauges.remove(); }
    });

    H.finish([]);
}());
