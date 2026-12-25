/* Harness fixture: an app of the older shape, with no mount: it asks for its handle, does its work, and then throws. It ran, and stays loaded. */
(function () {
    const me = ACEUIAppLoader.app("a-throws-asked");

    window.__throwsAsked = me.name;

    throw new Error("a-throws-asked threw at the end of its script");
}());
