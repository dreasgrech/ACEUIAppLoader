"""Runs tests/lib/harness.html (the shared library) in a headless Chromium.

The harness fakes requestAnimationFrame, localStorage and the stock HUD store, and
exercises ACEUIAppLoader.core/console/persist/panel/loop/loader deterministically. See
tools/headless.py for the runner and its process hygiene.
"""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import headless  # noqa: E402

HARNESS = os.path.join(ROOT, "tests", "lib", "harness.html")
MIN_CASES = 334
# the library loading on a fresh page, twice over: after Escape and resume (localStorage full,
# no HUD store yet) and after a game restart (localStorage empty, the HUD store arriving later);
# module state is per page, so these cannot be played inside the one big harness
RELOAD_SESSION = os.path.join(ROOT, "tests", "lib", "reload-session.html")
RELOAD_DISK = os.path.join(ROOT, "tests", "lib", "reload-disk.html")
# and after a game restart reached through a menu page, with a window opened before the HUD store arrives
RELOAD_OPS = os.path.join(ROOT, "tests", "lib", "reload-ops.html")
# and a reload that came before the HUD store was adopted, with changes made on the load before it
RELOAD_PENDING = os.path.join(ROOT, "tests", "lib", "reload-pending.html")
# the click rule's first root, which only a page of its own starts with
FIRST_PANEL = os.path.join(ROOT, "tests", "lib", "first-panel.html")
# ACEUIAppLoader.pages against stand-in stock components: it registers ks-* tags and patches
# their methods, which the big harness must not have
PAGES = os.path.join(ROOT, "tests", "lib", "pages.html")
PAGES_MIN_CASES = 40
# what apps written by other people call, and the behaviour they rely on: see the page's own header
CONTRACT = os.path.join(ROOT, "tests", "lib", "contract.html")
CONTRACT_MIN_CASES = 41
# ACEUIAppLoader.game (asking the game and waiting for its answer) and dom.press: the request answers with a
# promise, so its cases need a page that can wait between steps, with time in the page's own hands
GAME = os.path.join(ROOT, "tests", "lib", "game.html")
GAME_MIN_CASES = 33
# an app's own screen in the game's pad and keyboard navigation
NAV = os.path.join(ROOT, "tests", "lib", "nav.html")
NAV_MIN_CASES = 28
# packs: one marker for several apps, from the game's list to ready; and on a menu page, with the pack switched off
PACKS = os.path.join(ROOT, "tests", "lib", "packs.html")
PACKS_MENU = os.path.join(ROOT, "tests", "lib", "packs-menu.html")
# a question in the game's own dialog
DIALOG = os.path.join(ROOT, "tests", "lib", "dialog.html")
DIALOG_MIN_CASES = 25
# a line of text in the game's own notifications
NAMES = os.path.join(ROOT, "tests", "lib", "names.html")
NAMES_MIN_CASES = 10
NOTIFY = os.path.join(ROOT, "tests", "lib", "notify.html")
NOTIFY_MIN_CASES = 24
# the game's storage: when it is loaded, what it will keep, and persist.updateStore
STORE = os.path.join(ROOT, "tests", "lib", "store.html")
STORE_MIN_CASES = 11
# whole apps going wrong, from the game's list to ready: statuses, the log lines the checker reads, and what
# the loader does when ready callbacks throw or a script takes its name
APP_FAILURES = os.path.join(ROOT, "tests", "lib", "app-failures.html")
# what the library takes for another mod's stand-in under its name, decided as core.js runs
STANDIN_CORE = os.path.join(ROOT, "tests", "lib", "standin-core.html")


