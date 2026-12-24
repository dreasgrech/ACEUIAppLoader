/* The samples of docs/reference/scroll-reference.md, run word for word (see kit.js). */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const style = document.createElement("style");

    // the stylesheet the page shows, with a row height so that the numbers are known
    style.textContent = ".my-list { height: 100px; overflow: hidden; } .my-list div { height: 20px; }"
        + " .my-track { width: 8px; height: 100px; } .my-thumb { width: 100%; }"
        + " .my-track.nofit { opacity: 0; pointer-events: none; }";
    document.head.appendChild(style);

    const build = function () {
        const root = document.createElement("div");
        const names = ["my-list", "my-track"];

        names.forEach(function (name) { const node = document.createElement("div"); node.className = name; root.appendChild(node); });
        root.lastChild.appendChild(document.createElement("div")).className = "my-thumb";
        document.body.appendChild(root);

        return root;
    };
    const wheel = function (node, deltaY) { node.dispatchEvent(new WheelEvent("wheel", { deltaY: deltaY, bubbles: true, cancelable: true })); };

    t("scroll reference, the simple example: the scrollbar appears when the rows no longer fit, the wheel scrolls, and detach lets go", function () {
        const root = build();
        const got = run(S.simple, {}, ["attach", "addRow", "detach"]);
        const state = got.attach(root);
        const track = root.querySelector(".my-track"), thumb = root.querySelector(".my-thumb");
        let i;

        got.addRow(state, "one");
        eq(track.classList.contains("nofit"), true, "everything fits: no scrollbar");

        for (i = 0; i < 9; i += 1) { got.addRow(state, "row " + i); }

        eq(track.classList.contains("nofit"), false);
        eq(thumb.style.height, "50px", "ten rows of twenty in a box of a hundred: the thumb is half the track");
        wheel(state.list, -100);
        eq(state.list.scrollTop, 25, "a wheel notch is a quarter of the visible height, and the engine's sign is the other way round");
        got.detach(state);
        wheel(state.list, -100);
        eq(state.list.scrollTop, 25, "detached");
        root.remove();
    });

    t("scroll reference, the advanced example: it follows the newest line until the player scrolls away, and the button brings it back", function () {
        const root = build();
        const list = root.querySelector(".my-list"), track = root.querySelector(".my-track"), thumb = root.querySelector(".my-thumb");
        const followButton = document.createElement("div");
        const got = run(S.advanced, { list: list, track: track, thumb: thumb, followButton: followButton }, ["scroller", "addLine", "resized", "cleanUp"]);
        let i;

        for (i = 0; i < 10; i += 1) { got.addLine("line " + i); }

        eq(list.scrollTop, 100, "at the newest line"); eq(got.scroller.following(), true);
        eq(followButton.classList.contains("shown"), false);

        wheel(list, 100);                   // up, by the engine's sign
        eq(list.scrollTop, 75); eq(got.scroller.following(), false);
        eq(followButton.classList.contains("shown"), true, "the button to follow again is offered");
        got.addLine("while reading");
        eq(list.scrollTop, 75, "a new line does not move a player who is reading");

        followButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        eq(got.scroller.following(), true); eq(list.scrollTop, list.scrollHeight - 100);
        eq(followButton.classList.contains("shown"), false);

        got.resized();
        ok(thumb.style.height !== "", "measured again");
        got.cleanUp();
        eq(got.scroller.detached(), true);
        got.scroller.toBottom(); got.scroller.sync();           // a detached scroller does nothing, and does not throw
        root.remove();
    });

    H.finish(window.__warn.map(function (w) { return "WARN " + w; }));
}());
