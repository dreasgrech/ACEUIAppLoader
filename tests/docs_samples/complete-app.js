/*
 * The app of docs/example/, put together from its two pages by tests/test_docs_samples.py (`window.__samples` is
 * { script, sheet, info }: every js block of the step-by-step page in order, and the stylesheet and app.json of the first
 * page), run as the loader runs an app: known to the loader by its app.json, its root made, its script run as a script of
 * the page, started by its own `me.mount`, switched off and on by the loader's own switch, frames stepped.
 */
// once the page is whole, as an app's page is by the time its script runs: mount starts the app at once from then on
document.addEventListener("DOMContentLoaded", function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples;
    const NAME = "my-topspeed";
    const root = document.createElement("div");
    const style = document.createElement("style");
    const settings = ACEUIAppLoader.settings;
    let at = 1000;
    const frames = function (n) { let i; for (i = 0; i < n; i += 1) { at += 16; window.__clock.step(at); } };
    const text = function (className) { return root.querySelector("." + className).textContent; };
    const fill = function () { return parseFloat(root.querySelector(".topspeed-fill").style.transform.replace("scaleX(", "")); };
    const me = ACEUIAppLoader.app(NAME);
    const pressReset = function () { settings.specs(NAME).filter(function (spec) { return spec.key === "reset"; })[0].press(); };

    root.id = NAME; root.setAttribute(ACEUIAppLoader.loader.APP_ATTR, NAME);
    document.getElementById("center").appendChild(root);
    ACEUIAppLoader.loader.apps.push({ name: NAME, status: "loaded", info: S.info, base: "" });
    style.textContent = S.sheet;
    document.head.appendChild(style);
    window.ModelCurrentCar = { has_focused_car: true, display_speed_kmh: 183.6, gas_percent: 0.97 };
    me.forget("top");

    t("the complete app: it starts, shows the car, keeps the top speed, and follows its options", function () {
        const script = document.createElement("script");

        script.textContent = S.script;
        document.head.appendChild(script);

        // nothing of the app's is a name of the page's: another app may use the same words
        ["me", "settings", "attach", "detach", "reset", "running", "frame", "build"].forEach(function (name) {
            eq(window.eval("typeof " + name), "undefined", name + " is not a name of the page's");
        });
        // the app's own `me.mount` has started it, the root being there
        ok(root.firstChild !== null, "started by its own mount");

        frames(100);
        eq(text("topspeed-now"), "184 km/h"); eq(text("topspeed-best"), "Top 184 km/h"); eq(fill(), 0.97);
        ok(root.getBoundingClientRect().width > 0 && root.querySelector(".topspeed-bar").getBoundingClientRect().height > 0, "it has a size with the page's own stylesheet");
        eq(me.recall("top", 0), 184, "the top speed is kept for the next page");

        // slower: the speed follows, the top speed stays
        window.ModelCurrentCar.display_speed_kmh = 50; window.ModelCurrentCar.gas_percent = 0.2;
        frames(3);
        eq(text("topspeed-now"), "50 km/h"); eq(text("topspeed-best"), "Top 184 km/h"); eq(fill(), 0.2);

        // the options: the unit at once, the bar hidden by the stylesheet, Reset from the options' own button
        settings.set(NAME, "unit", "mph");
        frames(2);
        eq(text("topspeed-now"), "31 mph"); eq(text("topspeed-best"), "Top 114 mph");
        settings.set(NAME, "showThrottle", false);
        eq(root.querySelector(".topspeed-bar").getBoundingClientRect().height, 0, "the bar is hidden");
        settings.set(NAME, "showThrottle", true);
        ok(root.querySelector(".topspeed-bar").getBoundingClientRect().height > 0, "and shown again");
        pressReset();
        frames(2);
        eq(text("topspeed-best"), "Top 31 mph", "Reset starts the top speed again from the speed now");
        settings.set(NAME, "unit", "km/h");
        frames(2);
        eq(text("topspeed-best"), "Top 50 km/h");
        eq(settings.specs(NAME).filter(function (spec) { return spec.key === "unit"; })[0].options.join(), "km/h,mph", "the values are what the player reads on the button");
    });

    t("the complete app: nothing is written with the HUD hidden or out of the car; stopped it leaves a clean root, and started again it has the top speed back", function () {
        document.body.classList.add(ACEUIAppLoader.HUD_HIDDEN_CLASS);
        window.ModelCurrentCar.display_speed_kmh = 120;
        frames(5);
        eq(text("topspeed-now"), "50 km/h", "hidden: not written");
        document.body.classList.remove(ACEUIAppLoader.HUD_HIDDEN_CLASS);
        window.ModelCurrentCar.has_focused_car = false;
        frames(5);
        eq(text("topspeed-now"), "50 km/h", "no car: not written");
        window.ModelCurrentCar.has_focused_car = true;
        frames(2);
        eq(text("topspeed-now"), "120 km/h");

        // switched off, as the drawer's switch does it: the loader calls the app's detach
        settings.set(NAME, "showThrottle", false);
        eq(root.classList.contains("topspeed-nobar"), true);
        me.show(false);
        eq(root.children.length, 0, "nothing of the app's is left in its root");
        eq(root.classList.contains("topspeed-nobar"), false, "nor its class");
        eq(me.recall("top", 0), 120, "the top speed was kept on the way out");
        settings.set(NAME, "showThrottle", true);
        settings.set(NAME, "showThrottle", false);
        eq(root.classList.contains("topspeed-nobar"), false, "a stopped app no longer follows its options");
        settings.set(NAME, "showThrottle", true);
        window.ModelCurrentCar.display_speed_kmh = 10;
        frames(5);
        pressReset();
        eq(me.recall("top", 0), 0, "Reset works with the app stopped");
        me.remember("top", 120);

        // and on again: the loader calls its attach
        me.show(true);
        frames(2);
        eq(root.querySelectorAll(".topspeed-now").length, 1, "one of each, however often it is started");
        eq(text("topspeed-now"), "10 km/h"); eq(text("topspeed-best"), "Top 120 km/h", "the top speed from before");
        me.show(false);
        me.forget("top");
        me.show(true);
    });

    H.finish([]);
});
