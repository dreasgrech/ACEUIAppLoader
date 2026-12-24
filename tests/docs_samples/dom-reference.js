/* The samples of docs/reference/dom-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const click = function (node) { node.dispatchEvent(new MouseEvent("click", { bubbles: true })); };

    t("dom reference, the simple example: clicks are counted, and not after detach", function () {
        const root = document.createElement("div");

        document.body.appendChild(root);

        const got = run(S.simple, {}, ["attach", "detach"]);
        const state = got.attach(root);

        eq(root.textContent, "Clicks: 0");
        click(root); click(root);
        eq(root.textContent, "Clicks: 2"); eq(state.bag.count(), 1);
        got.detach(state);
        eq(root.children.length, 0); eq(state.bag.count(), 0);
        click(root);
        eq(state.clicks, 2, "the listener is gone");
        root.remove();
    });

    t("dom reference, the advanced example: the list rebuilt, one listener for every row, the game's button pressed, everything taken off", function () {
        const list = document.createElement("div");
        const graph = document.createElement("div");
        const button = document.createElement("div");
        const chosen = [];
        let pressed = 0;

        button.id = "btnResume";
        button.addEventListener("click", function () { pressed += 1; });
        [list, graph, button].forEach(function (node) { document.body.appendChild(node); });
        try {
            const got = run(S.advanced, { list: list, graph: graph, select: function (id) { chosen.push(id); } }, ["render", "cleanUp", "resumed", "bag"]);

            eq(got.resumed, true); eq(pressed, 1, "the game's button was pressed");
            got.render([{ id: "a", name: "Alfa", fuel: 0.5 }, { id: "b", name: "BMW", fuel: 0.05 }]);
            eq(list.children.length, 2);
            eq(list.children[0].firstChild.textContent, "Alfa"); eq(list.children[0].lastChild.style.width, "50%");
            eq(list.children[1].classList.contains("low"), true); eq(list.children[0].classList.contains("low"), false);
            ok(list.children[0].lastChild.style.backgroundColor !== "", "the bar has the palette's accent");

            // rebuilt: no rows left over, and the one listener still serves the new rows, the bar inside a row included
            got.render([{ id: "c", name: "Cupra", fuel: 1 }]);
            eq(list.children.length, 1);
            click(list.children[0].lastChild);
            eq(chosen.join(","), "c"); eq(got.bag.count(), 1);

            window.dispatchEvent(new Event("resize"));      // nothing to assert but that it does not throw without a size
            eq(got.cleanUp(), 1, "one listener was in the bag");
            click(list.children[0]);
            eq(chosen.length, 1, "taken off");

            // a page without the button: nothing pressed, and no throw
            button.remove();
            eq(run(S.advanced, { list: list, graph: graph, select: function () { return undefined; } }, ["resumed", "cleanUp"]).resumed, false);
        } finally { [list, graph, button].forEach(function (node) { node.remove(); }); }
    });

    H.finish(window.__warn.map(function (w) { return "WARN " + w; }));
}());
