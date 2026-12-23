/* A fixture for tests/lib/packs.html: says that it ran, and registers a start. */
(function () {
    const me = ACEUIAppLoader.app("p-one");

    window.__ran = (window.__ran || []).concat("p-one");
    me.mount(function () { return {}; }, function () { return undefined; });
}());
