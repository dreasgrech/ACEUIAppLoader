"""Runs the shared ACEUIAppLoader test kit against this app (see appkit.py in the loader repo)."""
import json
import os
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


class Tests(AppTests):
    ROOT = ROOT
    MIN_CASES = 56
    HOT_PATH = ("// ---- rendering", "// ---- lifecycle")
    # the storage rows write each value out as the game's own script would, to say whether it could be saved:
    # that is a measurement of the game's storage, not this app keeping something of its own
    # the game-widget rows look at the game's HUD element itself (its layout record, what its widgets offer): the
    # thing measured, not a store this app keeps something of its own in
    # (getBoundingClientRect: the rows that measure where the game's own page stands)
    ALLOW_OWN = ("JSON.stringify", "window.HUD", "getBoundingClientRect")


class ProbeContractTests(unittest.TestCase):
    """What being a bundled developer app means for this app's own files."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, "capabilities", "app.json"), encoding="utf-8") as f:
            cls.info = json.load(f)
        with open(os.path.join(ROOT, "capabilities", "capabilities.js"), encoding="utf-8") as f:
            cls.js = f.read()

    def test_it_is_a_developer_app(self):
        """A probe is a tool, not something a player installed for fun: the app drawer
        keeps it behind its developer switch, and that comes from this one key."""
        self.assertIs(self.info.get("developer"), True)

    def test_it_offers_its_answers_while_it_is_running_and_withdraws_them_when_it_is_not(self):
        self.assertIn("ACEUIAppLoader.shared.register(me.name, surface(state));", self.js)
        self.assertIn("ACEUIAppLoader.shared.unregister(me.name);", self.js)
        self.assertLess(self.js.index("shared.unregister"), self.js.index("state.ui.stop();"),
                        "withdrawn first thing in detach: the results go with the run that made them")


if __name__ == "__main__":
    unittest.main()
