"""check_with.py: who ends up with each file when another mod's package sits beside the loader."""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))

import build_loader as bl  # noqa: E402
import check_with as cw  # noqa: E402
import pack_kspkg as pk  # noqa: E402

HOST = pk.path_hash(bl.HOST_PATH)
PAGE = pk.path_hash(bl.PAGE_PATH)
STOCK = [pk.path_hash("uiresources/stock%d.png" % i) for i in range(40)]
BASE = [HOST, PAGE] + STOCK
OURS = [pk.path_hash("uiresources/ACEUIAppLoaderBuiltIn/file%d.js" % i) for i in range(6)]
LOADER = (cw.LOADER_NAME, [HOST] * 8 + [PAGE] * 8 + OURS, [HOST] * 8 + [PAGE] * 8 + OURS)


def other(name, replaced=(), added=3):
    new = [pk.path_hash("uiresources/%s/new%d.js" % (name, i)) for i in range(added)]
    hashes = list(replaced) + new
    return (name, hashes, hashes)


class CheckWithTests(unittest.TestCase):
    def test_a_package_that_only_adds_files_competes_for_nothing(self):
        result = cw.verdict(BASE, LOADER, [other("Adds.kspkg")])
        self.assertEqual(result["shared"], [])
        self.assertEqual(result["others"]["Adds.kspkg"], [])
        text = "\n".join(cw.describe(result, "loader.zip"))
        self.assertIn("Adds.kspkg: replaces no stock file", text)
        self.assertIn("no stock file is replaced by both", text)

    def test_a_package_replacing_the_hud_page_is_named_and_every_file_has_exactly_one_winner(self):
        result = cw.verdict(BASE, LOADER, [other("Map.kspkg", replaced=[PAGE, STOCK[0]])])
        self.assertEqual(result["shared"], [PAGE], "the HUD page is the one file both replace")
        rows = dict(result["others"]["Map.kspkg"])
        self.assertEqual(sorted(rows), sorted([PAGE, STOCK[0]]), "each distinct stock file once")
        self.assertIn(rows[STOCK[0]], ("Map.kspkg", cw.GAME), "a file only it replaces is its own or stays the game's, never the loader's")
        # who wins is the sort's business (in a table this small the game's own record does); what
        # the report owes is one winner per file, a known one, and the same in both of its halves
        self.assertIn(rows[PAGE], ("Map.kspkg", cw.LOADER_NAME, cw.GAME))
        ways = dict(result["ways"])
        self.assertEqual(ways[pk.normalize(bl.PAGE_PATH)], rows[PAGE], "and both halves of the report agree on who")
        text = "\n".join(cw.describe(result, "loader.zip", {PAGE: "uiresources\\hud.html"}))
        self.assertIn("both replace: uiresources\\hud.html", text)
        self.assertIn("docs/existing-mods.md", text)

    def test_duplicate_records_are_one_file_not_many(self):
        """A package repeats an override's hash once per extra record; that is still one file."""
        name, hashes, files = other("Dups.kspkg", replaced=[STOCK[1]] * 16)
        result = cw.verdict(BASE, LOADER, [(name, hashes, files)])
        self.assertEqual(len(result["others"]["Dups.kspkg"]), 1)

    def test_the_summary_line_follows_which_ways_in_are_left(self):
        def lines(ways, runs, menus):
            return "\n".join(cw.describe({"ways": ways, "runs": runs, "menus": menus, "others": {}, "shared": []}, "x"))
        both = [("a", cw.LOADER_NAME), ("b", cw.LOADER_NAME)]
        self.assertIn("runs, on the menus and in the car", lines(both, True, True))
        self.assertIn("in the car only", lines([("a", "Other.kspkg"), ("b", cw.LOADER_NAME)], True, False))
        self.assertIn("does NOT run", lines([("a", "Other.kspkg"), ("b", "Other.kspkg")], False, False))

    def test_a_long_list_of_lost_files_is_cut_short(self):
        rows = [(h, cw.LOADER_NAME) for h in STOCK[:20]]
        text = "\n".join(cw.describe({"ways": [], "runs": True, "menus": True, "others": {"Big.kspkg": rows}, "shared": []}, "x"))
        self.assertIn("... and %d more" % (20 - cw.MAX_LISTED), text)

    def test_a_file_lost_to_the_game_is_not_blamed_on_the_loader(self):
        rows = [(STOCK[0], cw.GAME)]
        text = "\n".join(cw.describe({"ways": [], "runs": True, "menus": True, "others": {"Solo.kspkg": rows}, "shared": []}, "x"))
        self.assertIn("to the game's own copy", text)
        self.assertIn("not the loader's doing", text)

    def test_the_newest_release_is_chosen_by_number_and_the_normal_zip_comes_first(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("ACEUIAppLoader-0.9.0-0.9.1+release.6.zip", "ACEUIAppLoader-0.28.1-0.10.2+release.122-alternate.zip",
                         "ACEUIAppLoader-0.28.1-0.10.2+release.122.zip", "ACEUIAppLoader-0.28.0-0.10.1+release.112.zip", "notes.zip"):
                open(os.path.join(tmp, name), "wb").close()
            found = [os.path.basename(z) for z in cw.newest_release_zips(tmp)]
        self.assertEqual(found, ["ACEUIAppLoader-0.28.1-0.10.2+release.122.zip", "ACEUIAppLoader-0.28.1-0.10.2+release.122-alternate.zip"])

    def test_usage_errors_do_not_reach_the_game_files(self):
        self.assertEqual(cw.main([]), 1)
        self.assertEqual(cw.main(["--nonsense", "x.kspkg"]), 1)
        self.assertEqual(cw.main([os.path.join(tempfile.gettempdir(), "no-such-package.kspkg")]), 1)


if __name__ == "__main__":
    unittest.main()
