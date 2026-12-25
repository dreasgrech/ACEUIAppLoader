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
OTHER = ["kit.js", "console-recipes.js", "controls-app.js", "complete-app.js", "app-recipes.js", "scope-and-names.js", "patterns-we-use.js"]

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
    # as the page says the file is made: the functions and the page's own script, inside one function of the app's own
    return "(function () {\n" + "\n".join(script) + "\n}());\n", "\n".join(sheet)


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


EXAMPLE_HOME = os.path.join(ROOT, "docs", "example", "a-complete-app.md")
EXAMPLE_STEPS = os.path.join(ROOT, "docs", "example", "a-complete-app-step-by-step.md")
# what the game's engine does not draw or take, as tools/appkit.py holds every app to
ENGINE_REFUSES_CSS = ["text-transform", "inline-flex", "inline-block", "var(--"]
ENGINE_REFUSES_JS = ["<svg", "<canvas", 'createElement("style")', "background:", "var(--", "textTransform", "inline-flex", "inline-block", "=>"]


def complete_app():
    """The app of docs/example/: (script, stylesheet, app.json as the page gives it).

    The script is every js block of the step-by-step page, in the page's order; the stylesheet and
    app.json are the first page's. What the pages show is therefore what runs.
    """
    with open(EXAMPLE_STEPS, encoding="utf-8") as handle:
        blocks = re.findall(r"```js\n(.*?)```", handle.read(), re.S)
    with open(EXAMPLE_HOME, encoding="utf-8") as handle:
        home = handle.read()
    return "\n".join(blocks), re.search(r"```css\n(.*?)```", home, re.S).group(1), json.loads(re.search(r"```json\n(.*?)```", home, re.S).group(1))


