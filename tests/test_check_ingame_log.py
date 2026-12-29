"""The in-game smoke test reads the game's log; these are logs it has to read correctly.

It is the only acceptance gate that runs against the real game, so a wrong verdict here
is worse than no verdict: it cried wolf on a page that legitimately has nothing to load,
and it compared the number of apps the preset list named against a loaded list that now
includes the apps bundled in the package.
"""
import io
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import check_ingame_log as check  # noqa: E402

PREFIX = "[2026-09-16 02:13:06.949] [gameface] [info] [ACEUIAppLoader] "


def log(*loader_lines, **kwargs):
    """A game log: the lines the game always writes, plus the loader's own."""
    head = [
        "[2026-09-16 02:12:43.000] Build release x, version 0.9.1+release.6, revision 1",
        "[2026-09-16 02:13:06.000] Loading page hud.html",
    ]
    return head + [PREFIX + l for l in loader_lines] + list(kwargs.get("extra", []))


def run(lines):
    """Run the checker over a log, returning (exit code, what it printed)."""
    path = os.path.join(os.environ.get("TEMP", "."), "ace-check-test.log")
    with io.open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    out = io.StringIO()
    was = sys.stdout
    sys.stdout = out
    try:
        code = check.main(["check_ingame_log.py", path])
    finally:
        sys.stdout = was
        os.remove(path)
    return code, out.getvalue()


HUD = "loader 0.19.0 on /hud.html"
OTHER = "loader 0.19.0 on /driverlabels.html"


