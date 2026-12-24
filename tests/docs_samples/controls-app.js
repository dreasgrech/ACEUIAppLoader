/*
 * The app of docs/controls/building-controls.md, put together from the pages by tests/test_docs_samples.py
 * (`window.__samples` is { script, sheet }), run as the loader runs an app: known to the loader, its root made, its script
 * run as a script of the page and started by its own `me.mount`, frames stepped.
 */
// once the page is whole, as an app's page is by the time its script runs: mount starts the app at once from then on
document.addEventListener("DOMContentLoaded", function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples;
    const root = document.createElement("div");
    const style = document.createElement("style");
    let at = 1000;
    const frames = function (n) { let i; for (i = 0; i < n; i += 1) { at += 16; window.__clock.step(at); } };

    root.id = "controls"; root.setAttribute(ACEUIAppLoader.loader.APP_ATTR, "controls");
    document.getElementById("center").appendChild(root);
    ACEUIAppLoader.loader.apps.push({ name: "controls", status: "loaded", info: { title: "Controls", version: "1.0.0" }, base: "" });
    style.textContent = S.sheet;
    document.head.appendChild(style);
    window.ModelCurrentCar = { has_focused_car: true, display_speed_kmh: 183.6, gas_percent: 0.97, rpm_percent: 0.95 };

    t("the controls app: it starts, and every control shows the car's values", function () {
        // as a script of the page, which is how the loader adds an app's
        const script = document.createElement("script");

        script.textContent = S.script;
        document.head.appendChild(script);

        // nothing of the app's is a name of the page's, and its own `me.mount` has started it
        ["me", "attach", "detach", "makeBar", "makeGauge"].forEach(function (name) { eq(window.eval("typeof " + name), "undefined", name + " is not a name of the page's"); });
        ok(root.firstChild !== null, "started by its own mount");

        frames(400);
        eq(root.querySelector(".myapp-readout-value").textContent, "184 km/h");
        eq(parseFloat(root.querySelector(".myapp-bar-fill").style.transform.replace("scaleX(", "")), 0.97); eq(root.querySelector(".myapp-bar").classList.contains("myapp-warn"), true);
        eq(root.querySelector(".myapp-dial-number").textContent, "95%"); eq(root.querySelector(".myapp-dial").classList.contains("myapp-redline"), true);
        ok(ACEUIAppLoader.toArray(root.querySelectorAll(".myapp-graph-bar")).some(function (bar) { return bar.style.transform === "scaleY(0.97)"; }), "the graph has readings");
        eq(root.querySelectorAll(".myapp-graph-bar").length, 240);
        ok(root.getBoundingClientRect().width > 0 && root.querySelector(".myapp-graph").getBoundingClientRect().height > 0, "and it has a size with the pages' own stylesheet");
    });

    t("the controls app: the switch hides the graph and remembers it, the button shows it again, and nothing is drawn with the HUD hidden", function () {
        const box = root.querySelector(".myapp-switch"), button = root.querySelector(".myapp-button");
        const click = function (node) { node.dispatchEvent(new MouseEvent("click", { bubbles: true })); };

        click(box);
        eq(root.classList.contains("controls-nograph"), true); eq(root.querySelector(".myapp-graph").getBoundingClientRect().height, 0);
        click(button);
        eq(root.classList.contains("controls-nograph"), false); eq(root.querySelector(".myapp-switch-knob").textContent, "ON");

        document.body.classList.add(ACEUIAppLoader.HUD_HIDDEN_CLASS);
        window.ModelCurrentCar.display_speed_kmh = 50;
        frames(5);
        eq(root.querySelector(".myapp-readout-value").textContent, "184 km/h");
        document.body.classList.remove(ACEUIAppLoader.HUD_HIDDEN_CLASS);
        frames(2);
        eq(root.querySelector(".myapp-readout-value").textContent, "50 km/h");
        ACEUIAppLoader.app("controls").forget("graph");
    });

    H.finish([]);
});
