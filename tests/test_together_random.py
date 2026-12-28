"""
Made-up sets of apps, loaded both ways: one after another, and with their scripts added a few at a time.

The loader's experiment (loader.js, planTogether) changes when an app's scripts are handed to the
page and is meant to change nothing else. The pages that test it by hand hold the shapes somebody
thought of. This makes shapes nobody thought of: a seeded generator writes a set of apps (scripts
that run, throw at their first or last line, declare a name another app declared, have a mistake
of syntax, are not there; apps for another page, with no root, with a name that is not theirs, a
developer tool; packs, one inside another, one naming an app twice), loads the set each way in a
real browser, and holds what came of it side by side:

  - every script that ran, in order, and what each saw as it ran: which app the loader took it
    for, whether its root was on the page, its own address, and every script that had run before
  - what became of every app, and the order of the list
  - the roots on the page, in order, and the apps that were started, in order
  - every line the loader and the apps logged, times aside

Any difference fails. A browser is not the game's engine, so this says nothing of what the engine
does with scripts added together (the Capabilities Probe measures that in the game); it says the
loader's own bookkeeping comes to the same whatever shape the apps have.

  python -m unittest tests.test_together_random            the seeds below
  ACE_RANDOM_SETS=200 python -m unittest tests.test_together_random     as many more, for a long run
"""
import json
import os
import random
import re
import shutil
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import headless  # noqa: E402

LIB = os.path.join(ROOT, "tests", "lib")
APPS = os.path.join(LIB, "ACEUIAppLoader")
PREFIX = "zr"
SEEDS = (1, 2, 3, 4, 5, 6, 7, 8)
GROUPS = (None, 1, 3, 0)            # the experiment's default, one at a time, three at a time, all at once

