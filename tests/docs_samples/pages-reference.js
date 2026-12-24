/*
 * The samples of docs/reference/pages-reference.md, run word for word (see kit.js). The game's components are stood
 * in for by a custom element with the one method the sample hooks; the controls are the part's own, as it makes them.
 * The UI APPS tab itself is the game's page, so `settingsSection` is stood in for: it hands the sample's `build` a
 * body and the four calls of its context, and the case plays Apply and Cancel.
 */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const P = ACEUIAppLoader.pages;
    const me = ACEUIAppLoader.app("pagessample");

    t("pages reference, the simple example: the button is put before the game's own, pressed by click and by Confirm, and undone", function () {
        let presses = 0;

        customElements.define("ks-pausemenu", class extends HTMLElement {
            onTemplateLoaded() {
                const exit = document.createElement("div");

                exit.id = "btnExit";
                this.appendChild(exit);
            }
        });

        const menu = document.createElement("ks-pausemenu");

        document.body.appendChild(menu);

        const got = run(S.simple, { me: me, openMine: function () { presses += 1; } }, ["unhook"]);

        eq(menu.children.length, 0, "not drawn yet: nothing added");
        menu.onTemplateLoaded();
        eq(menu.children.length, 2);

        const button = menu.firstChild;

        eq(button.tagName.toLowerCase(), "ks-btnbasic"); eq(button.textContent, "MY APP");
        eq(button.nextSibling.id, "btnExit", "before the game's own button");
        ok(button.classList.contains("focusable"), "a controller can reach it");
        button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        button.dispatchEvent(new CustomEvent("sn:enter-down", { bubbles: true }));
        eq(presses, 2, "a click, and the game's Confirm");
        got.unhook();
        eq(menu.querySelector("ks-btnbasic"), null, "the unhook removed the button");
        menu.remove();
    });

    t("pages reference, the advanced example: three controls with their values, Apply keeps what was set, and Cancel puts every control back", function () {
        const hadSection = P.settingsSection, hadSet = P.setValue, hadToggle = P.setToggle;
        const body = document.createElement("div");
        const ctx = { page: "settings.html", dirty: 0, apply: [], cancel: [] };
        const stored = [];
        const put = [];
        const saved = { size: "MEDIUM", opacity: 80, sound: true };
        let section = null;

        ctx.markDirty = function () { ctx.dirty += 1; };
        ctx.onApply = function (fn) { ctx.apply.push(fn); };
        ctx.onCancel = function (fn) { ctx.cancel.push(fn); };
        P.settingsSection = function (options) { section = options; options.build(body, ctx); return function () { return true; }; };
        P.setValue = function (node, value) { put.push(node.querySelector("[slot=name]").firstChild.textContent + "=" + value); };
        P.setToggle = function (node, on) { put.push(node.querySelector("[slot=name]").firstChild.textContent + "=" + on); };
        try {
            const got = run(S.advanced, { me: me, load: function () { return Object.assign({}, saved); }, store: function (value) { stored.push(JSON.stringify(value)); } }, ["remove", "SIZES"]);
            const change = function (node, value, index) { node.dispatchEvent(new CustomEvent("onSliderValueChanged", { detail: { value: value, index: index } })); };

            eq(section.owner, "pagessample"); eq(section.title, "MY APP"); eq(typeof got.remove, "function");
            eq(body.children.length, 3);

            const size = body.children[0], opacity = body.children[1], sound = body.children[2];

            eq(size.getAttribute("values"), JSON.stringify(got.SIZES));
            eq(opacity.getAttribute("min"), "20"); eq(opacity.getAttribute("max"), "100"); eq(opacity.getAttribute("step"), "10");
            eq(opacity.querySelector("[slot=unit]").textContent, "%"); ok(opacity.textContent.indexOf("background only") >= 0, "the note beside the label");
            eq(sound.getAttribute("values"), JSON.stringify(P.OFF_ON));
            put.length = 0;

            // the player changes all three, then cancels
            change(size, "LARGE", 2); change(opacity, 40, 2); change(sound, P.OFF_ON[0], 0);
            eq(ctx.dirty, 3, "each change lights Apply up");
            ctx.cancel.forEach(function (fn) { fn(); });
            eq(put.join(","), "Size=MEDIUM,Opacity=80,Sound=true", "every control is put back");
            eq(stored.length, 0);

            // and again, then applies
            change(size, "SMALL", 0); change(sound, P.OFF_ON[0], 0);
            ctx.apply.forEach(function (fn) { fn(); });
            eq(stored.join("|"), "{\"size\":\"SMALL\",\"opacity\":80,\"sound\":false}");

            // a later Cancel goes back to what was applied, not to what was there at the start
            put.length = 0;
            change(opacity, 20, 0);
            ctx.cancel.forEach(function (fn) { fn(); });
            eq(put.join(","), "Size=SMALL,Opacity=80,Sound=false");
        } finally { P.settingsSection = hadSection; P.setValue = hadSet; P.setToggle = hadToggle; }
    });

    H.finish([]);
}());
