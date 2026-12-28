/* Break test: puts work off, the way an app might that another app then relies on. */
(function () {
    const me = ACEUIAppLoader.app("zz-break-a");
    const work = window.zzBreak = { at: Date.now(), done: { "at once": true } };

    Promise.resolve().then(function () { work.done.promise = true; });
    [0, 20, 100, 300, 1000].forEach(function (ms) {
        window.setTimeout(function () { work.done["timer " + ms + " ms"] = true; }, ms);
    });
    me.log("my script ran; a promise and five timers are under way");
}());
