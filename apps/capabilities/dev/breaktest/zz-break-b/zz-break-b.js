/* Break test: loaded straight after zz-break-a, says how much of that app's put-off work was done when this script ran. */
(function () {
    const me = ACEUIAppLoader.app("zz-break-b");
    const work = window.zzBreak;
    const wanted = ["at once", "promise", "timer 0 ms", "timer 20 ms", "timer 100 ms", "timer 300 ms", "timer 1000 ms"];

    if (!work) { me.log("zz-break-a has not run at all: THE ORDER IS BROKEN"); return; }

    me.log("my script ran " + (Date.now() - work.at) + " ms after zz-break-a's. Of its work, done: "
        + (wanted.filter(function (key) { return work.done[key]; }).join(", ") || "none")
        + "; NOT done yet: " + (wanted.filter(function (key) { return !work.done[key]; }).join(", ") || "none"));
}());