class LibraryBrowserTests(unittest.TestCase):
    def test_library_harness_all_pass(self):
        headless.check_harness(self, HARNESS, MIN_CASES)

    def test_windows_come_back_after_the_hud_reload(self):
        headless.check_harness(self, RELOAD_SESSION, 2)

    def test_windows_come_back_after_a_game_restart(self):
        headless.check_harness(self, RELOAD_DISK, 2)

    def test_each_page_keeps_its_windows_across_a_restart(self):
        headless.check_harness(self, RELOAD_OPS, 2)

    def test_changes_made_before_the_store_survive_a_reload(self):
        headless.check_harness(self, RELOAD_PENDING, 2)

    def test_the_first_panel_on_a_page_leaves_the_click_rule(self):
        headless.check_harness(self, FIRST_PANEL, 1)

    def test_pages_hooks_stock_components_and_builds_stock_controls(self):
        headless.check_harness(self, PAGES, PAGES_MIN_CASES)

    def test_apps_that_do_not_load_end_with_a_status_and_a_log_line_and_stop_nothing(self):
        headless.check_harness(self, APP_FAILURES, 15)

    def together(self, page, min_cases, expect="added", group=None, without=(), skip=()):
        """The same page with the experiment of adding every script at once switched on: every case as it stands."""
        with open(page, encoding="utf-8") as handle:
            text = handle.read()
        mark = '<script src="doubles.js"></script>'
        options = "{ together: true }" if group is None else "{ together: true, togetherGroup: %d }" % group
        said = "" if group is None else " window.__togetherGroup = %d;" % group
        self.assertEqual(text.count(mark), 1, page)
        for name in without:
            listed = '"ACEUIAppLoader-%s"' % name
            self.assertEqual(text.count(listed), 1, name)
            text = text.replace(listed + ", ", "").replace(", " + listed, "").replace(listed, "")
        if skip:
            said += " window.__withoutCases = %s;" % json.dumps(list(skip))
        on = mark + '\n<script>localStorage.setItem("aceloader.options", JSON.stringify(' + options + ')); window.__together = "' + expect + '";' + said + '</script>'
        copy = os.path.join(os.path.dirname(page), "_together-" + os.path.basename(page))
        try:
            with open(copy, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(text.replace(mark, on))
            headless.check_harness(self, copy, min_cases)
        finally:
            if os.path.exists(copy):
                os.remove(copy)

    def test_with_every_script_added_at_once_apps_that_do_not_load_end_exactly_as_they_do_one_after_another(self):
        # (one of its apps lists a script that is not there: then nothing is added and the page loads as it always did)
        self.together(APP_FAILURES, 15, "plain")

    def test_with_every_script_added_at_once_a_script_that_is_refused_or_throws_ends_its_app_exactly_as_it_does_one_after_another(self):
        """The same page without its three apps that have a file missing, so that the scripts are added together: the
        apps whose script the engine refuses, or that throws as it runs, among good ones, with every case about them."""
        self.together(APP_FAILURES, 10, "added", without=("a-noscript", "a-twoscripts", "a-syntax-nofile"),
                      skip=("every app the game listed", "how long the loading took", "each failure is one line", "a script that fails to load",
                            "an app of several scripts"))

    def test_with_every_script_added_at_once_a_pack_loads_exactly_as_it_does_one_after_another(self):
        self.together(PACKS, 9)

    def test_with_the_scripts_added_two_at_a_time_or_all_at_once_a_pack_loads_the_same(self):
        for group in (1, 2, 0):
            with self.subTest(group=group):
                self.together(PACKS, 9, group=group)

    def test_the_library_tells_a_stand_in_under_its_name_from_itself(self):
        headless.check_harness(self, STANDIN_CORE, 8)

    def test_asking_the_game_and_pressing_its_controls(self):
        headless.check_harness(self, GAME, GAME_MIN_CASES)

    def test_an_apps_screen_joins_the_games_navigation(self):
        headless.check_harness(self, NAV, NAV_MIN_CASES)

    def test_a_pack_is_one_marker_for_several_apps(self):
        headless.check_harness(self, PACKS, 9)

    def test_a_packs_own_switch_never_hides_its_apps(self):
        headless.check_harness(self, PACKS_MENU, 4)

    def test_with_every_script_added_at_once_an_app_that_is_switched_off_is_not_run(self):
        self.together(PACKS_MENU, 4)

    def test_an_app_asks_in_the_games_dialog(self):
        headless.check_harness(self, DIALOG, DIALOG_MIN_CASES)

    def test_an_app_shows_a_line_in_the_games_notifications(self):
        headless.check_harness(self, NOTIFY, NOTIFY_MIN_CASES)

    def test_a_different_app_under_a_name_is_noticed(self):
        headless.check_harness(self, NAMES, NAMES_MIN_CASES)

    def test_the_games_storage_is_read_and_changed_safely(self):
        headless.check_harness(self, STORE, STORE_MIN_CASES)

    def test_the_contract_with_app_authors_holds(self):
        """A failure here means an app someone else released stops working with this loader."""
        headless.check_harness(self, CONTRACT, CONTRACT_MIN_CASES)


if __name__ == "__main__":
    unittest.main()
