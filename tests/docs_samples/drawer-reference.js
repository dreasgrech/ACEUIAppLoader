/* The samples of docs/surfaces/drawer-reference.md, run word for word (see kit.js). This page is not the HUD, so the mode is given by standing in for the one call that says it. */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const D = ACEUIAppLoader.drawer;
    const hadMode = D.currentMode;
    let mode = null;

    D.currentMode = function () { return mode; };

    t("drawer reference, the simple example: shown or hidden, the place, and the HUD where there is one", function () {
        const me = { name: "drawersimple" };
        const got = run(S.simple, { me: me }, ["describe"]);

        mode = null;
        eq(got.describe(), "drawersimple is shown; its place is on");
        D.currentMode = hadMode;
        D.setVisible("drawersimple", false);
        D.currentMode = function () { return mode; };
        eq(got.describe(), "drawersimple is hidden; its place is off");
        mode = D.MODE_FREEROAM;
        eq(got.describe(), "drawersimple is hidden; its place is off; this is the freeroam HUD");
        D.currentMode = hadMode; D.setVisible("drawersimple", true); D.currentMode = function () { return mode; };
    });

    t("drawer reference, the advanced example: each HUD its own, a companion brought up, the tip pinned and let go, and the player's right-click choice kept", function () {
        const calls = [];
        const hadRight = D.rightClickOn;
        let right = true;
        const got = run(S.advanced, {
            showNavigation: function () { calls.push("navigation"); },
            showLapTimes: function () { calls.push("laps"); },
            openMyScreen: function () { calls.push("screen"); }
        }, ["setUp", "bringUp", "showTip", "endTip", "onRightClick"]);

        mode = D.MODE_FREEROAM; got.setUp();
        mode = D.MODE_RACING; got.setUp();
        mode = null; got.setUp();
        eq(calls.join(","), "navigation,laps", "nothing off the HUD");

        D.currentMode = hadMode;
        try {
            D.setVisible("companion", false);
            eq(D.isVisible("companion"), false);
            eq(got.bringUp("companion"), true); eq(D.isVisible("companion"), true); eq(D.switchOf("companion"), true);

            got.showTip();
            eq(D.isPinned(), true);
            got.endTip();
            eq(D.isPinned(), false);

            D.rightClickOn = function () { return right; };
            calls.length = 0;
            eq(got.onRightClick(), true);
            right = false;
            eq(got.onRightClick(), false);
            eq(calls.join(","), "screen", "only while the player has it on");
        } finally { D.rightClickOn = hadRight; D.setVisible("companion", true); }
    });

    D.currentMode = hadMode;
    H.finish([]);
}());
