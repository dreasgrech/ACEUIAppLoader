"""The code samples of the reference pages run, word for word.

A reference page under docs/ has two samples, under the headings "A simple example" and "An
advanced example". For every page that has a fixture in tests/docs_samples/ (<page>.js), the
two are taken out of the page as they stand, put on a test page with the library, and the
fixture says what each needs around it and what it must then do. So a sample cannot be
changed in the docs without being run, and a fixture cannot test code the docs do not show.
"""
import json
import os
import re
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import headless  # noqa: E402

FIXTURES = os.path.join(ROOT, "tests", "docs_samples")
KIT = "kit.js"
HEADINGS = {"simple": "## A simple example", "advanced": "## An advanced example"}
# where the pages with samples are; a fixture's name is the page's, without ".md"
FOLDERS = ["reference", "surfaces", "controls"]
# fixtures that are not a page's two samples: the kit, and the two that have a test of their own below
OTHER = ["kit.js", "console-recipes.js", "controls-app.js"]

PAGE = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>docs samples: {name}</title>
<style>body {{ margin: 0; background: #222; color: #ddd; font: 12px monospace; }} #results {{ white-space: pre; }}
.absolutecenter {{ position: relative; width: 1600px; height: 900px; overflow: hidden; }}</style>
<script src="{lib}/doubles.js"></script>
<script src="{lib}/lib.js"></script>
</head>
<body>
<div class="absolutecenter" id="center"></div>
<pre id="results"></pre>
<div id="done" hidden></div>
<script>window.__samples = {samples};</script>
<script src="{fixtures}/kit.js"></script>
<script src="{fixtures}/{name}.js"></script>
</body>
</html>
"""


def url(path):
    return "file:///" + path.replace("\\", "/").lstrip("/")


def doc_of(name):
    for folder in FOLDERS:
        path = os.path.join(ROOT, "docs", folder, name + ".md")
        if os.path.isfile(path):
            return path
    return None


def samples_of(text):
    """{'simple': code, 'advanced': code}: the first js block under each of the two headings; a missing one is absent."""
    out = {}
    for key, heading in HEADINGS.items():
        at = text.find("\n" + heading + "\n")
        if at < 0:
            continue
        rest = text[at + len(heading) + 2:]
        end = re.search(r"^## ", rest, re.M)
        section = rest[:end.start()] if end else rest
        block = re.search(r"```js\n(.*?)```", section, re.S)
        if block:
            out[key] = block.group(1)
    return out


def fixtures():
    return sorted(name[:-3] for name in os.listdir(FIXTURES) if name.endswith(".js") and name not in OTHER)


class DocsSamples(unittest.TestCase):
    def test_every_fixture_has_its_page_and_the_page_both_samples(self):
        self.assertTrue(fixtures(), "no fixtures found")
        for name in fixtures():
            path = doc_of(name)
            self.assertIsNotNone(path, name + ".js is a fixture for no page of docs/")
            with open(path, encoding="utf-8") as handle:
                found = samples_of(handle.read())
            self.assertEqual(sorted(found), ["advanced", "simple"], name + ".md needs a js sample under each of: " + ", ".join(HEADINGS.values()))

    def test_every_reference_page_has_a_fixture(self):
        """A reference page with no fixture has samples nobody runs: every page named *-reference.md is held to having one."""
        pages = sorted(name[:-3] for folder in FOLDERS for name in os.listdir(os.path.join(ROOT, "docs", folder)) if name.endswith("-reference.md"))
        pages += CONTROL_PAGES
        self.assertGreaterEqual(len(pages), 21)
        self.assertEqual([name for name in pages if name not in fixtures()], [], "reference pages with no fixture in tests/docs_samples/")

    def test_the_samples_run_as_they_stand_in_the_docs(self):
        with tempfile.TemporaryDirectory(prefix="ace-docs-samples-") as folder:
            for name in fixtures():
                with self.subTest(page=name):
                    with open(doc_of(name), encoding="utf-8") as handle:
                        found = samples_of(handle.read())
                    page = os.path.join(folder, name + ".html")
                    with open(page, "w", encoding="utf-8", newline="\n") as handle:
                        handle.write(PAGE.format(name=name, lib=url(os.path.join(ROOT, "tests", "lib")), fixtures=url(FIXTURES),
                                                 samples=json.dumps(found).replace("</", "<\\/")))
                    headless.check_harness(self, page, 2)


CONTROL_PAGES = ["a-readout-and-a-bar", "a-button-and-a-switch", "a-gauge", "a-scrolling-graph"]
CONTROLS_HOME = os.path.join(ROOT, "docs", "controls", "building-controls.md")


def controls_app():
    """The app the "Building controls" page describes, put together from the pages themselves: (script, stylesheet).

    The script is every js sample of the four control pages, then the page's own; the stylesheet every css
    block of the four, then the page's own. What the page shows is therefore what runs.
    """
    script, sheet = [], []
    for name in CONTROL_PAGES:
        with open(os.path.join(ROOT, "docs", "controls", name + ".md"), encoding="utf-8") as handle:
            text = handle.read()
        found = samples_of(text)
        script += [found["simple"], found["advanced"]]
        sheet += re.findall(r"```css\n(.*?)```", text, re.S)
    with open(CONTROLS_HOME, encoding="utf-8") as handle:
        home = handle.read()
    together = home[home.index("\n## Putting them together\n"):]
    script.append(re.search(r"```js\n(.*?)```", together, re.S).group(1))
    sheet.append(re.search(r"```css\n(.*?)```", together, re.S).group(1))
    return "\n".join(script), "\n".join(sheet)


class ControlsApp(unittest.TestCase):
    """The app that puts the four controls together runs, as the pages give it."""

    def test_it_runs(self):
        script, sheet = controls_app()
        with tempfile.TemporaryDirectory(prefix="ace-docs-controls-") as folder:
            page = os.path.join(folder, "controls-app.html")
            with open(page, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(PAGE.format(name="controls-app", lib=url(os.path.join(ROOT, "tests", "lib")), fixtures=url(FIXTURES),
                                         samples=json.dumps({"script": script, "sheet": sheet}).replace("</", "<\\/")))
            headless.check_harness(self, page, 2)


class ConsoleRecipes(unittest.TestCase):
    """Every line of JavaScript the Dev Console page tells a reader to type is typed for them here.

    The lines are taken from the page's js blocks as they stand and evaluated one by one against the library,
    with the game's globals stood in for (tests/docs_samples/console-recipes.js). A line that throws, or names
    something the library does not have, fails.
    """
    RECIPES = os.path.join(ROOT, "docs", "tools", "running-javascript-in-the-dev-console.md")

    def test_every_line_runs(self):
        with open(self.RECIPES, encoding="utf-8") as handle:
            blocks = re.findall(r"```js\n(.*?)```", handle.read(), re.S)
        lines = [line for block in blocks for line in block.splitlines() if line.strip() and not line.strip().startswith("//")]
        self.assertGreaterEqual(len(lines), 25, "the page's recipes were not found")
        with tempfile.TemporaryDirectory(prefix="ace-docs-recipes-") as folder:
            page = os.path.join(folder, "console-recipes.html")
            with open(page, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(PAGE.format(name="console-recipes", lib=url(os.path.join(ROOT, "tests", "lib")), fixtures=url(FIXTURES),
                                         samples=json.dumps({"lines": lines}).replace("</", "<\\/")))
            headless.check_harness(self, page, len(lines))


if __name__ == "__main__":
    unittest.main()
