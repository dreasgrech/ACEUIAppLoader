/*
 * Runs a code sample taken from a page of docs/, word for word, so that what an author
 * copies from the wiki is known to run. tests/test_docs_samples.py writes a page that puts
 * the samples of one doc in `window.__samples` ({ simple, advanced }), loads the library,
 * this file, and then the doc's own fixture from this folder, which says what the sample
 * needs around it and what it must then do.
 *
 *   const got = window.__runSample(code, { me: me, state: state }, ["attach", "detach"]);
 *
 * The sample runs as the body of a function whose arguments are the names in the second
 * argument; what it declares under the names in the third comes back (undefined for one it
 * does not declare).
 */
window.__runSample = function (code, args, capture) {
    const names = Object.keys(args || {});
    const wanted = (capture || []).map(function (name) {
        return JSON.stringify(name) + ": typeof " + name + " === \"undefined\" ? undefined : " + name;
    });
    const body = String(code) + "\n;return {" + wanted.join(", ") + "};";

    return Function.apply(null, names.concat([body])).apply(null, names.map(function (name) { return args[name]; }));
};

/** A key event as the engine sends one, on `target` (the window unless given). Returns the event. */
window.__sampleKey = function (type, code, target) {
    const e = new KeyboardEvent(type, { code: code, key: code, bubbles: true, cancelable: true });

    (target || window).dispatchEvent(e);

    return e;
};

/**
 * A case that waits: `fn` may return a promise. Returns a promise that is fulfilled when the
 * case is over, passed or failed, so a fixture can run its cases in turn and then finish.
 */
window.__sampleCase = function (name, fn) {
    const results = window.__harness.results;

    return Promise.resolve().then(fn).then(function () {
        results.push({ name: name, pass: true });
    }, function (e) {
        results.push({ name: name, pass: false, msg: String(e && e.message || e) });
    });
};
