/*
 * The samples of docs/reference/nav-reference.md, run word for word (see kit.js), against the game's navigation
 * library stood in for as far as a section meets it (the fuller stand-in is in tests/lib/nav.html).
 */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const N = ACEUIAppLoader.nav;
    const had = window.SpatialNavigation;

    const makeNavigation = function () {
        const held = {};

        return {
            held: held,
            add: function (id, config) { if (held[id]) { throw new Error("has already existed"); } held[id] = config; },
            remove: function (id) { delete held[id]; },
            getSections: function () { return held; },
            makeFocusable: function () { return undefined; },
            focus: function (target) {
                const node = typeof target === "string" ? (held[target] ? document.querySelector(held[target].defaultElement || held[target].selector) : document.querySelector(target)) : target;

                if (!node) { return false; }

                node.focus();

                return document.activeElement === node;
            }
        };
    };
    const back = function () { const e = new CustomEvent("ui.action", { detail: "cancel", cancelable: true }); window.dispatchEvent(e); };
    const item = function (className, id) { const node = document.createElement("div"); node.className = className; if (id) { node.setAttribute("data-id", id); } return node; };

    t("nav reference, the simple example: the screen opens with the focus on its first item, Back closes it, and the section is gone", function () {
        const box = document.createElement("div");
        const me = ACEUIAppLoader.app("navsample");
        const sn = makeNavigation();
        let pageHeard = 0;
        const page = function () { pageHeard += 1; };

        box.id = "mybox"; box.appendChild(item("item")); box.appendChild(item("item"));
        document.body.appendChild(box);
        window.SpatialNavigation = sn;
        window.addEventListener("ui.action", page);
        try {
            const got = run(S.simple, { me: me, box: box }, ["open", "close"]);

            got.open();
            eq(box.style.display, ""); eq(sn.held["aceuiapploader.navsample"].restrict, "self-only");
            eq(document.activeElement, box.firstChild, "the focus is on the screen");
            back();
            eq(box.style.display, "none", "Back closed it"); eq(pageHeard, 0, "and the page did not hear that Back");
            eq(N.names().indexOf("aceuiapploader.navsample"), -1); eq(sn.held["aceuiapploader.navsample"], undefined);
            back();
            eq(pageHeard, 1, "the next Back is the game's");
            got.open(); got.close(); got.close();
            eq(N.names().length, 0, "closing twice is harmless");
        } finally { window.removeEventListener("ui.action", page); window.SpatialNavigation = had; N.leaveOwner("navsample"); box.remove(); }
    });

    t("nav reference, the advanced example: two sections of one app, Confirm handled by the app, a row added and focused, and a page with no navigation", function () {
        const box = document.createElement("div");
        const me = ACEUIAppLoader.app("navsample");
        const sn = makeNavigation();
        const chosen = [];
        const args = { me: me, box: box, choose: function (id) { chosen.push(id); }, closeBox: function () { return true; } };

        box.id = "mybox";
        box.appendChild(item("row", "a")); box.appendChild(item("row current", "b")); box.appendChild(item("button"));
        document.body.appendChild(box);
        window.SpatialNavigation = sn;
        try {
            const got = run(S.advanced, args, ["list", "buttons", "addRow", "cleanUp"]);

            eq(got.list.name, "aceuiapploader.navsample.list"); eq(got.buttons.name, "aceuiapploader.navsample.buttons");
            eq(got.list.held(), true); eq(N.names().join(","), "aceuiapploader.navsample.list,aceuiapploader.navsample.buttons");
            eq(sn.held[got.list.name].defaultElement, "#mybox .row.current");

            // Confirm on a row is the app's; on a button it is a press
            let pressed = 0;

            box.lastChild.addEventListener("click", function () { pressed += 1; });
            box.children[1].dispatchEvent(new CustomEvent("sn:enter-down", { bubbles: true }));
            box.lastChild.dispatchEvent(new CustomEvent("sn:enter-down", { bubbles: true }));
            eq(chosen.join(","), "b"); eq(pressed, 1);

            const fresh = item("row", "c");

            got.addRow(fresh);
            eq(fresh.getAttribute("tabindex"), "-1", "the new row can take focus"); eq(document.activeElement, fresh);
            got.cleanUp();
            eq(N.names().length, 0); eq(got.list.held(), false);

            // a page with no navigation: nothing is made, nothing throws, and the log says so
            window.SpatialNavigation = undefined;

            const none = run(S.advanced, args, ["list", "addRow", "cleanUp"]);

            eq(none.list.held(), false);
            none.addRow(item("row", "d")); none.cleanUp();
            ok(window.__log.some(function (line) { return line.indexOf("no navigation on ") >= 0 && line.indexOf("mouse only") >= 0; }));
        } finally { window.SpatialNavigation = had; N.leaveOwner("navsample"); box.remove(); }
    });

    H.finish([]);
}());
