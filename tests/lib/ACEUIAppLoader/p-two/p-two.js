/* A fixture for tests/lib/packs.html: says that it ran, and registers a start. */
(function () {
    const me = ACEUIAppLoader.app("p-two");

    window.__ran = (window.__ran || []).concat("p-two");
    me.mount(function () { return {}; }, function () { return undefined; });
}());