PAGE = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>a made-up set of apps</title>
<style> body { margin: 0; } .absolutecenter { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; } </style>
<script src="doubles.js"></script>
<script>
%(options)s
window.__engine = { handlers: {} };
window.engine = {
    on: function (name, callback, context) {
        const list = window.__engine.handlers[name] = window.__engine.handlers[name] || [];
        const entry = { cb: callback, ctx: context };

        list.push(entry);

        return { clear: function () { const i = list.indexOf(entry); if (i >= 0) { list.splice(i, 1); } } };
    },
    trigger: function (name, command) {
        if (command !== "SettingsRequestVideoPresetList") { return; }

        window.setTimeout(function () {
            const response = { __Type: "SettingsResponseVideoPresetList", response: "OK", filenames: %(markers)s };

            (window.__engine.handlers["SettingsResponseVideoPresetList"] || []).slice().forEach(function (e) { e.cb.call(e.ctx || window.engine, response); });
        }, 0);
    },
    whenReady: Promise.resolve()
};
</script>
<script src="lib.js"></script>
</head>
<body>
<div class="absolutecenter" id="center"></div>
<pre id="summary"></pre>
<div id="done" hidden></div>
<script>
(function () {
    const L = ACEUIAppLoader.loader;
    let said = false;
    const say = function () {
        if (said) { return; }

        said = true;

        const plain = function (line) {
            return line.replace(/\\d+ ms/g, "N ms").replace(/\\d+ frame\\(s\\)/g, "N frame(s)").replace(/:\\d+(:\\d+)?\\b/g, ":N").replace(/_random-[\\w-]+\\.html/g, "page.html");
        };
        const lines = window.__log.filter(function (line) {
            return line.indexOf("load times") < 0 && line.indexOf("[together]") < 0 && line.indexOf("[drawer]") < 0;
        }).map(plain);

        document.getElementById("summary").textContent = JSON.stringify({
            ran: window.__ran || [],
            later: (window.__later || []).slice(),
            started: window.__started || [],
            apps: L.apps.map(function (entry) {
                return [entry.name, entry.status, entry.problem || "", entry.error ? entry.error.declared + "|" + String(entry.error.file).split("/").slice(-2).join("/") : "", entry.pack || ""];
            }),
            packs: L.packs.map(function (pack) { return pack.name + ":" + pack.listed.join(","); }),
            roots: Array.prototype.map.call(document.querySelectorAll("#center > [data-app]"), function (node) { return node.id + (node.hasAttribute("data-mounted") ? "*" : ""); }),
            together: window.__log.filter(function (line) { return line.indexOf("[together]") >= 0; }).map(function (line) { return line.replace(/planned in \\d+ ms/, "planned"); }),
            log: lines
        });
        document.getElementById("done").textContent = "DONE";
    };

    // a moment after ready: what an app does in a timer of its own is in by then, either way
    ACEUIAppLoader.ready(function () { window.setTimeout(say, 400); });
    window.setTimeout(say, 9000);
}());
</script>
</body>
</html>
"""

SCRIPT = """/* A made-up app's script (tests/test_together_random.py). */
%(top)s(function () {
    const me = ACEUIAppLoader.app(%(named)s);
    const self = document.currentScript ? String(document.currentScript.getAttribute("src")).split("/").slice(-2).join("/") : "none";
%(first)s
    (window.__ran = window.__ran || []).push({ at: "%(name)s/%(file)s", me: me.name, root: Boolean(document.getElementById("%(name)s")), self: self,
        before: (window.__ran || []).length, current: ACEUIAppLoader.app().name });
%(body)s
}());
"""


def app_name(rng, index):
    return "%s-%d-%s" % (PREFIX, index, "".join(rng.choice("abcdefghijklmnop") for _ in range(4)))


def make_set(seed, folder_tag):
    """Write a set of apps under tests/lib/ACEUIAppLoader. Returns (the markers the game would list, the folders written)."""
    rng = random.Random(seed)
    written = []
    markers = []
    shared_name = "zrShared%d" % seed
    names = [app_name(rng, i) for i in range(rng.randint(6, 14))]

    def write(folder, files):
        path = os.path.join(APPS, folder)
        os.makedirs(path, exist_ok=True)
        written.append(path)
        for name, text in files.items():
            with open(os.path.join(path, name), "w", encoding="utf-8", newline="\n") as handle:
                handle.write(text)

    def script(name, file, last):
        kind = rng.choice(["plain"] * 6 + ["throw-first", "throw-last", "twice", "syntax"])
        body = []
        if rng.random() < 0.5:
            body.append('    me.log("%s says hello");' % name)
        if rng.random() < 0.3:
            body.append('    ACEUIAppLoader.shared.register("%s.%s", { from: "%s" });' % (name, file.replace(".js", ""), name))
        if last and rng.random() < 0.7:
            body.append('    me.mount(function (root) { (window.__started = window.__started || []).push("%s"); return { root: root }; }, function () {});' % name)
        if rng.random() < 0.2:
            body.append('    window.setTimeout(function () { (window.__later = window.__later || []).push("%s/%s"); }, 0);' % (name, file))
        if rng.random() < 0.2:
            body.append('    Promise.resolve().then(function () { (window.__ran = window.__ran || []).push({ at: "%s/%s then" }); });' % (name, file))
        if kind == "syntax":
            return "(function () { const broken = ; }());\n"
        return SCRIPT % {
            "top": "const %s = 1;\n" % shared_name if kind == "twice" else "",
            "named": rng.choice(['"%s"' % name, ""]),
            "first": '    if (true) { throw new Error("%s throws at once"); }' % name if kind == "throw-first" else "",
            "name": name, "file": file,
            "body": "\n".join(body + (['    throw new Error("%s throws at the end");' % name] if kind == "throw-last" else [])),
        }

    def app(name, in_pack=False):
        count = rng.choice([0, 1, 1, 1, 2, 2, 3, 4])
        scripts = ["s%d.js" % i for i in range(count)]
        info = {"version": "1.0.0", "title": name.upper(), "pages": rng.choice([["*"]] * 8 + [["nowhere.html"], ["blank.html"]]), "scripts": list(scripts)}
        files = {file: script(name, file, file == scripts[-1]) for file in scripts}
        # (a file that is not there makes the experiment step aside for the whole page, so it is the rarest of them)
        oddity = rng.choice([None] * 22 + ["no-root", "developer", "other-name", "bad-file", "no-json", "styles", "author"] * 2 + ["missing-file"])
        if oddity == "no-root":
            info["root"] = False
        elif oddity == "developer":
            info["developer"] = True
        elif oddity == "other-name":
            info["name"] = "somebody-else"
        elif oddity == "bad-file":
            info["scripts"].append("../outside.js")
        elif oddity == "missing-file" and scripts:
            info["scripts"].insert(rng.randint(0, len(scripts)), "not-there.js")
        elif oddity == "styles":
            info["styles"] = ["look.css"]
            files["look.css"] = "#%s { color: red; }\n" % name
        elif oddity == "author":
            info["author"] = "Somebody"
        if oddity != "no-json":
            files["app.json"] = json.dumps(info, indent=2) + "\n"
        write(name, files)

    packed = set()
    for index, name in enumerate(names):
        if rng.random() < 0.2 and index + 2 < len(names):
            # a pack: some of the apps after it, one of them perhaps twice, one perhaps a pack itself or not there
            members = rng.sample(names[index + 1:], rng.randint(1, min(3, len(names) - index - 1)))
            listed = members + ([members[0].upper()] if rng.random() < 0.3 else []) + (["zr-not-there"] if rng.random() < 0.3 else [])
            write(name, {"app.json": json.dumps({"title": "Pack " + name, "apps": listed}, indent=2) + "\n"})
            markers.append(name)
            packed.update(members)
            continue
        app(name)
        # an app a pack brings has no marker of its own, most of the time
        if name not in packed or rng.random() < 0.3:
            markers.append(name)
    rng.shuffle(markers)
    return ["ACEUIAppLoader-" + name for name in markers], written


def summary_of(dom):
    match = re.search(r'<pre id="summary">(.*?)</pre>', dom, re.S)
    if not match or not match.group(1).strip():
        return None
    text = match.group(1).replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&amp;", "&")
    return json.loads(text)


def load(markers, tag, options):
    page = os.path.join(LIB, "_random-%s.html" % tag)
    try:
        with open(page, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(PAGE % {"markers": json.dumps(markers), "options": options})
        return summary_of(headless.run_harness(page))
    finally:
        if os.path.exists(page):
            os.remove(page)


def together(group):
    stored = {"together": True}
    if group is not None:
        stored["togetherGroup"] = group
    return 'localStorage.setItem("aceloader.options", JSON.stringify(%s));' % json.dumps(stored)


class RandomSets(unittest.TestCase):
    maxDiff = None

    def one(self, seed):
        markers, written = make_set(seed, "s%d" % seed)
        try:
            plain = load(markers, "s%d-plain" % seed, "")
            self.assertIsNotNone(plain, "seed %d: the page loaded one after another said nothing" % seed)
            self.assertEqual(plain["together"], [], "one after another: not a word of the experiment")
            self.assertTrue(plain["apps"], "seed %d made no app at all" % seed)
            used = 0
            for group in GROUPS:
                got = load(markers, "s%d-g%s" % (seed, group), together(group))
                self.assertIsNotNone(got, "seed %d, %s at a time: the page said nothing" % (seed, group))
                said = got.pop("together")
                self.assertEqual(len(said), 1, "seed %d: the experiment says once what it did: %r" % (seed, said))
                self.assertNotIn("out of step", said[0], "seed %d, %s at a time" % (seed, group))
                used += 1 if "added" in said[0] else 0
                for key in ("ran", "started", "apps", "packs", "roots", "log"):
                    self.assertEqual(got[key], plain[key], "seed %d, %s at a time: %s differs from one after another" % (seed, group, key))
                # What a script put off with a timer still happens, every bit of it. WHEN is the one thing that is not the
                # same: one after another, a frame passes between two scripts and the timer of the first has run by the
                # second; added together, the second runs first. One at a time is one after another, to the letter.
                self.assertEqual(sorted(got["later"]), sorted(plain["later"]), "seed %d, %s at a time: a timer was lost" % (seed, group))
                if group == 1:
                    self.assertEqual(got["later"], plain["later"], "seed %d, one at a time: the timers ran in another order" % seed)
            return len(plain["ran"]), used
        finally:
            for path in written:
                shutil.rmtree(path, ignore_errors=True)

    def test_made_up_sets_of_apps_come_to_the_same_loaded_either_way(self):
        seeds = list(SEEDS)
        more = int(os.environ.get("ACE_RANDOM_SETS", "0") or 0)
        seeds += list(range(1000, 1000 + more))
        ran = used = 0
        for seed in seeds:
            with self.subTest(seed=seed):
                scripts, added = self.one(seed)
                ran += scripts
                used += added
        # the sets must exercise the thing: scripts ran, and the experiment added them together in most loads
        self.assertGreater(ran, len(seeds) * 3, "the made-up sets ran hardly a script")
        self.assertGreater(used, len(seeds) * len(GROUPS) // 3, "the experiment stepped aside in nearly every load: the sets test nothing")


if __name__ == "__main__":
    unittest.main()
