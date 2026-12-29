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
<!-- the game's own arrangement (uicomponents.css): the container lays its children out in a row, centred. The game's page is one
     of them, and so is every app's root: a root that takes room moves the game's page. -->
<style> body { margin: 0; } .absolutecenter { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; display: flex; justify-content: center; }
    #gamepage { flex: 0 0 auto; width: 900px; height: 600px; } </style>
<script src="doubles.js"></script>
<script>
%(options)s
// A slow disk, on demand: the made-up apps' stylesheets reach the page late (so many ms), or never
if (window.__lateStyles !== undefined) {
    (function () {
        const real = document.head.appendChild.bind(document.head);

        document.head.appendChild = function (node) {
            if (!node || node.tagName !== "LINK" || String(node.href).indexOf("/%(prefix)s-") < 0) { return real(node); }

            if (window.__lateStyles !== "never") { window.setTimeout(function () { real(node); }, window.__lateStyles); }

            return node;
        };
    }());
}
// Something else takes an app's name on the page while the plan reads the scripts: what will load is not what was planned
if (window.__takeId) {
    (function () {
        const open = XMLHttpRequest.prototype.open;

        XMLHttpRequest.prototype.open = function (method, url) {
            if (/\\.js$/.test(String(url)) && !document.getElementById(window.__takeId)) {
                const squatter = document.createElement("div");

                squatter.id = window.__takeId;
                squatter.style.display = "none";
                document.body.appendChild(squatter);
            }

            return open.apply(this, arguments);
        };
    }());
}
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
<div class="absolutecenter" id="center"><div id="gamepage"></div></div>
<pre id="summary"></pre>
<div id="done" hidden></div>
<script>
(function () {
    const L = ACEUIAppLoader.loader;
    let said = false;

    window.__pageLeft = document.getElementById("gamepage").getBoundingClientRect().left;
    const say = function () {
        if (said) { return; }

        said = true;

        const plain = function (line) {
            return line.replace(/\\d+ ms/g, "N ms").replace(/\\d+ frame\\(s\\)/g, "N frame(s)").replace(/:\\d+(:\\d+)?\\b/g, ":N").replace(/_random-[\\w-]+\\.html/g, "page.html");
        };
        const lines = window.__log.filter(function (line) {
            return line.indexOf("load times") < 0 && line.indexOf("[together]") < 0 && line.indexOf("[drawer]") < 0 && line.indexOf("[styles]") < 0 && line.indexOf("[layout]") < 0;
        }).map(plain);
        const page = document.getElementById("gamepage");
        const opened = [];
        // the loader's own parts, opened: the drawer pinned open, its options, the notice of a changed game
        if (window.__ownParts) {
            const count = function () { return document.getElementById("center").children.length + document.body.children.length; };
            [["the drawer", function () { ACEUIAppLoader.drawer.setPinned(true); ACEUIAppLoader.drawer.open(); return ACEUIAppLoader.drawer.isPinned() && ACEUIAppLoader.drawer.isVisible(); }],
                ["the drawer's options", function () { ACEUIAppLoader.settings.open("acedrawer"); }],
                ["the notice", function () { L.showMoved("0.10.2", "0.10.3"); }]].forEach(function (part) {
                const before = count();
                let shown = false;

                try { shown = part[1](); } catch (e) { opened.push(part[0] + " threw " + e); return; }

                opened.push(part[0] + (shown || count() > before ? " opened" : " put nothing on the page")
                    + ", the game's page " + Math.round(page.getBoundingClientRect().left - window.__pageLeft) + " px aside");
            });
        }

        document.getElementById("summary").textContent = JSON.stringify({
            ran: window.__ran || [],
            later: (window.__later || []).slice(),
            styled: (window.__styled || []).slice(),
            moved: (window.__moved || []).slice(),
            pageNow: Math.round(page.getBoundingClientRect().left - window.__pageLeft),
            watched: [L.pageWatch.seen, L.pageWatch.dx, L.pageWatch.dy],
            frames: L.timing.frames,
            opened: opened,
            inRow: L.rootsInRow().map(function (root) { return root.name; }),
            // anything else in the game's row that takes room: the loader's own parts must not
            rowOthers: Array.prototype.filter.call(document.getElementById("center").children, function (node) {
                const style = window.getComputedStyle(node);

                return node !== page && !node.hasAttribute("data-app") && style.display !== "none" && style.position !== "absolute" && style.position !== "fixed"
                    && node.getBoundingClientRect().width >= 1;
            }).map(function (node) { return node.tagName + "." + node.className; }),
            // the stylesheets and styles in the page's head, in the order that decides which rule wins
            heads: Array.prototype.map.call(document.querySelectorAll("head link[rel=stylesheet], head style[data-by]"), function (node) {
                return node.tagName === "LINK" ? String(node.getAttribute("href")).split("/").slice(-2).join("/") : "style:" + node.getAttribute("data-by");
            }),
            early: document.querySelectorAll("[data-ace-early]").length,
            bodies: document.querySelectorAll("body style[data-by]").length,
            order: window.__log.filter(function (line) { return line.indexOf("[styles]") >= 0; }),
            layout: window.__log.filter(function (line) { return line.indexOf("[layout]") >= 0; }),
            sheets: Array.prototype.map.call(document.querySelectorAll("link[rel=stylesheet]"), function (link) { return String(link.getAttribute("href")).split("/").slice(-2).join("/"); }),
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
    // whether the app's own stylesheet was at work on its root when this script ran (kept apart: one after another it depends on the browser)
    (window.__styled = window.__styled || []).push(["%(name)s/%(file)s", document.getElementById("%(name)s") ? window.getComputedStyle(document.getElementById("%(name)s")).outlineStyle : "no root"]);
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
    styled_apps = set()

    def write(folder, files):
        path = os.path.join(APPS, folder)
        os.makedirs(path, exist_ok=True)
        written.append(path)
        for name, text in files.items():
            with open(os.path.join(path, name), "w", encoding="utf-8", newline="\n") as handle:
                handle.write(text)

    def script(name, file, last, fills):
        kind = rng.choice(["plain"] * 6 + ["throw-first", "throw-last", "twice", "syntax"])
        body = []
        if rng.random() < 0.2:
            # an app that adds a style of its own to the page as it starts (three of the apps by other authors do)
            body.append('    if (!document.querySelector(\'style[data-by="%s"]\')) { const own = document.createElement("style"); own.setAttribute("data-by", "%s"); own.textContent = ".of-%s { color: red; }"; document.%s.appendChild(own); }' % (name, name, name, "body" if sum(map(ord, name)) % 2 == 0 else "head"))
        if fills:
            # An app that draws as its script runs: its root gets something wide in it. Its stylesheet takes the root out
            # of the game's row; drawn before the stylesheet is there, it pushes the game's page aside.
            body.append('    if (document.getElementById("%s")) { document.getElementById("%s").textContent = new Array(60).join("wide "); }' % (name, name))
        body.append('    if (Math.abs(document.getElementById("gamepage").getBoundingClientRect().left - window.__pageLeft) > 0.5) { (window.__moved = window.__moved || []).push("%s/%s"); }' % (name, file))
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
        # (a file that is not there makes the experiment step aside for the whole page, so it is the rarest of them)
        oddity = rng.choice([None] * 22 + ["no-root", "developer", "other-name", "bad-file", "no-json", "styles", "author"] * 2 + ["missing-file"])
        fills = oddity is None and rng.random() < 0.4
        files = {file: script(name, file, file == scripts[-1], fills) for file in scripts}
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
            files["look.css"] = "#%s { outline-style: dotted; }\n" % name
        elif oddity == "author":
            info["author"] = "Somebody"
        if fills:
            info["styles"] = ["look.css"]
            files["look.css"] = "#%s { position: fixed; left: 0; top: 0; outline-style: dotted; }\n" % name
            styled_apps.add(name)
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
    return ["ACEUIAppLoader-" + name for name in markers], written, styled_apps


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
            handle.write(PAGE % {"markers": json.dumps(markers), "options": options, "prefix": PREFIX})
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
        markers, written, styled = make_set(seed, "s%d" % seed)
        try:
            plain = load(markers, "s%d-plain" % seed, "")
            self.assertIsNotNone(plain, "seed %d: the page loaded one after another said nothing" % seed)
            self.assertEqual(plain["pageNow"], 0, "seed %d, one after another: the game's page ends somewhere else" % seed)
            self.assertEqual([plain["inRow"], plain["rowOthers"], plain["order"], plain["layout"]], [[], [], [], []], "seed %d, one after another" % seed)
            self.plain_moved += len(plain["moved"])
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
                for key in ("ran", "started", "apps", "packs", "roots", "log", "sheets"):
                    self.assertEqual(got[key], plain[key], "seed %d, %s at a time: %s differs from one after another" % (seed, group, key))
                # What a script put off with a timer still happens, every bit of it. WHEN is the one thing that is not the
                # same: one after another, a frame passes between two scripts and the timer of the first has run by the
                # second; added together, the second runs first. One at a time is one after another, to the letter.
                self.assertEqual(sorted(got["later"]), sorted(plain["later"]), "seed %d, %s at a time: a timer was lost" % (seed, group))
                if group == 1:
                    self.assertEqual(got["later"], plain["later"], "seed %d, one at a time: the timers ran in another order" % seed)
                self.stays(got, "seed %d, %s at a time" % (seed, group))
                # The order of the stylesheets and of the styles the apps add as they start: the same, to the element. The
                # stylesheets go ahead of the scripts, so ahead of every such style, where one after another an earlier app's
                # style comes before a later app's stylesheet; such a stylesheet is added once more at its app's turn, and
                # the one put ahead taken off when that has arrived. Said in the log exactly when it was done.
                self.assertEqual(got["heads"], plain["heads"], "seed %d, %s at a time: the order of the stylesheets and the styles apps add" % (seed, group))
                self.assertEqual(got["early"], 0, "seed %d, %s at a time: stylesheets still marked as put ahead" % (seed, group))
                behind = [h for i, h in enumerate(plain["heads"]) if not h.startswith("style:") and any(x.startswith("style:") for x in plain["heads"][:i])]
                again = ["[ACEUIAppLoader] [styles] added a second time at their app's turn, behind a style an earlier app added while starting "
                         "(the order one after another has): " + ", ".join(behind)] if behind else []
                if "added" in said[0]:
                    self.assertIn("stylesheet(s) put ahead of them, all in after", said[0] + ("" if got["sheets"] else "stylesheet(s) put ahead of them, all in after"))
                    self.assertEqual(got["order"], again, "seed %d, %s at a time" % (seed, group))
                    self.reordered += 1 if got["order"] else 0
                    # (a style an app adds to the body follows every stylesheet either way: it must not count)
                    self.body_only += 1 if got["bodies"] and got["sheets"] and not behind else 0
                    unstyled = [at for at, outline in got["styled"] if at.split("/")[0] in styled and outline not in ("dotted", "no root")]
                    self.assertEqual(unstyled, [], "seed %d, %s at a time: scripts that ran before their app's stylesheet" % (seed, group))
                    self.styled_seen += sum(1 for at, outline in got["styled"] if outline == "dotted")
                elif "could not be read" in said[0] or "changed while" in said[0]:
                    # stepped aside after the stylesheets had been put ahead: they keep their order the same way
                    self.assertEqual(got["order"], again, "seed %d, %s at a time (stepped aside)" % (seed, group))
                else:
                    self.assertEqual(got["order"], [])
            if seed in SEEDS:
                self.slow_disk(seed, markers, plain, styled)
            return len(plain["ran"]), used
        finally:
            for path in written:
                shutil.rmtree(path, ignore_errors=True)

    def stays(self, got, what):
        """The game's page stays where it is, at every script and to the end; nothing but it takes room in its row; the loader's own watch agrees."""
        self.assertEqual(got["moved"], [], "%s: the game's page was pushed aside when these scripts ran" % what)
        self.assertEqual(got["pageNow"], 0, "%s: the game's page ends somewhere else" % what)
        self.assertEqual(got["watched"], [True, 0, 0], "%s: the loader's own watch of the game's page" % what)
        self.assertEqual(got["inRow"], [], "%s: app roots that take room in the game's row" % what)
        self.assertEqual(got["rowOthers"], [], "%s: parts of the loader that take room in the game's row" % what)
        self.assertEqual(got["layout"], [], "%s: the loader's own warning" % what)

    def slow_disk(self, seed, markers, plain, styled):
        """
        The same set once more, added together, with its stylesheets slow to arrive, never arriving, and with the loader's
        own parts opened. An app draws as its script runs: the page stays put only if the script waited for the stylesheet.
        """
        # 150 ms late: the scripts wait, nothing draws unstyled, the page never moves
        late = load(markers, "s%d-late" % seed, together(None) + " window.__lateStyles = 150;")
        self.assertIsNotNone(late, "seed %d, stylesheets late: the page said nothing" % seed)
        if "added" in late["together"][0]:
            self.stays(late, "seed %d, stylesheets 150 ms late" % seed)
            self.assertEqual(late["ran"], plain["ran"], "seed %d, stylesheets late" % seed)
            self.assertEqual(late["sheets"], plain["sheets"], "seed %d, stylesheets late" % seed)
            unstyled = [at for at, outline in late["styled"] if at.split("/")[0] in styled and outline not in ("dotted", "no root")]
            self.assertEqual(unstyled, [], "seed %d, stylesheets 150 ms late: scripts that ran before their app's stylesheet" % seed)
            if late["sheets"]:
                self.assertRegex(late["together"][0], r"stylesheet\(s\) put ahead of them, all in after \d{3,} ms$", "seed %d: the wait is in the log" % seed)
                self.waited += 1
        # never: the scripts are not held up for good, every app ends as it does one after another, and the loader SAYS
        # that the page was pushed (its watch, and the roots that take room: both must see what the page shows)
        never = load(markers, "s%d-never" % seed, together(None) + ' window.__lateStyles = "never";')
        self.assertIsNotNone(never, "seed %d, stylesheets never: the page said nothing" % seed)
        for key in ("ran", "started", "apps", "packs", "roots"):
            self.assertEqual(never[key], plain[key], "seed %d, stylesheets that never arrive: %s differs from one after another" % (seed, key))
        if "added" in never["together"][0] and plain["sheets"]:
            self.assertRegex(never["together"][0], r"; \d+ stylesheet\(s\) put ahead of them, \d+ not in after \d{3,} ms: not waited for$")
        if never["moved"] or never["pageNow"]:
            self.assertGreater(never["watched"][1], 0, "seed %d: the page was pushed aside and the loader's watch did not see it" % seed)
            self.assertTrue(never["inRow"], "seed %d: the page was pushed aside and no root is named as taking room" % seed)
            self.pushed += 1
        self.assertEqual(bool(never["inRow"]), bool(never["pageNow"]), "seed %d: roots named as taking room, and the page aside at the end" % seed)
        # (the loader's own line comes three seconds after the last app: later than this page is read)
        # The plan put a stylesheet ahead and its app then does not load after all (its name was taken on the page while the
        # scripts were read): the plan steps aside, and the stylesheet is off the page again, as if never added
        if plain["sheets"]:
            name = plain["sheets"][0].split("/")[0]
            taken = load(markers, "s%d-taken" % seed, together(None) + " window.__takeId = %s;" % json.dumps(name))
            self.assertIsNotNone(taken, "seed %d, a name taken meanwhile: the page said nothing" % seed)
            # (a set with a file that is not there steps aside for that, a moment later, and comes to the same)
            self.assertRegex(taken["together"][0], r"not used on this page: (what will load changed while the scripts were being read|\S+ could not be read)$", "seed %d" % seed)
            self.changed += 1 if "changed while" in taken["together"][0] else 0
            self.assertEqual(taken["sheets"], [sheet for sheet in plain["sheets"] if sheet.split("/")[0] != name],
                             "seed %d: the stylesheet of an app that did not load after all is still on the page" % seed)
            self.assertNotIn(name, [at.split("/")[0] for at in [ran["at"] for ran in taken["ran"]]], "seed %d: the app whose name was taken ran all the same" % seed)
            self.unplanned += 1
        # one after another with the same slow disk: not held to anything, counted (the hazard is not new with the experiment)
        slow = load(markers, "s%d-slow" % seed, " window.__lateStyles = 150;")
        self.plain_late += 1 if slow and slow["moved"] else 0
        # the loader's own parts, opened
        parts = load(markers, "s%d-parts" % seed, together(None) + " window.__ownParts = true;")
        self.assertIsNotNone(parts, "seed %d, own parts: the page said nothing" % seed)
        self.assertEqual(parts["opened"], ["the drawer opened, the game's page 0 px aside", "the drawer's options opened, the game's page 0 px aside",
                                           "the notice opened, the game's page 0 px aside"], "seed %d" % seed)
        self.assertEqual(parts["rowOthers"], [], "seed %d: parts of the loader that take room in the game's row" % seed)
        self.assertEqual(parts["pageNow"], 0)

    def test_a_style_an_earlier_app_adds_to_the_body_does_not_have_a_later_stylesheet_added_twice(self):
        """
        Two apps, written out by hand: the first adds a style to the BODY as it starts, the second has a stylesheet. A style
        in the body follows every stylesheet in the head whichever way the apps load, so the stylesheet is not behind
        anything and is on the page once. The same with the style added to the HEAD: there it is added a second time.
        """
        for where, twice in (("body", False), ("head", True)):
            first, second = "%s-a-%s" % (PREFIX, where), "%s-b-%s" % (PREFIX, where)
            folders = [os.path.join(APPS, first), os.path.join(APPS, second)]
            files = {
                first: {"app.json": json.dumps({"version": "1.0.0", "title": "A", "pages": ["*"], "scripts": ["a.js"]}),
                        "a.js": '(function () { ACEUIAppLoader.app(); const own = document.createElement("style"); own.setAttribute("data-by", "%s"); '
                                'own.textContent = ".x { color: red; }"; document.%s.appendChild(own); }());\n' % (first, where)},
                second: {"app.json": json.dumps({"version": "1.0.0", "title": "B", "pages": ["*"], "scripts": ["b.js"], "styles": ["look.css"]}),
                         "b.js": "(function () { ACEUIAppLoader.app(); }());\n",
                         "look.css": "#%s { position: fixed; }\n" % second},
            }
            try:
                for name, folder in zip((first, second), folders):
                    os.makedirs(folder)
                    for file, text in files[name].items():
                        with open(os.path.join(folder, file), "w", encoding="utf-8", newline="\n") as handle:
                            handle.write(text)
                markers = ["ACEUIAppLoader-" + first, "ACEUIAppLoader-" + second]
                plain = load(markers, "hand-%s-plain" % where, "")
                got = load(markers, "hand-%s-together" % where, together(None))
                self.assertIn("added at once", got["together"][0])
                self.assertEqual(plain["sheets"], [second + "/look.css"], "%s: %r" % (where, plain["apps"]))
                self.assertEqual(got["sheets"], plain["sheets"], "%s: the stylesheet is on the page once" % where)
                self.assertEqual(got["heads"], plain["heads"], where)
                self.assertEqual(got["early"], 0, where)
                self.assertEqual(len(got["order"]), 1 if twice else 0, "%s: %r" % (where, got["order"]))
            finally:
                for folder in folders:
                    shutil.rmtree(folder, ignore_errors=True)

    def test_made_up_sets_of_apps_come_to_the_same_loaded_either_way(self):
        seeds = list(SEEDS)
        more = int(os.environ.get("ACE_RANDOM_SETS", "0") or 0)
        seeds += list(range(1000, 1000 + more))
        ran = used = 0
        self.styled_seen = 0
        self.plain_moved = 0
        self.reordered = self.waited = self.pushed = self.plain_late = self.unplanned = self.changed = self.body_only = 0
        for seed in seeds:
            with self.subTest(seed=seed):
                scripts, added = self.one(seed)
                ran += scripts
                used += added
        # the sets must exercise the thing: scripts ran, and the experiment added them together in most loads
        self.assertGreater(ran, len(seeds) * 3, "the made-up sets ran hardly a script")
        self.assertGreater(used, len(seeds) * len(GROUPS) // 3, "the experiment stepped aside in nearly every load: the sets test nothing")
        self.assertGreater(self.styled_seen, len(seeds), "hardly a script of an app with a stylesheet ran: the stylesheets test nothing")
        self.assertGreater(self.reordered, 0, "no set had an app's style ahead of a later stylesheet: the order of the styles tests nothing")
        self.assertGreater(self.waited, len(SEEDS) // 2, "hardly a set waited for a late stylesheet: the wait tests nothing")
        self.assertGreater(self.body_only, 0, "no set had an app add a style to the body with only stylesheets in the head: styles in the body test nothing")
        self.assertGreater(self.changed, len(SEEDS) // 2, "hardly a plan stepped aside because what will load changed")
        self.assertGreater(self.unplanned, len(SEEDS) // 2, "hardly a set had an app drop out of the plan: the stylesheets taken off again test nothing")
        self.assertGreater(self.pushed, len(SEEDS) // 2, "hardly a set had its page pushed by a stylesheet that never came: the watch tests nothing")
        # One after another is not held to it here: there an app's stylesheet and its script are asked for together, and
        # which arrives first is the browser's business. How often the page was pushed aside that way is said, not judged.
        print("\n(one after another, the game's page was pushed aside at %d script(s) of %d set(s); with stylesheets 150 ms late, in %d of %d set(s))"
              % (self.plain_moved, len(seeds), self.plain_late, len(SEEDS)))


if __name__ == "__main__":
    unittest.main()
