"""The tool that holds loads made one after another against loads made together, over logs made up for it.

It reads the game's logs of real sessions; what it must not miss is a load in which the game's own page
moved further with the apps' scripts added together (2026-12-28: every menu jumped 94 px for five frames,
and no line any app logged was different).
"""
import io
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import compare_loads  # noqa: E402

AT = "[2026-12-28 23:11:%02d.%03d] [gameface] [info] [ACEUIAppLoader] "


def a_load(second, together, moved):
    """One page load's lines: two apps, the experiment's line or not, and how far the game's page moved (None: an older loader)."""
    lines = ["loader 0.31.0 on /menu.html (64 records)"]
    if together:
        lines.append("[together] 2 script(s) of 2 app(s) added at once, planned in 20 ms; 2 stylesheet(s) put ahead of them, all in after 9 ms")
        lines.append("[styles] added a second time at their app's turn, behind a style an earlier app added while starting (the order one after another has): two/two.css")
    lines += ["app one loaded", "app two loaded", "load times: 2 app(s) in 40 ms over 1 frame(s)"]
    lines.append("load times, the 3 s after: 180 frame(s), the longest wait for a frame 17 ms"
                 + ("" if moved is None else "; the game's page moved %d px sideways and %d px up or down since the apps began to load" % moved))
    return [AT % (second, i) + line for i, line in enumerate(lines)]


def compare(loads):
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "log-261228-231119.txt")
        with io.open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write("\n".join(line for load in loads for line in load) + "\n")
        out, was = io.StringIO(), sys.stdout
        sys.stdout = out
        try:
            code = compare_loads.main([path, "--page=menu.html", "--min-apps=2"])
        finally:
            sys.stdout = was
        return code, out.getvalue()


class CompareLoadsTests(unittest.TestCase):
    def loads(self, plain, together):
        return [a_load(i, False, moved) for i, moved in enumerate(plain)] + [a_load(10 + i, True, moved) for i, moved in enumerate(together)]

    def test_the_same_either_way_is_no_difference_and_the_loaders_own_lines_about_stylesheets_are_not_one(self):
        code, out = compare(self.loads([(0, 0)] * 3, [(0, 0), (1, 2), (0, 0)]))
        self.assertEqual(code, 0, out)
        self.assertIn("the game's page moved, at most: 0 px sideways and 0 px up or down one after another (3 loads), 1 and 2 together (3 loads)\n", out)
        self.assertIn("No difference found", out)

    def test_a_page_that_moved_further_with_the_scripts_added_together_is_a_difference(self):
        for moved, said in (((94, 0), "94 and 0 together"), ((0, 30), "0 and 30 together")):
            code, out = compare(self.loads([(0, 0)] * 3, [(0, 0), moved, (0, 0)]))
            self.assertEqual(code, 2, out)
            self.assertIn(said + " (3 loads)  MORE TOGETHER", out)
            self.assertIn("A DIFFERENCE was found.", out)

    def test_a_page_that_moves_as_far_one_after_another_is_the_games_own_doing(self):
        code, out = compare(self.loads([(0, 0), (40, 12), (0, 0)], [(41, 13)] * 3))
        self.assertEqual(code, 0, out)
        self.assertNotIn("MORE TOGETHER", out)

    def test_loads_from_before_the_page_was_watched_say_so(self):
        code, out = compare(self.loads([None] * 3, [(94, 0)] * 3))
        self.assertEqual(code, 0, out)
        self.assertIn("the game's page: not watched in these loads", out)


if __name__ == "__main__":
    unittest.main()
