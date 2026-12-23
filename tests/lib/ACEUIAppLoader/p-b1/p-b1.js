/* A fixture for tests/lib/packs.html: says that it ran, and registers a start. */
(function () {
    const me = ACEUIAppLoader.app("p-b1");

    window.__ran = (window.__ran || []).concat("p-b1");
    me.mount(function () { return {}; }, function () { return undefined; });
}());
