/* Harness fixture: an app that registers its start and then throws: it ran, and stays loaded. */
(function () {
    const me = ACEUIAppLoader.app("a-throws-late");

    me.mount(function () { window.__throwsLate = "attached"; return {}; }, function () {});

    throw new Error("a-throws-late threw after it had started");
}());
