/* Harness fixture: the script that starts the app, asking for its handle with no name, as the script whose turn it is. */
(function () {
    const me = ACEUIAppLoader.app();

    window.__twoOk = me.name;
}());