class CheckIngameLogTests(unittest.TestCase):
    def test_an_app_that_takes_room_beside_the_games_page_is_shown_and_does_not_fail_the_run(self):
        line = "[layout] 1 app(s) take room beside the game's page and push it aside: myapp (188 x 24 px)"
        code, out = run(log(HUD, "presets: 1 app(s)", "bundled: 0 app(s)", "app myapp 1.0.0: loading 1 script(s), 1 stylesheet(s)", "app myapp loaded", line))
        self.assertEqual(code, 0, out)
        said = [shown for shown in out.splitlines() if "take room beside" in shown]
        self.assertEqual(len(said), 1, out)
        self.assertTrue(said[0].strip().startswith("note: "), "said, as a note: the app pushes the game's own page aside: " + said[0])

    def test_a_good_session_passes_and_names_what_ran_on_the_hud(self):
        code, out = run(log(
            HUD,
            "presets: 3 app(s)",
            "bundled: 3 app(s)",
            "app capabilities 0.3.0: loading 1 script(s), 1 stylesheet(s)",
            "app capabilities loaded",
            "app pedalgraph 0.6.2: loading 1 script(s), 1 stylesheet(s)",
            "app pedalgraph loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("3 installed + 3 bundled", out)
        self.assertIn("capabilities, pedalgraph", out)

    def test_a_page_with_nothing_to_load_is_not_a_failure(self):
        """driverlabels.html has no apps and never gets a preset answer; that is normal
        and was reported as a failure on every single run."""
        code, out = run(log(
            OTHER,
            "no preset list answer in 3000 ms (attempt 2 of 2); no installed apps; a .settingspreset in Saved Games\\ACE\\Video that is not empty, or not a preset, stops the game listing that folder",
            "nothing to load",
            HUD,
            "presets: 3 app(s)",
            "bundled: 3 app(s)",
            "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)",
            "app doom loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("/driverlabels.html", out)

    def test_a_retry_that_then_succeeds_is_a_note_not_a_failure(self):
        """The first preset-list request going unanswered is what the retry is for (the stock
        UI clears the handler under us on some pages); the apps loaded, so the run is fine.
        The give-up line on the HUD is the failure."""
        code, out = run(log(
            HUD,
            "no preset list answer in 1500 ms; asking again",
            "presets: 3 app(s)",
            "bundled: 3 app(s)",
            "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)",
            "app doom loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("note: ", out)
        self.assertIn("asking again", out)
        # the give-up line exactly as the loader writes it (loader.js: the attempt count and the hint)
        code, out = run(log(HUD, "no preset list answer in 3000 ms (attempt 2 of 2); no installed apps; a .settingspreset in Saved Games\\ACE\\Video that is not empty, or not a preset, stops the game listing that folder", "bundled: 3 app(s)",
                            "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)", "app doom loaded"))
        self.assertEqual(code, 2, out)
        self.assertIn("no installed apps", out)

    def test_another_views_give_up_line_inside_a_hud_load_is_not_the_huds(self):
        """Every view logs to one file: driverlabels.html, which never gets a preset answer,
        gave up while the HUD was loading (2026-12-13), and by position the line fell in a
        HUD load that had its preset list already. That load cannot be the one waiting."""
        code, out = run(log(
            OTHER, "no preset list answer in 1500 ms; asking again",
            HUD, "presets: 4 app(s)", "bundled: 3 app(s)",
            "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)",
            "no preset list answer in 3000 ms (attempt 2 of 2); no installed apps; a .settingspreset in Saved Games\\ACE\\Video that is not empty, or not a preset, stops the game listing that folder",
            "app doom loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("another view's line", out)

    def test_a_load_cut_off_by_leaving_the_page_is_a_note_not_a_failure(self):
        """Escape pressed while the HUD is still loading its apps: the page goes away a moment after an
        app began to load, so the app never says "loaded" (2026-12-18, twice in one session). An app
        still loading when the page is left much later, or when the log ends, has not finished."""
        at = lambda clock, text: "[2026-12-18 19:01:%s] [gameface] [info] [ACEUIAppLoader] %s" % (clock, text)
        head = log()[:2]
        left_at_once = head + [
            at("18.054", HUD), at("18.100", "bundled: 1 app(s)"),
            at("19.633", "app walking-keys 0.3.1: loading 2 script(s), 1 stylesheet(s)"),
            at("19.773", "loader 0.19.0 on /ingame.html"),
        ]
        code, out = run(left_at_once)
        self.assertEqual(code, 0, out)
        self.assertIn("the page was left while it was loading walking-keys", out)
        left_much_later = head + [
            at("18.054", HUD), at("18.100", "bundled: 1 app(s)"),
            at("19.633", "app walking-keys 0.3.1: loading 2 script(s), 1 stylesheet(s)"),
            at("45.000", "loader 0.19.0 on /ingame.html"),
        ]
        code, out = run(left_much_later)
        self.assertEqual(code, 2, out)
        self.assertIn("never finished: walking-keys", out)

    def test_the_ways_in_and_other_mods_scripts_are_reported(self):
        """Loader 0.29 logs which of its two files reached the HUD and any script on the page
        that is neither the game's nor its own. Losing one way in is not a failure."""
        code, out = run(log(
            HUD, "ways in: cohtml.js no, hud.html yes",
            "running in the car only: without cohtml.js the menus have no loader, so no UI APPS tab and no apps on menu pages",
            "other scripts on this page: evonav/evonav.js",
            "bundled: 1 app(s)", "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)", "app doom loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("ways in on the HUD: cohtml.js no, hud.html yes", out)
        self.assertIn("note: running in the car only", out)
        self.assertIn("other mods' scripts on the HUD: evonav/evonav.js", out)

    def test_a_replaced_stand_in_and_two_versions_are_reported(self):
        """Loader 0.29.1 says when another mod's own loader was under its name, and when the library
        running is another version than the package's (a copy of it in another mod's package)."""
        code, out = run(log(
            HUD, "another mod had put its own object under the name ACEUIAppLoader on this page (with: version, persist, scroll, input, app); "
                 "the loader replaced it. That mod's js/cohtml.js is the one the game uses, so the menus have no loader",
            "two versions of the loader are installed: this page runs 0.29.0 from another js/cohtml.js, and this package is 0.29.1 "
            "(another mod's package carries a copy of the loader's files, or an older loader package was left in mods)",
            "bundled: 1 app(s)", "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)", "app doom loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("ANOTHER MOD'S STAND-IN for the loader was replaced; it had: version, persist, scroll, input, app", out)
        self.assertIn("TWO VERSIONS of the loader: this page runs 0.29.0 from another js/cohtml.js, and this package is 0.29.1", out)
        self.assertNotIn("0.29.1 (", out, "the version, without the bracket that follows it in the log")

    def test_a_version_that_is_not_only_digits_is_still_reported_as_two_versions(self):
        code, out = run(log(
            HUD, "two versions of the loader are installed: this page runs 0.30.0-beta from another js/cohtml.js, and this package is 0.30.0 "
                 "(another mod's package carries a copy of the loader's files, or an older loader package was left in mods)",
            "bundled: 1 app(s)", "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)", "app doom loaded",
        ))
        self.assertIn("TWO VERSIONS of the loader: this page runs 0.30.0-beta from another js/cohtml.js, and this package is 0.30.0", out)

    def test_the_lines_the_loader_writes_when_something_hung_or_threw_fail_the_run(self):
        """Loader 0.29.1 gives up on a file that never answers, carries on past a script that stays
        silent, isolates ready callbacks and checks its name is still its own. Each says so in the
        log, and each means something is wrong even when every app then counts as loaded."""
        for line in ("no answer for ACEUIAppLoader/doom/doom.js after 15 s: going on without it",
                     "app doom: a script gave no answer in time; the app registered its start all the same, so it counts as loaded",
                     "a ready callback failed: TypeError: x is not a function",
                     "window.ACEUIAppLoader no longer holds the loader: another script replaced it, and apps that reach the loader through window get that object instead",
                     "[persist] acecareer NOT written to the game's storage: it cannot be written out (TypeError: Converting circular structure to JSON), and kept it would stop every save on this page"):
            code, out = run(log(HUD, "bundled: 1 app(s)", "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)", line, "app doom loaded"))
            self.assertEqual(code, 2, line + "\n" + out)
            self.assertIn(line[:60], out)

    def test_a_script_that_stopped_is_a_problem_and_its_own_words_are_read_as_nothing_else(self):
        """The rest of that line is the error's own text. An app that stays loaded may throw anything: words the checker
        looks for elsewhere must not make a second app out of it, or hide that the app did load."""
        code, out = run(log(HUD, "discovery: presets: 1 app(s)", "app good 1.0.0: loading 1 script(s), 0 stylesheet(s)",
                            "app good: good.js:3 stopped with an error: Error: app ghost loaded, skipped, failed to load config",
                            "app good loaded", "all apps processed"))
        self.assertEqual(code, 2, "a script that stopped is worth looking at")
        self.assertIn("stopped with an error", out)
        self.assertNotIn("ghost", out.replace("app ghost loaded, skipped, failed to load config", ""), "no app is made of the error's words")
        # the same session without the error passes: the line is the only thing held against it
        code, out = run(log(HUD, "discovery: presets: 1 app(s)", "app good 1.0.0: loading 1 script(s), 0 stylesheet(s)", "app good loaded", "all apps processed"))
        self.assertEqual(code, 0, out)

    def test_an_ignored_assignment_to_the_loaders_name_is_shown_and_not_failed_over(self):
        line = "a script assigned something else to window.ACEUIAppLoader; the loader keeps the name, so the assignment did nothing"
        # wherever it stands: among a page's lines, or before the loader's first line has named the page at all
        for lines in ((HUD, "bundled: 1 app(s)", "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)", line, "app doom loaded"),
                      (line, HUD, "bundled: 1 app(s)", "app doom 0.6.1: loading 4 script(s), 1 stylesheet(s)", "app doom loaded")):
            code, out = run(log(*lines))
            self.assertEqual(code, 0, out)
            self.assertIn("note: a script assigned something else to window.ACEUIAppLoader", out)

    def test_each_hud_load_is_judged_on_its_own_and_names_are_listed_once(self):
        """Escape and resume reloads the HUD: an app that loaded the first time and hung the second
        must fail the run, and a clean run with two loads lists each app once in the RESULT line."""
        code, out = run(log(
            HUD, "bundled: 1 app(s)", "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)", "app doom loaded",
            HUD, "bundled: 1 app(s)", "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)",
        ))
        self.assertEqual(code, 2, out)
        self.assertIn("never finished", out)
        code, out = run(log(
            HUD, "bundled: 1 app(s)", "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)", "app doom loaded",
            HUD, "bundled: 1 app(s)", "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)", "app doom loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("on the HUD: doom, no crashes", out)

    def test_nothing_on_the_hud_is_a_failure(self):
        code, out = run(log(HUD, "no preset list answer in 1500 ms; no installed apps", "nothing to load"))
        self.assertEqual(code, 2, out)
        self.assertIn("nothing loaded on the HUD", out)

    def test_a_mod_that_starts_but_never_finishes_is_caught(self):
        """The old count-based check could not see this once bundled apps made the
        loaded list longer than the preset count."""
        code, out = run(log(
            HUD,
            "presets: 2 app(s)",
            "bundled: 3 app(s)",
            "app profiler 0.10.0: loading 2 script(s), 1 stylesheet(s)",
            "app profiler loaded",
            "app doom 0.5.4: loading 4 script(s), 1 stylesheet(s)",
        ))
        self.assertEqual(code, 2, out)
        self.assertIn("never finished", out)
        self.assertIn("doom", out)

    def test_more_loaded_than_the_preset_list_named_is_normal_now(self):
        """Three installed apps and three bundled apps is six loaded; that used to read
        as 'not every discovered app reported loaded'."""
        apps = ["capabilities", "devconsole", "profiler", "doom", "pedalgraph", "telemetry"]
        lines = [HUD, "presets: 3 app(s)", "bundled: 3 app(s)"]
        for name in apps:
            lines.append(f"app {name} 1.0.0: loading 1 script(s), 1 stylesheet(s)")
            lines.append(f"app {name} loaded")
        code, out = run(log(*lines))
        self.assertEqual(code, 0, out)

    def test_an_installed_copy_overriding_a_bundled_app_is_reported_not_flagged(self):
        code, out = run(log(
            HUD,
            "presets: 1 app(s)",
            "bundled: 3 app(s)",
            "profiler: installed copy overrides the bundled 0.10.0",
            "app profiler 0.10.1: loading 2 script(s), 1 stylesheet(s)",
            "app profiler loaded",
        ))
        self.assertEqual(code, 0, out)
        self.assertIn("installed copies replaced the bundled: profiler", out)

    def test_a_broken_manifest_still_fails(self):
        code, out = run(log(
            HUD,
            "presets: 1 app(s)",
            "app wonky: no app.json, skipped",
        ))
        self.assertEqual(code, 2, out)
        self.assertIn("skipped", out)

    def test_a_crash_fails_whatever_else_happened(self):
        """The wording is the game's, copied from a real log. This case asserted
        "********** CRASH DETECTED **********" for months -- a string this game has never
        written -- so the check passed every run without ever finding anything."""
        code, out = run(log(HUD, "presets: 0 app(s)", "bundled: 3 app(s)",
                            "app devconsole 0.11.0: loading 1 script(s), 1 stylesheet(s)",
                            "app devconsole loaded",
                            extra=["[2026-09-16 02:14:00.000] [crash] [error] Exception Detected: 0xC0000005 (Access Violation)",
                                   "[2026-09-16 02:14:00.000] [crash] [error]     AssettoCorsaEVO!Something+0x10"]))
        self.assertEqual(code, 2, out)
        self.assertIn("CRASH", out)

    def test_the_display_driver_exceptions_do_not_fail_the_run(self):
        """Every launch throws dozens of these, with or without anything installed. Failing
        on them would make the gate useless; hiding them would lose a real signal."""
        code, out = run(log(HUD, "presets: 0 app(s)", "bundled: 3 app(s)",
                            "app devconsole 0.11.0: loading 1 script(s), 1 stylesheet(s)",
                            "app devconsole loaded",
                            extra=["[2026-09-16 02:14:00.000] [crash] [error] Exception Detected: 0xE06D7363 (C++)",
                                   "[2026-09-16 02:14:00.000] [crash] [error]     nvwgf2umx!NVAPI_DirectMethods+0x1"]))
        self.assertEqual(code, 0, out)
        self.assertIn("display-driver exceptions: 1", out)

    def test_a_log_without_the_loader_says_the_package_is_not_applied(self):
        code, out = run(["[2026-09-16 02:12:43.000] Build release x, version 0.9.1, revision 1",
                         "[2026-09-16 02:13:06.000] Loading page hud.html"])
        self.assertEqual(code, 1, out)
        self.assertIn("NOT APPLIED", out)

    def test_no_hud_in_the_session_is_its_own_verdict(self):
        code, out = run([PREFIX + "loader 0.19.0 on /menu.html"])
        self.assertEqual(code, 3, out)
        self.assertIn("HUD never loaded", out)



class CrashDetectionTests(unittest.TestCase):
    """The two strings this used to look for appear in no log the game has ever written, so
    every run said "no crashes" without having looked. These pin the real wording down."""

    DRIVER = ["[crash] [error] Exception Detected: 0xE06D7363 (C++)",
              "[crash] [error]     D3D12Core! ?? +0x0",
              "[crash] [error]     nvwgf2umx!NVAPI_DirectMethods+0x1"]
    OURS = ["[crash] [error] Exception Detected: 0xC0000005 (Access Violation)",
            "[crash] [error]     AssettoCorsaEVO!Something+0x10"]

    def test_the_display_driver_exceptions_are_counted_not_failed(self):
        real, driver = check.classify_crashes(self.DRIVER * 3)
        self.assertEqual(len(driver), 3, "every launch throws these; they are noise")
        self.assertEqual(real, [], "and they must not fail the run")

    def test_anything_else_is_a_real_crash(self):
        real, driver = check.classify_crashes(self.OURS)
        self.assertEqual(len(real), 1)
        self.assertEqual(driver, [])

    def test_a_driver_block_does_not_shield_a_later_real_one(self):
        real, driver = check.classify_crashes(self.DRIVER + ["x"] * 40 + self.OURS)
        self.assertEqual((len(real), len(driver)), (1, 1),
                         "the stack window must not reach past its own block")

if __name__ == "__main__":
    unittest.main()
