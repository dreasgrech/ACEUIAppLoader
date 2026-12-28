/* Break test: says what of the game was there when this script ran. Its name sorts last, so it is the app that starts latest one after another. */
(function () {
    const me = ACEUIAppLoader.app("zz-break-c");
    const hud = window.HUD;
    const ui = window.ModelUIState;
    const parts = document.querySelectorAll("ks-hud *, ks-hud-freeroam *").length;
    const since = window.performance && typeof window.performance.now === "function" ? Math.round(window.performance.now()) + " ms after the page began" : "the page's clock is not there";

    me.log("my script ran " + since + ". There already: window.HUD " + (hud ? "yes" : "NO") + ", its layout " + (ACEUIAppLoader.persist.hudAvailable() ? "yes" : "NO")
        + ", the game's mode " + (ui && ui.gamemode ? "\"" + ui.gamemode + "\"" : "NOT KNOWN") + ", ModelCurrentCar " + (window.ModelCurrentCar ? "yes" : "NO")
        + ", ModelTiming " + (window.ModelTiming ? "yes" : "NO") + ", parts of the game's HUD on the page: " + parts
        + ", the page " + document.readyState);
}());
