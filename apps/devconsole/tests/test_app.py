"""The shared ACEUIAppLoader test kit (appkit.py in the loader repo) plus the console's own contract."""
import json
import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# The loader is either beside this repo or above it -- a bundled app lives in the loader's
# own apps/<name>/ -- so walk up looking for it. ACE_LOADER_DIR overrides both.
LOADER = os.environ.get("ACE_LOADER_DIR")
HERE = ROOT
while not LOADER:
    for candidate in (HERE, os.path.join(HERE, "ACEUIAppLoader")):
        if os.path.isfile(os.path.join(candidate, "tools", "appkit.py")):
            LOADER = candidate
    if not LOADER and HERE == os.path.dirname(HERE):
        raise SystemExit("ACEUIAppLoader not found: clone it next to this repo or set ACE_LOADER_DIR")
    HERE = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(LOADER, "tools"))

from appkit import AppTests  # noqa: E402

JS = os.path.join(ROOT, "devconsole", "devconsole.js")


class Tests(AppTests):
    ROOT = ROOT
    MIN_CASES = 23
    HOT_PATH = ("// ---- rendering", "// ---- state changes")


class BundledAppContractTests(unittest.TestCase):
    """What shipping inside the loader's package means for this app's own files."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, "devconsole", "app.json"), encoding="utf-8") as f:
            cls.info = json.load(f)
        with open(JS, encoding="utf-8") as f:
            cls.source = f.read()

    def test_it_is_a_developer_app(self):
        """A console is a tool, not something a player installed for fun: the app drawer
        keeps it behind its developer switch, and that comes from this one key."""
        self.assertIs(self.info.get("developer"), True)

    def test_it_runs_on_every_page_and_draws_above_them_all(self):
        """On the menus the game's own content is stacked (the main menu's tiles at 100): a
        panel with no level of its own is drawn under it (seen in the game, 2026-12-24)."""
        self.assertEqual(self.info.get("pages"), ["*"])
        with open(os.path.join(ROOT, "devconsole", "devconsole.css"), encoding="utf-8") as f:
            css = f.read()
        rule = css[css.index(".ace-devconsole {"):]
        rule = rule[:rule.index("}")]
        level = re.search(r"z-index:\s*(\d+);", rule)
        self.assertIsNotNone(level, "the panel has a level")
        self.assertGreater(int(level.group(1)), 9500, "above the game's menus and dialog (100) and the loader's drawer, windows and notice (9000 to 9500)")
        self.assertIn("state.typing = onMenu(ACEUIAppLoader.page, me.version) ? watchTyping(state) : null;", self.source,
                      "the menu actions are taken over on a menu page only: the car is left as it was")
        self.assertIn("if (!runsOn(ACEUIAppLoader.page)) { return { idle: true }; }", self.source)

    def test_it_offers_itself_only_while_it_is_running(self):
        self.assertIn("ACEUIAppLoader.shared.register(me.name, surface(state));", self.source)
        self.assertIn("ACEUIAppLoader.shared.unregister(me.name);", self.source)
        self.assertLess(self.source.index("shared.unregister"), self.source.index("state.ui.stop();"),
                        "withdrawn first thing in detach: there is no panel to answer into")


class ConsoleContractTests(unittest.TestCase):
    """What the console promises beyond the kit's rules (each line was once a bug)."""

    def setUp(self):
        with open(JS, encoding="utf-8") as f:
            self.js = f.read()

    def test_rows_are_a_fixed_pool(self):
        self.assertEqual(self.js.count("root.innerHTML = markup()"), 1, "markup built once, at attach")
        self.assertIn("if (row.seq === entry.seq) { return; }", self.js, "unchanged rows are skipped")
        self.assertIn("if (!state.dirty || ACEUIAppLoader.hudHidden()) { return; }", self.js, "render only when dirty")

    def test_keys_go_through_the_library_rather_than_a_private_table(self):
        """The engine reports legacy keyCode only (the stock bundle checks `keyCode == 13`)
        and sends the backquote as a character under `key`. Both facts, and the table that
        encodes them, now live in ACEUIAppLoader.keys, so the console must use it and must
        not grow another copy."""
        self.assertIn("const keys = ACEUIAppLoader.keys;", self.js)
        self.assertIn("keys.is(e, ", self.js, "key checks go through the library")
        self.assertNotIn("const KEY_CODES = {", self.js, "no private keyCode table")
        self.assertIsNone(re.search(r"e\.key === RUN_KEY", self.js), "use keys.is()")
        self.assertIn("KEY_CODES: keys.CODES", self.js, "what it exports is the library's table")

    def test_scrolling_and_the_toggle_key_come_from_the_library(self):
        """Cohtml does not scroll an overflowing box and reports the wheel with the
        opposite sign to a browser; the capabilities probe needed the same behaviour, so
        it is ACEUIAppLoader.scroll's now. The toggle key binds through the loader,
        which is what keeps it from firing while the player is typing."""
        self.assertIn("const scrolling = ACEUIAppLoader.scroll;", self.js)
        self.assertIn("scrolling.attach({", self.js, "the scrollbar is the library's")
        self.assertNotIn("const WHEEL_SIGN", self.js, "no private wheel handling")
        self.assertNotIn("const syncScrollbar", self.js, "no private thumb geometry")
        self.assertIn('ACEUIAppLoader.app("devconsole").toggle(DevConsole.toggleKey);', self.js,
                      "the hotkey is the loader's, so it still works once the app is switched off")
        self.assertNotIn("state.unbindToggle", self.js, "and the panel no longer holds one of its own")
        self.assertNotIn("isToggleKey", self.js, "no private hotkey matching")

    def test_every_listener_it_adds_goes_into_one_bag(self):
        """Fourteen addEventListener calls once had fourteen removeEventListener calls
        mirroring them by hand in detach; one missed pair leaks into a HUD that reloads on
        every Escape."""
        self.assertIn("state.bag = dom.listeners();", self.js)
        self.assertIn("state.bag.off();", self.js)
        self.assertEqual(self.js.count("removeEventListener"), 0, "detach empties the bag instead")

    def test_prompt_never_echoes_into_the_game_log(self):
        self.assertIn('new Function("return (" + code + "\\n);")', self.js)
        self.assertIn('const ECHO_LEVEL = "input";', self.js)
        self.assertIn('const RESULT_LEVEL = "result";', self.js)

    def test_run_command_only_ever_requests_plain_snippet_files(self):
        # a URL that resolves to a folder crashes the game (ACEGameInternals, game-internals.md section 7)
        self.assertIn("const SNIPPET_NAME_RE = /^[A-Za-z0-9_.-]+$/;", self.js)
        self.assertIn('const SNIPPET_DIR = ACEUIAppLoader.ROOT + "snippets/";', self.js)
        self.assertIn("if (!SNIPPET_NAME_RE.test(name)) {", self.js)
        self.assertIn("ACEUIAppLoader.addScript(url, function (ok) {", self.js)
        self.assertLess(self.js.find("if (COMMAND_RE.test(trimmed)) {"), self.js.find("showValue(compile(trimmed)())"),
                        "commands are taken before JavaScript")


    def test_results_are_expanded_over_lines_not_squashed_onto_one(self):
        # a game model is a wall of fields; console.format's single line is unreadable for those
        self.assertIn("showValue(compile(trimmed)())", self.js, "prompt results go through the tree printer")
        self.assertIn("const TREE_MAX_DEPTH", self.js)
        self.assertIn("const TREE_MAX_LINES", self.js, "a careless `window` must not flood the buffer")
        self.assertIn("if (seen.indexOf(value) >= 0)", self.js, "cycles are marked, not followed")

    def test_completion_only_reads_properties_and_never_runs_the_expression(self):
        # completing a path must not call a getter chain's functions or eval anything
        self.assertIn("const resolvePath = function (parts) {", self.js)
        self.assertIn("current = safeGet(current, parts[i]);", self.js, "walk by name, never call")
        self.assertIn("const PATH_TAIL_RE", self.js)
        completion = self.js[self.js.find("// ---- tab completion"):self.js.find("// ---- prompt ---")]
        self.assertGreater(len(completion), 0, "completion section present")
        for forbidden in ("new Function", "compile(", "eval("):
            self.assertNotIn(forbidden, completion, f"the completer must not {forbidden} anything")


if __name__ == "__main__":
    unittest.main()
