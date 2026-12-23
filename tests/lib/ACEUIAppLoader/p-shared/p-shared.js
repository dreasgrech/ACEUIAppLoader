/* A fixture for tests/lib/packs.html: says that it ran, and registers a start. */
(function () {
    const me = ACEUIAppLoader.app("p-shared");

    window.__ran = (window.__ran || []).concat("p-shared");
    me.mount(function () { return {}; }, function () { return undefined; });
}());
