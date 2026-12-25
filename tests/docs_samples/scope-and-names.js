/*
 * The five scripts of docs/practice/scope-and-names.md (`window.__samples.blocks`, in the page's order), each added to this
 * page as a script of its own, as the loader adds an app's: what the page says of names that meet is what happens.
 */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const blocks = window.__samples.blocks;
    const heard = [];
    const add = function (code) {
        const script = document.createElement("script");
        const before = heard.length;

        script.textContent = code;
        document.head.appendChild(script);

        return heard.slice(before);
    };

    window.addEventListener("error", function (e) { heard.push(String(e.message)); });

    t("scope and names: a name at the top of two scripts: the second is refused whole when it is const, and replaces the first when it is var or a function", function () {
        eq(blocks.length, 5, "the page's five scripts");

        eq(add(blocks[0]).length, 0, "the first app's script runs");
        eq(window.eval("me.name"), "first-app", "its const is the page's now");
        eq(window.shared, "first"); eq(window.start(), "first");

        const refused = add(blocks[1]);

        eq(refused.length, 1, "the second app's script is an error");
        ok(/Identifier 'me' has already been declared/.test(refused[0]), "the one the page names: " + refused[0]);
        eq(window.eval("me.name"), "first-app", "and nothing of it ran");

        eq(add(blocks[2]).length, 0, "the third app's script runs without a word");
        eq(window.shared, "third", "and the first app's var is the third's");
        eq(window.start(), "third", "and so is its function");
    });

    t("scope and names: a wrapped script uses the same names and changes nothing on the page; one name outside is the app's own", function () {
        const from = window.__log.length;

        eq(add(blocks[3]).length, 0, "the wrapped script runs");
        ok(window.__log.slice(from).some(function (line) { return /fourth with fourth$/.test(line); }), "it ran, with its own values: " + window.__log.slice(from).join(" | "));
        eq(window.eval("me.name"), "first-app"); eq(window.shared, "third"); eq(window.start(), "third");

        eq(add(blocks[4]).length, 0);
        eq(typeof window.eval("MyPrefixApp").attach, "function", "the one name the app left outside, with what it offers");
        eq(typeof window.eval("MyPrefixApp").detach, "function");
        eq(typeof window.attach, "undefined", "and nothing else of it");
        eq(window.eval("me.name"), "first-app");
    });

    H.finish([]);
}());