class CompleteApp(unittest.TestCase):
    """The worked example runs, as its two pages give it."""

    def test_the_pages_give_a_whole_app(self):
        script, sheet, info = complete_app()
        self.assertEqual(script.count("```"), 0)
        self.assertEqual(len(re.findall(r"^    const attach = ", script, re.M)), 1)
        # every app's script runs in the same page: names at the top of one would meet another app's (a second
        # `const me` is an error that stops the whole script), so the example keeps all of its own inside one function
        self.assertTrue(script.startswith("(function () {\n"), "the script opens a function of its own")
        self.assertTrue(script.rstrip().endswith("}());"), "and closes it at the end")
        self.assertEqual(re.findall(r"^(?:const|let|var|function)\b.*", script, re.M), [], "nothing is declared outside it")
        self.assertGreaterEqual(script.count("\n"), 90, "the five blocks of the script were not all found")
        self.assertEqual(info["scripts"], ["topspeed.js"])
        self.assertEqual(info["styles"], ["topspeed.css"])
        self.assertIn('ACEUIAppLoader.app("my-topspeed")', script, "the name in the script is the folder's")
        self.assertIn("#my-topspeed", sheet)
        with open(EXAMPLE_HOME, encoding="utf-8") as handle:
            home = handle.read()
        self.assertIn("ACEUIAppLoader-my-topspeed.settingspreset", home, "and the marker's")
        for word in ENGINE_REFUSES_CSS:
            self.assertNotIn(word, sheet, word + " in the example's stylesheet: the game's engine does not take it")
        for word in ENGINE_REFUSES_JS:
            self.assertNotIn(word, script, word + " in the example's script: the game's engine does not take it")
        # every class the script gives an element is one the stylesheet knows, and the other way round
        used = set(re.findall(r'"(topspeed-[a-z]+)"', script))
        styled = set(re.findall(r"\.(topspeed-[a-z]+)", sheet))
        self.assertEqual(used, styled)

    def test_it_runs(self):
        script, sheet, info = complete_app()
        with tempfile.TemporaryDirectory(prefix="ace-docs-example-") as folder:
            page = os.path.join(folder, "complete-app.html")
            with open(page, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(PAGE.format(name="complete-app", lib=url(os.path.join(ROOT, "tests", "lib")), fixtures=url(FIXTURES),
                                         samples=json.dumps({"script": script, "sheet": sheet, "info": info}).replace("</", "<\\/")))
            headless.check_harness(self, page, 2)


RECIPE_PAGES = {"panel": os.path.join(ROOT, "docs", "example", "recipes-for-a-panel.md"),
                "game": os.path.join(ROOT, "docs", "example", "recipes-for-the-game-and-the-player.md")}


def recipes_of(path):
    """{heading: code}: the js block under each `## ` heading of a recipes page. A heading with none, or with two, is an error."""
    with open(path, encoding="utf-8") as handle:
        text = handle.read()
    out = {}
    for section in re.split(r"^## ", text, flags=re.M)[1:]:
        heading, _, body = section.partition("\n")
        blocks = re.findall(r"```js\n(.*?)```", body, re.S)
        if heading.strip() == "See also":
            continue
        if len(blocks) != 1:
            raise AssertionError(os.path.basename(path) + ": \"" + heading.strip() + "\" has " + str(len(blocks)) + " js blocks, not one")
        out[heading.strip()] = blocks[0]
    return out


class AppRecipes(unittest.TestCase):
    """Every recipe of the two recipes pages is run, as it stands on the page (tests/docs_samples/app-recipes.js)."""

    def test_every_recipe_is_run(self):
        found = {key: recipes_of(path) for key, path in RECIPE_PAGES.items()}
        self.assertEqual(len(found["panel"]), 10)
        self.assertEqual(len(found["game"]), 8)
        with open(os.path.join(FIXTURES, "app-recipes.js"), encoding="utf-8") as handle:
            fixture = handle.read()
        for key, recipes in found.items():
            for heading in recipes:
                self.assertIn('recipe("' + key + '", "' + heading + '")', fixture, "a recipe the fixture does not run: " + heading)
        with tempfile.TemporaryDirectory(prefix="ace-docs-app-recipes-") as folder:
            page = os.path.join(folder, "app-recipes.html")
            with open(page, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(PAGE.format(name="app-recipes", lib=url(os.path.join(ROOT, "tests", "lib")), fixtures=url(FIXTURES),
                                         samples=json.dumps(found).replace("</", "<\\/")))
            headless.check_harness(self, page, 4)


class PracticePages(unittest.TestCase):
    """The scripts of "Scope and names" do to a page what the page says, and every pattern of "Patterns we use" runs."""
    SCOPE = os.path.join(ROOT, "docs", "practice", "scope-and-names.md")
    PATTERNS = os.path.join(ROOT, "docs", "practice", "patterns-we-use.md")

    def run_page(self, name, samples, cases):
        with tempfile.TemporaryDirectory(prefix="ace-docs-practice-") as folder:
            page = os.path.join(folder, name + ".html")
            with open(page, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(PAGE.format(name=name, lib=url(os.path.join(ROOT, "tests", "lib")), fixtures=url(FIXTURES),
                                         samples=json.dumps(samples).replace("</", "<\\/")))
            headless.check_harness(self, page, cases)

    def test_names_that_meet_do_what_the_page_says(self):
        with open(self.SCOPE, encoding="utf-8") as handle:
            blocks = re.findall(r"```js\n(.*?)```", handle.read(), re.S)
        self.assertEqual(len(blocks), 5, "the page's five scripts")
        self.run_page("scope-and-names", {"blocks": blocks}, 2)

    def test_every_pattern_runs(self):
        found = recipes_of(self.PATTERNS)
        self.assertEqual(len(found), 6)
        with open(os.path.join(FIXTURES, "patterns-we-use.js"), encoding="utf-8") as handle:
            fixture = handle.read()
        for heading in found:
            self.assertIn('pattern("' + heading + '")', fixture, "a pattern the fixture does not run: " + heading)
        self.run_page("patterns-we-use", found, 5)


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
