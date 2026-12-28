"""The tool functions no other test called (function coverage measured 2026-12-19).

Most of them sit at the edge of a tool: its command line, the git and build commands it runs,
the folders it reads on this machine. They are tested here with those edges replaced: a fake
`subprocess.run`, a temporary folder for the mods folder, and the package reader answering
from a table instead of from 64 MB files.
"""
import contextlib
import hashlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import build_loader as bl  # noqa: E402
import check_ingame_log  # noqa: E402
import check_with as cw  # noqa: E402
import headless  # noqa: E402
import install_app  # noqa: E402
import loader_version  # noqa: E402
import pack_kspkg as pk  # noqa: E402
import post_update  # noqa: E402
import release  # noqa: E402
import release_app  # noqa: E402
import repad  # noqa: E402
import run_tests  # noqa: E402


class Done:
    """What subprocess.run hands back, as far as the tools look at it."""

    def __init__(self, returncode=0, stdout="", stderr=""):
        self.returncode = returncode
        self.stdout = stdout
        self.stderr = stderr


def quiet(fn, *args, **kwargs):
    """Call `fn` with its printing kept off the test output; returns (result, what it printed)."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        result = fn(*args, **kwargs)
    return result, out.getvalue()


def write(path, data=b""):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)
    return path


class ReleaseToolTests(unittest.TestCase):
    def test_dirty_files_are_the_lines_git_reports_and_a_failing_git_stops_the_release(self):
        with mock.patch.object(release.subprocess, "run", return_value=Done(0, " M tools/release.py\n?? notes.txt\n\n")):
            self.assertEqual(release.dirty_files(), [" M tools/release.py", "?? notes.txt"])
        with mock.patch.object(release.subprocess, "run", return_value=Done(0, "")):
            self.assertEqual(release.dirty_files(), [], "a clean tree")
        with mock.patch.object(release.subprocess, "run", return_value=Done(128, "", "fatal: not a git repository")):
            with self.assertRaises(SystemExit) as stop:
                release.dirty_files()
        self.assertIn("not a git repository", str(stop.exception))

    def test_a_version_that_is_already_tagged_is_not_released_again(self):
        def git(tags, tag_commit, head):
            def run(cmd, **kwargs):
                if cmd[1] == "tag":
                    return Done(0, tags)
                return Done(0, (tag_commit if cmd[2].endswith("^{commit}") else head) + "\n")
            return run

        with mock.patch.object(release.subprocess, "run", git("v0.29.1\n", "aaa", "bbb")):
            self.assertTrue(release.tagged("0.29.1"), "tagged, and this tree is another commit")
        with mock.patch.object(release.subprocess, "run", git("v0.29.1\n", "aaa", "aaa")):
            self.assertFalse(release.tagged("0.29.1"), "the tagged commit itself may be built: tag first, build after")
        with mock.patch.object(release.subprocess, "run", return_value=Done(0, "")):
            self.assertFalse(release.tagged("0.30.0"))

        def failing(cmd, **kwargs):
            return Done(0, "v0.29.1\n") if cmd[1] == "tag" else Done(128, "", "fatal: bad revision")

        with mock.patch.object(release.subprocess, "run", failing):
            with self.assertRaises(SystemExit) as stop:
                release.tagged("0.29.1")
        self.assertIn("bad revision", str(stop.exception))
        # the list git gives for a pattern may hold more than the one asked for: only the exact tag counts
        with mock.patch.object(release.subprocess, "run", return_value=Done(0, "v0.29.10\nv0.29.1-rc\n")):
            self.assertFalse(release.tagged("0.29.1"))
        with mock.patch.object(release.subprocess, "run", return_value=Done(128, "", "fatal: not a git repository")):
            with self.assertRaises(SystemExit) as stop:
                release.tagged("0.29.1")
        self.assertIn("not a git repository", str(stop.exception))

        # said before anything is run or built, and by name
        with mock.patch.object(release, "dirty_files", return_value=[]), mock.patch.object(release, "tagged", return_value=True), \
                mock.patch.object(release.bl, "read_version", return_value="0.29.1"), \
                mock.patch.object(release.subprocess, "run", side_effect=AssertionError("nothing may run for a version that is out")):
            with self.assertRaises(SystemExit) as stop:
                quiet(release.main, [])
        self.assertIn("v0.29.1 is already tagged", str(stop.exception))
        self.assertIn("--allow-tagged", release.KNOWN_FLAGS)

    def test_sha256_is_the_files_own_digest(self):
        with tempfile.TemporaryDirectory() as tmp:
            blob = os.urandom(3 * (1 << 20) + 17)      # more than one read block
            path = write(os.path.join(tmp, "a.bin"), blob)
            self.assertEqual(release.sha256(path), hashlib.sha256(blob).hexdigest())
            self.assertEqual(release.sha256(write(os.path.join(tmp, "empty.bin"))), hashlib.sha256(b"").hexdigest())

    def test_main_refuses_an_unknown_flag_a_dirty_tree_failing_tests_and_a_failed_build(self):
        with self.assertRaises(SystemExit) as stop:
            quiet(release.main, ["--nonsense"])
        self.assertIn("unknown option(s): --nonsense", str(stop.exception))

        with mock.patch.object(release, "dirty_files", return_value=[" M src/x.js"]):
            with self.assertRaises(SystemExit) as stop:
                quiet(release.main, ["--skip-tests"])
        self.assertIn("not clean", str(stop.exception))
        self.assertIn("src/x.js", str(stop.exception))

        # a version with no dated CHANGELOG heading cannot be zipped: said before the suites and the builds, not after
        with mock.patch.object(release, "dirty_files", return_value=[]), mock.patch.object(release, "tagged", return_value=False), \
                mock.patch.object(release.bl, "read_version", return_value="99.0.0"), \
                mock.patch.object(release.subprocess, "run", side_effect=AssertionError("nothing may run before the date is known")):
            with self.assertRaises(SystemExit) as stop:
                quiet(release.main, [])
        self.assertIn("CHANGELOG.md has no '## 99.0.0", str(stop.exception))

        ran = []

        def failing(cmd, **kwargs):
            ran.append(os.path.basename(cmd[1]))
            return Done(1)

        # the release's date is not this test's business: answered, so the repo's own CHANGELOG is not read
        with mock.patch.object(release, "dirty_files", return_value=[]), mock.patch.object(release, "tagged", return_value=False), mock.patch.object(release.subprocess, "run", failing), \
                mock.patch.object(release, "release_stamp", return_value=(2026, 12, 19, 5, 1, 0)):
            with self.assertRaises(SystemExit) as stop:
                quiet(release.main, [])
            self.assertIn("tests failed", str(stop.exception))
            self.assertEqual(ran, ["run_tests.py"], "nothing is built from a tree whose tests fail")
            del ran[:]
            with self.assertRaises(SystemExit) as stop:
                quiet(release.main, ["--skip-tests"])
            self.assertIn("the release build failed", str(stop.exception))
            self.assertEqual(ran, ["build_loader.py"], "and the tests were skipped as asked")

    def test_main_builds_both_packages_and_zips_each_under_its_own_name_and_file_time(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = write(os.path.join(tmp, "dist", "ACEUIAppLoader.kspkg"), b"\0" * 2048)
            builds = []

            def built(cmd, **kwargs):
                builds.append(cmd[2:])
                return Done(0)

            def stamp(version, alternate=False):
                return (2026, 12, 19, 5, 1, 30 if alternate else 0)

            with mock.patch.object(release, "dirty_files", return_value=[" M x"]), \
                    mock.patch.object(release, "tagged", return_value=False), \
                    mock.patch.object(release.subprocess, "run", built), \
                    mock.patch.object(release.bl, "OUT", out), \
                    mock.patch.object(release.bl, "game_version", return_value="0.10.2+release.122"), \
                    mock.patch.object(release, "release_stamp", stamp):
                code, printed = quiet(release.main, ["--skip-tests", "--allow-dirty"])
            version = bl.read_version()
            normal = os.path.join(tmp, "dist", release.release_name(version, "0.10.2+release.122"))
            alternate = os.path.join(tmp, "dist", release.release_name(version, "0.10.2+release.122", alternate=True))

            self.assertEqual(code, 0)
            self.assertEqual(builds, [["--release", "--dups=auto"], ["--alternate", "--dups=auto"]], "the primary, then the alternate")
            self.assertTrue(os.path.isfile(normal) and os.path.isfile(alternate), printed)
            with zipfile.ZipFile(normal) as a, zipfile.ZipFile(alternate) as b:
                self.assertEqual(a.getinfo(release.ZIP_PACKAGE).date_time, stamp(version, False), "the normal zip carries the normal stamp")
                self.assertEqual(b.getinfo(release.ZIP_PACKAGE).date_time, stamp(version, True), "and the alternate its own")
                self.assertNotEqual(a.getinfo(release.ZIP_PACKAGE).date_time, b.getinfo(release.ZIP_PACKAGE).date_time)
            self.assertIn("sha256:  " + release.sha256(normal), printed)
            self.assertIn("sha256:  " + release.sha256(alternate), printed)
            self.assertIn("stamped: ", printed)


class PackToolTests(unittest.TestCase):
    def test_the_fingerprint_is_the_set_of_paths_and_targets_whatever_their_order_or_spelling(self):
        paths = ["uiresources/js/cohtml.js", "uiresources/hud.html", "uiresources/pad/00"]
        targets = ["uiresources/js/cohtml.js"]
        mark = pk.paths_fingerprint(paths, targets)

        self.assertRegex(mark, r"^[0-9a-f]{16}$")
        self.assertEqual(pk.paths_fingerprint(list(reversed(paths)), targets), mark, "order does not matter")
        self.assertEqual(pk.paths_fingerprint([p.replace("/", "\\").upper() for p in paths], targets), mark,
                         "nor does how a path is written: the game hashes the normalised path")
        self.assertNotEqual(pk.paths_fingerprint(paths + ["uiresources/new.js"], targets), mark, "another file set")
        self.assertNotEqual(pk.paths_fingerprint(paths, targets + ["uiresources/hud.html"]), mark, "another set of overrides")
        self.assertNotEqual(pk.paths_fingerprint(paths, []), pk.paths_fingerprint(paths + targets, []),
                            "a path among the files is not the same as none")

    def test_the_default_mods_folder_and_install_are_under_the_users_saved_games(self):
        copied = []
        real_copy = pk.shutil.copyfile

        def guarded(src, dst, *args, **kwargs):
            # a test must never write into the game's folder: whatever install() is given, it stays under the temp home
            if not os.path.abspath(dst).startswith(os.path.abspath(home) + os.sep):
                raise AssertionError("install() tried to write outside the test's folder: " + dst)
            copied.append(dst)
            return real_copy(src, dst, *args, **kwargs)

        with tempfile.TemporaryDirectory() as home, mock.patch.object(pk.shutil, "copyfile", guarded):
            with mock.patch.object(pk.os.path, "expanduser", return_value=home):
                mods = pk.default_mods_dir()
                self.assertEqual(mods, os.path.join(home, "Saved Games", "ACE", "mods"))
                built = write(os.path.join(home, "out", "thing.kspkg"), b"package bytes")
                _, printed = quiet(pk.install, built)
            dest = os.path.join(mods, "thing.kspkg")
            self.assertTrue(os.path.isfile(dest), "copied under the package's own name; the folder is made when missing")
            real = os.path.join(os.path.expanduser("~"), "Saved Games", "ACE", "mods", "thing.kspkg")
            self.assertFalse(os.path.exists(real), "and nothing went into this machine's real mods folder")
            with open(dest, "rb") as f:
                self.assertEqual(f.read(), b"package bytes")
            self.assertIn("installed " + dest, printed)

    def test_a_mods_version_is_the_version_file_beside_its_source_folder(self):
        with tempfile.TemporaryDirectory() as repo:
            src = os.path.join(repo, "mod")
            os.makedirs(src)
            self.assertEqual(pk.read_version(src), "unknown", "no VERSION file")
            write(os.path.join(repo, "VERSION"), b"1.4.2\n")
            self.assertEqual(pk.read_version(src), "1.4.2", "read and trimmed")
            self.assertEqual(pk.read_version(src + os.sep), "1.4.2", "a trailing separator on the folder changes nothing")


class Folder:
    """A mods folder whose packages are answered from a table: {file name: (table hashes, file hashes)}."""

    BASE = "content.kspkg"

    def __init__(self, tmp, base, packages):
        self.mods = os.path.join(tmp, "ACE", "mods")
        self.tables = {self.BASE: (list(base), list(base))}
        for name, hashes in packages.items():
            write(os.path.join(self.mods, name))
            self.tables[name] = (list(hashes), list(hashes))
        os.makedirs(os.path.join(self.mods, "uiresources"), exist_ok=True)     # a folder, not a package
        write(os.path.join(self.mods, "readme.txt"))                           # a file that is not one either

    def patches(self, module):
        sim = module.lookup_sim
        return [mock.patch.object(sim, "find_base_package", return_value=self.BASE),
                mock.patch.object(sim, "read_base_hashes", side_effect=lambda p: self.tables[os.path.basename(p)][0]),
                mock.patch.object(sim, "file_hashes", side_effect=lambda p: self.tables[os.path.basename(p)][1]),
                mock.patch.dict(os.environ, {"ACE_MODS_DIR": self.mods})]


HOST = pk.path_hash(bl.HOST_PATH)
PAGE = pk.path_hash(bl.PAGE_PATH)
STOCK = [pk.path_hash("uiresources/stock%d.png" % i) for i in range(40)]
BASE = [HOST, PAGE] + STOCK
LOADER_NAME = os.path.basename(bl.OUT)


def new_files(name, count=3):
    return [pk.path_hash("uiresources/%s/new%d.js" % (name, i)) for i in range(count)]


class PostUpdateSurveyTests(unittest.TestCase):
    def test_fingerprint_of_is_the_fingerprint_of_what_is_in_the_build_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            write(os.path.join(tmp, "uiresources", "js", "cohtml.js"), b"x")
            write(os.path.join(tmp, "uiresources", "hud.html"), b"y")
            files, dirs = pk.collect(tmp)
            targets = [bl.HOST_PATH]
            mark = post_update.fingerprint_of(tmp, targets)
            self.assertEqual(mark, pk.paths_fingerprint([rel for rel, _ in files] + list(dirs), targets))
            write(os.path.join(tmp, "uiresources", "extra.js"), b"z")
            self.assertNotEqual(post_update.fingerprint_of(tmp, targets), mark, "a file more is another package")

    def test_the_survey_counts_distinct_replaced_stock_files_per_installed_package(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Folder(tmp, BASE, {
                LOADER_NAME: [HOST] * 8 + [PAGE] * 8 + new_files("loader", 6),
                "Sounds.kspkg": [STOCK[3]] * 16 + new_files("sounds"),
                "Cars.kspkg": new_files("cars", 5),
            })
            with contextlib.ExitStack() as stack:
                for p in folder.patches(post_update):
                    stack.enter_context(p)
                names, counts = post_update.survey()
                again, same = post_update.survey(folder.mods)

            self.assertEqual(names, post_update.lookup_sim.scan_order([LOADER_NAME, "Sounds.kspkg", "Cars.kspkg"]),
                             "every package in the folder, in the game's load order; folders and other files are not packages")
            self.assertEqual((again, same), (names, counts), "the folder may be given, or found")
            self.assertEqual(counts["Cars.kspkg"], (0, 0), "a package of new paths replaces nothing")
            self.assertEqual(counts["Sounds.kspkg"][1], 1, "sixteen records of one file are one replaced file, not sixteen")
            self.assertEqual(counts[LOADER_NAME][1], 2, "the loader replaces two")
            # how many of them it KEPT is what repad.py acts on. It is the game's sort that decides, so the figures
            # are checked against the other replay of that sort in this repo (check_with.verdict), and pinned
            tables = {name: folder.tables[name][0] for name in names}
            other = cw.verdict(BASE, (LOADER_NAME, tables[LOADER_NAME], tables[LOADER_NAME]),
                               [(n, tables[n], tables[n]) for n in names if n != LOADER_NAME])
            self.assertEqual(counts[LOADER_NAME][0], sum(1 for _, winner in other["ways"] if winner == LOADER_NAME))
            self.assertEqual(counts["Sounds.kspkg"][0], sum(1 for _, winner in other["others"]["Sounds.kspkg"] if winner == "Sounds.kspkg"))
            self.assertEqual(counts, {LOADER_NAME: (1, 2), "Sounds.kspkg": (0, 1), "Cars.kspkg": (0, 0)},
                             "with these tables: the loader keeps its HUD page and loses cohtml.js to the game's own record, and the sound pack loses its file")

    def test_the_verdict_names_who_has_each_of_the_loaders_files_and_how_every_other_package_fares(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Folder(tmp, BASE, {
                LOADER_NAME: [HOST] * 8 + [PAGE] * 8 + new_files("loader", 6),
                "Sounds.kspkg": [STOCK[3]] * 16 + new_files("sounds"),
                "Cars.kspkg": new_files("cars", 5),
            })
            targets = [bl.HOST_PATH, bl.PAGE_PATH]
            with contextlib.ExitStack() as stack:
                for p in folder.patches(post_update):
                    stack.enter_context(p)
                names, rows = post_update.installed_verdict(targets)
                _, counts = post_update.survey()

            by_name = {row[0]: row for row in rows}
            self.assertEqual([row[0] for row in rows[:2]], [pk.normalize(t) for t in targets], "the loader's two files first")
            for target in targets:
                _, ours, winner = by_name[pk.normalize(target)]
                self.assertIn(winner, names + [cw.GAME], "one winner per file: a package in the folder, or the game's own copy")
                self.assertEqual(ours, winner == LOADER_NAME, "the flag says whether the winner is the loader")
            self.assertNotIn(LOADER_NAME, by_name, "the loader is reported by its files, not as a row of its own")
            self.assertEqual(by_name["Cars.kspkg"][1:], (None, "adds only new paths, nothing it could lose"))
            # pinned, not read back from the survey the verdict is built on (see the survey's own test for where the figures come from)
            self.assertEqual(by_name[pk.normalize(bl.HOST_PATH)][1:], (False, cw.GAME), "cohtml.js went to the game's own record")
            self.assertEqual(by_name[pk.normalize(bl.PAGE_PATH)][1:], (True, LOADER_NAME), "the HUD page is the loader's")
            self.assertEqual(by_name["Sounds.kspkg"][1:], (False, "0 of 1 override(s) still resolve to it"), "a package that lost its file is marked as not whole")
            self.assertEqual(counts["Sounds.kspkg"], (0, 1))


class BuildLoaderDupsTests(unittest.TestCase):
    def test_a_release_is_planned_against_an_empty_folder_that_the_caller_cleans_up(self):
        stack = []
        folder = bl.release_mods_dir(stack)
        try:
            self.assertTrue(os.path.isdir(folder))
            self.assertEqual(os.listdir(folder), [], "no package of this machine's in it")
            self.assertEqual(stack, [folder], "handed to the caller's list of things to remove")
        finally:
            os.rmdir(folder)

    def test_the_recorded_duplicate_count_is_only_taken_for_the_file_set_it_was_measured_on(self):
        with tempfile.TemporaryDirectory() as tmp:
            build = os.path.join(tmp, "build")
            write(os.path.join(build, "uiresources", "js", "cohtml.js"), b"x")
            write(os.path.join(build, "uiresources", "hud.html"), b"y")
            targets = [bl.HOST_PATH, bl.PAGE_PATH]
            mark = post_update.fingerprint_of(build, targets)
            book = os.path.join(tmp, "dups.json")

            with mock.patch.object(bl, "DUPS_FILE", book):
                with self.assertRaises(SystemExit) as stop:
                    bl.recorded_dups(build, targets)
                self.assertIn("tune_dups.py --write", str(stop.exception), "no file: says how to measure")

                with open(book, "w", encoding="utf-8") as f:
                    json.dump({"release": {"fingerprint": mark, "dups": 96, "scenarios": 200, "unseen": 199},
                               "alternate": {"fingerprint": "0000000000000000", "dups": 32, "scenarios": 200}}, f)

                with self.assertRaises(SystemExit) as stop:
                    bl.recorded_dups(build, targets)
                self.assertIn("no 'machine' measurement", str(stop.exception))
                self.assertNotIn("--release", str(stop.exception), "the command to run is this mode's")

                with self.assertRaises(SystemExit) as stop:
                    bl.recorded_dups(build, targets, alternate=True)
                self.assertIn("measured for a different package", str(stop.exception))
                self.assertIn("tune_dups.py --alternate --write", str(stop.exception))

                count, printed = quiet(bl.recorded_dups, build, targets, release=True)
                self.assertEqual(count, 96)
                self.assertIsInstance(count, int)
                self.assertIn("96 per override, measured for a stock install (199/200 unseen package sets)", printed)


    def test_a_recorded_padding_is_taken_for_the_normal_release_alone_and_only_on_the_game_it_was_measured_on(self):
        with tempfile.TemporaryDirectory() as tmp:
            book = os.path.join(tmp, "dups.json")
            entry = {"fingerprint": "f", "dups": 96, "scenarios": 200, "layout": {"salt": 0, "pad": 89}, "sturdy": {"game": "0.10.2+release.122"}}

            def put(release, alternate=None, machine=None):
                with open(book, "w", encoding="utf-8") as f:
                    json.dump({k: v for k, v in (("release", release), ("alternate", alternate), ("machine", machine)) if v is not None}, f)

            with mock.patch.object(bl, "DUPS_FILE", book):
                self.assertIsNone(bl.recorded_layout(release=True, game="0.10.2+release.122"), "no file: the search, as always")

                put(entry, alternate=dict(entry), machine=dict(entry))
                got, printed = quiet(bl.recorded_layout, release=True, game="0.10.2+release.122")
                self.assertEqual(got, (0, 89), "folder and count, for the packer")
                self.assertIn("folder 0, count 89, chosen by measurement", printed)
                self.assertIsNone(bl.recorded_layout(release=False, game="0.10.2+release.122"), "a machine build plans against this machine's packages")
                self.assertIsNone(bl.recorded_layout(release=True, alternate=True, game="0.10.2+release.122"), "the alternate package is not measured this way")

                got, printed = quiet(bl.recorded_layout, release=True, game="0.11.0+release.130")
                self.assertIsNone(got, "measured on another game: how sturdy it is there is not known")
                self.assertIn("was measured on game 0.10.2+release.122, this is 0.11.0+release.130", printed)
                self.assertIn("sturdy_layout.py --write", printed)

                for broken in ({"salt": 0}, {"salt": "0", "pad": 89}, {"salt": 0, "pad": 8.5}, [0, 89], "0/89", None):
                    put(dict(entry, layout=broken))
                    self.assertIsNone(bl.recorded_layout(release=True, game="0.10.2+release.122"), "not a padding: %r" % (broken,))
                without = {k: v for k, v in entry.items() if k != "layout"}
                put(without)
                self.assertIsNone(bl.recorded_layout(release=True, game="0.10.2+release.122"), "a measurement that names none")
                put(dict(entry, sturdy=None))
                self.assertIsNone(quiet(bl.recorded_layout, release=True, game="0.10.2+release.122")[0], "one that does not say what game it was measured on")


class InstallAppListTests(unittest.TestCase):
    def test_the_list_says_which_apps_are_whole_and_which_have_only_a_folder_or_only_a_marker(self):
        with tempfile.TemporaryDirectory() as tmp:
            mods = os.path.join(tmp, "ACE", "mods")
            root = install_app.apps_root_dir(mods)

            self.assertEqual(install_app.folder_names(mods), [], "no apps folder yet")
            _, printed = quiet(install_app.list_apps, mods)
            self.assertEqual(printed.strip(), "no apps installed")

            write(os.path.join(root, "whole", install_app.APP_FILE), json.dumps({"version": "1.2.3"}).encode())
            write(os.path.join(root, "folderonly", "x.js"))
            write(os.path.join(root, "loose-file.txt"))
            install_app.write_marker("whole", mods)
            install_app.write_marker("markeronly", mods)
            self.assertEqual(install_app.folder_names(mods), ["folderonly", "whole"], "folders only, sorted")

            legacy = install_app.legacy_root_dirs(mods)
            self.assertEqual(legacy, [os.path.join(mods, sub) for sub, _ in install_app.LEGACY_LAYOUTS])
            os.makedirs(os.path.join(legacy[0], "oldapp"))
            write(os.path.join(root, install_app.LEGACY_MANIFEST), b"{}")

            _, printed = quiet(install_app.list_apps, mods)
            lines = printed.splitlines()
            self.assertIn("whole 1.2.3 ok", lines)
            self.assertIn("folderonly ? FOLDER ONLY (no marker, the game will not list it)", lines)
            self.assertIn("markeronly ? MARKER ONLY (folder missing, loader will skip it)", lines)
            self.assertNotIn("no apps installed", printed)
            self.assertIn("note: 1 app(s) still at an older path (oldapp);", printed)
            self.assertIn("the loader ignores " + legacy[0], printed)
            self.assertIn("note: stale %s present" % install_app.LEGACY_MANIFEST, printed)

    def test_the_legacy_roots_default_to_this_machines_mods_folder(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"ACE_MODS_DIR": tmp}):
            self.assertEqual(install_app.legacy_root_dirs(), [os.path.join(tmp, sub) for sub, _ in install_app.LEGACY_LAYOUTS])


class NewestLogTests(unittest.TestCase):
    def test_the_newest_log_is_the_one_written_last_whatever_its_name(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(check_ingame_log, "LOG_DIR", tmp):
            self.assertIsNone(check_ingame_log.newest_log(), "no log yet")
            old = write(os.path.join(tmp, "log-991231-235959.txt"))
            new = write(os.path.join(tmp, "log-000101-000000.txt"))
            write(os.path.join(tmp, "crash-zzz.txt"))
            os.utime(old, (1000, 1000))
            os.utime(new, (2000, 2000))
            self.assertEqual(check_ingame_log.newest_log(), new, "by the time it was written, not by its name; only the game's logs")


class CheckWithReadingTests(unittest.TestCase):
    def test_a_release_zip_is_unpacked_to_scratch_and_a_package_is_used_where_it_is(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = write(os.path.join(tmp, "Other.kspkg"), b"abc")
            self.assertEqual(cw.as_package(package, tmp), package, "a package is read where it is")
            blob = os.urandom((1 << 20) + 5)
            archive = os.path.join(tmp, "ACEUIAppLoader-9.9.9-game.zip")
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr(cw.ZIP_MEMBER, blob)
                z.writestr("mods/uiresources/ACEUIAppLoader/PUT APPS HERE.txt", "note")
            scratch = os.path.join(tmp, "scratch")
            out = cw.as_package(archive, scratch)
            self.assertEqual(out, os.path.join(scratch, "ACEUIAppLoader-9.9.9-game", cw.LOADER_NAME),
                             "under the package's own name, in a folder named after the zip")
            with open(out, "rb") as f:
                self.assertEqual(f.read(), blob)
            self.assertEqual(os.listdir(os.path.dirname(out)), [cw.LOADER_NAME], "only the package is taken out")

    def test_a_package_is_read_as_its_name_its_table_and_its_files(self):
        class Entry:
            def __init__(self, value):
                self.hash = value

        with mock.patch.object(cw.kspkg, "read_entries", return_value={"uiresources\\hud.html": Entry(PAGE), "uiresources\\a.js": Entry(7)}):
            self.assertEqual(cw.paths_by_hash("x.kspkg"), {PAGE: "uiresources\\hud.html", 7: "uiresources\\a.js"})
        with mock.patch.object(cw.lookup_sim, "read_base_hashes", return_value=[1, 1, 2]), \
                mock.patch.object(cw.lookup_sim, "file_hashes", return_value=[1, 2]):
            self.assertEqual(cw.read(os.path.join("somewhere", "Other.kspkg")), ("Other.kspkg", [1, 1, 2], [1, 2]))
            self.assertEqual(cw.read("x.kspkg", "loader.zip")[0], "loader.zip", "a name may be given: the zip it came from")


class HeadlessKillTests(unittest.TestCase):
    def test_a_browser_out_of_time_is_killed_and_its_output_read_with_a_limit(self):
        killed = []

        class Proc:
            pid = 4242

            def __init__(self, hangs):
                self.hangs = hangs
                self.timeouts = []

            def communicate(self, timeout=None):
                self.timeouts.append(timeout)
                if self.hangs:
                    raise subprocess.TimeoutExpired("browser", timeout)
                return "<html>partial</html>", "warnings"

        with mock.patch.object(headless, "kill_tree", side_effect=killed.append):
            good = Proc(False)
            self.assertEqual(headless.kill_and_collect(good), ("<html>partial</html>", "warnings"), "what it had written is still read")
            self.assertEqual(good.timeouts, [headless.KILL_COLLECT_S], "and the read itself may not hang the run")
            self.assertEqual(headless.kill_and_collect(Proc(True)), ("", ""), "a pipe held by a helper that got away is given up on")
        self.assertEqual(killed, [4242, 4242], "the whole tree is killed first, both times")


class ReleaseAppMainTests(unittest.TestCase):
    def make_app(self, tmp):
        repo = os.path.join(tmp, "ACEMyApp")
        app = os.path.join(repo, "myapp")
        write(os.path.join(app, "app.json"), json.dumps({"version": "1.2.3", "title": "My App", "scripts": ["myapp.js"]}).encode())
        write(os.path.join(app, "myapp.js"), b"// js")
        return repo, app

    def test_usage_errors_and_a_missing_folder_stop_before_anything_runs(self):
        with mock.patch.object(release_app.subprocess, "run", side_effect=AssertionError("nothing may run")):
            for argv, said in (([], "give one app folder"), (["a", "b"], "give one app folder"),
                               (["--nonsense", "a"], "unknown option(s): --nonsense")):
                with self.assertRaises(SystemExit) as stop:
                    quiet(release_app.main, argv)
                self.assertIn(said, str(stop.exception))
            with self.assertRaises(SystemExit) as stop:
                quiet(release_app.main, [os.path.join(tempfile.gettempdir(), "no-such-app-folder-xyz")])
            self.assertIn("no such app folder", str(stop.exception))

    def test_a_dirty_tree_or_failing_tests_stop_the_release_and_a_clean_one_is_zipped(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo, app = self.make_app(tmp)
            os.makedirs(os.path.join(repo, "tests"))
            calls = []

            def run(answers):
                def fake(cmd, **kwargs):
                    calls.append((cmd[0] if cmd[0] == "git" else "tests", kwargs.get("cwd")))
                    return answers["git" if cmd[0] == "git" else "tests"]
                return fake

            with mock.patch.object(release_app.subprocess, "run", run({"git": Done(0, " M myapp/myapp.js\n")})):
                with self.assertRaises(SystemExit) as stop:
                    quiet(release_app.main, [app])
                self.assertIn("not clean", str(stop.exception))

            with mock.patch.object(release_app.subprocess, "run", run({"git": Done(0, ""), "tests": Done(1)})):
                with self.assertRaises(SystemExit) as stop:
                    quiet(release_app.main, [app])
                self.assertIn("tests failed", str(stop.exception))
            self.assertFalse(os.path.isdir(os.path.join(repo, "dist")), "nothing was zipped either time")

            del calls[:]
            with mock.patch.object(release_app.subprocess, "run", run({"git": Done(0, " M x\n"), "tests": Done(0)})):
                code, printed = quiet(release_app.main, [app, "--allow-dirty"])
            dest = os.path.join(repo, "dist", release_app.release_name(repo, "1.2.3"))
            self.assertEqual(code, 0)
            self.assertEqual(calls, [("git", repo), ("tests", repo)], "git is asked and the app's suite runs, both in the app's repo")
            self.assertTrue(os.path.isfile(dest))
            self.assertIn("sha256:  " + release.sha256(dest), printed)
            with zipfile.ZipFile(dest) as z:
                self.assertIn("Video/ACEUIAppLoader-myapp.settingspreset", z.namelist())

            del calls[:]
            with mock.patch.object(release_app.subprocess, "run", run({"git": Done(128, "", "not a repository")})):
                code, _ = quiet(release_app.main, [app, "--skip-tests"])
            self.assertEqual(code, 0, "a folder that is not a git checkout is released as it is")
            self.assertEqual(calls, [("git", repo)], "and --skip-tests skips the suite")

            # git failing is not a dirty tree, whatever it printed on the way
            with mock.patch.object(release_app.subprocess, "run", run({"git": Done(128, "?? something\n", "not a repository")})):
                code, _ = quiet(release_app.main, [app, "--skip-tests"])
            self.assertEqual(code, 0, "output from a git that failed does not count as changes")


class RepadMainTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.registry = os.path.join(self.tmp.name, "repad.json")
        with open(self.registry, "w", encoding="utf-8") as f:
            json.dump({"A.kspkg": {"repo": self.tmp.name, "command": ["build", "a"]},
                       "B.kspkg": {"repo": self.tmp.name, "command": ["build", "b"]}}, f)

    def run_main(self, surveys, argv=(), rebuild=True):
        """main() with the folder survey answering from `surveys` in turn and rebuilds recorded, not run."""
        rebuilt = []
        answers = list(surveys)

        def survey():
            counts = answers.pop(0) if len(answers) > 1 else answers[0]
            return list(counts), counts

        def fake_rebuild(name, entry, dry_run):
            rebuilt.append((name, tuple(entry["command"]), dry_run))
            return rebuild

        with mock.patch.object(repad.post_update, "survey", survey), mock.patch.object(repad, "rebuild", fake_rebuild):
            code, printed = quiet(repad.main, ["--registry=" + self.registry] + list(argv))
        return code, printed, rebuilt

    def test_bad_options_are_refused(self):
        with self.assertRaises(SystemExit) as stop:
            quiet(repad.main, ["--nonsense"])
        self.assertIn("unknown option(s): --nonsense", str(stop.exception))
        with self.assertRaises(SystemExit) as stop:
            quiet(repad.main, ["--passes=many"])
        self.assertIn("--passes takes a whole number", str(stop.exception))

    def test_nothing_lost_means_nothing_rebuilt(self):
        code, printed, rebuilt = self.run_main([{"A.kspkg": (2, 2), "B.kspkg": (0, 0)}])
        self.assertEqual((code, rebuilt), (0, []))
        self.assertIn("Nothing to repad.", printed)
        self.assertIn("nothing to lose", printed)
        self.assertNotIn("<- LOST", printed)

    def test_a_package_that_lost_is_rebuilt_and_the_folder_checked_again(self):
        code, printed, rebuilt = self.run_main([{"A.kspkg": (1, 2), "B.kspkg": (1, 1)}, {"A.kspkg": (2, 2), "B.kspkg": (1, 1)}])
        self.assertEqual(code, 0)
        self.assertEqual(rebuilt, [("A.kspkg", ("build", "a"), False)], "only the one that lost")
        self.assertIn("<- LOST", printed)
        self.assertIn("Every override in the folder resolves to the package that means it.", printed)

    def test_all_rebuilds_every_registered_package_and_a_dry_run_rebuilds_nothing_for_real(self):
        code, printed, rebuilt = self.run_main([{"A.kspkg": (2, 2), "B.kspkg": (1, 1)}], ["--all", "--dry-run"])
        self.assertEqual(code, 0)
        self.assertEqual(rebuilt, [("A.kspkg", ("build", "a"), True), ("B.kspkg", ("build", "b"), True)])
        self.assertIn("dry run", printed)

    def test_a_lost_package_nobody_registered_stops_it_and_so_does_a_failed_rebuild(self):
        with self.assertRaises(SystemExit) as stop:
            self.run_main([{"Stranger.kspkg": (0, 1), "A.kspkg": (2, 2)}])
        self.assertIn("not in the registry", str(stop.exception))
        self.assertIn("Stranger.kspkg", str(stop.exception))

        code, _, rebuilt = self.run_main([{"A.kspkg": (1, 2)}], rebuild=False)
        self.assertEqual((code, len(rebuilt)), (1, 1), "the first failed rebuild ends it")

    def test_it_gives_up_when_a_pass_changes_nothing_when_a_stranger_loses_or_when_the_passes_run_out(self):
        lost = {"A.kspkg": (1, 2), "B.kspkg": (1, 1)}
        code, printed, rebuilt = self.run_main([lost])
        self.assertEqual(code, 1)
        self.assertEqual(len(rebuilt), 2, "tried twice, then stopped: the second pass was no better than the first")
        self.assertIn("No better than the last pass: A.kspkg still lose.", printed)

        code, printed, _ = self.run_main([lost, {"A.kspkg": (2, 2), "Stranger.kspkg": (0, 1)}])
        self.assertEqual(code, 1)
        self.assertIn("Stranger.kspkg lost and cannot be rebuilt from here (not registered).", printed)

        swap = [{"A.kspkg": (1, 2), "B.kspkg": (1, 1)}, {"A.kspkg": (2, 2), "B.kspkg": (0, 1)}, {"A.kspkg": (1, 2), "B.kspkg": (1, 1)}]
        code, printed, rebuilt = self.run_main(swap, ["--passes=2"])
        self.assertEqual(code, 1)
        self.assertEqual([r[0] for r in rebuilt], ["A.kspkg", "B.kspkg"], "each pass rebuilds what lost in the one before")
        self.assertIn("Still losing after 2 pass(es): A.kspkg", printed)


class LoaderVersionTests(unittest.TestCase):
    BOOT = ("/* ACEUIAppLoader 0.29.1 -- the library, loaded by our copy of hud.html.\n   Does nothing ... */\n(function () {\n"
            "    const there = window.ACEUIAppLoader;\n\n"
            'ACEUIAppLoader.builtFor = "0.10.2+release.122";\n\n/* which way in this copy is */\nACEUIAppLoader.via = "page";\n\n'
            "ACEUIAppLoader.records = 96;\n}());\n")

    def test_the_bootstrap_text_gives_the_version_the_game_build_and_the_record_count(self):
        self.assertEqual(loader_version.identify_text(self.BOOT), {"version": "0.29.1", "game": "0.10.2+release.122", "records": 96})
        self.assertEqual(loader_version.identify_text("/* ACEUIAppLoader 0.24.0 -- the library\n(function () {\n}());\n"),
                         {"version": "0.24.0", "game": None, "records": None}, "a build with no stamps still says its version")
        self.assertEqual(loader_version.identify_text(self.BOOT.replace("0.29.1", "10.2.31"))["version"], "10.2.31")
        twice = self.BOOT + 'ACEUIAppLoader.builtFor = "0.11.0+release.9";\nACEUIAppLoader.records = 32;\n'
        self.assertEqual(loader_version.identify_text(twice)["game"], "0.11.0+release.9", "the last stamp is the one in force")
        self.assertEqual(loader_version.identify_text(twice)["records"], 32)
        text = 'const x = "ACEUIAppLoader.records = 5;";  ACEUIAppLoader.builtFor = "nope";\n'
        self.assertEqual(loader_version.identify_text("/* ACEUIAppLoader 1.0.0 -- x\n" + text), {"version": "1.0.0", "game": None, "records": None},
                         "only a stamp on a line of its own counts")

    def test_anything_else_is_not_a_loader(self):
        for text in ("", " " + self.BOOT, "\ufeff" + self.BOOT, "// ACEUIAppLoader 0.29.1 -- x", "/* ACEUIAppLoader 0.29 -- x",
                     "/* ACEUIAppLoader v0.29.1 -- x", "/* Paddock EVO: caricatore delle app\nwindow.ACEUIAppLoader = L;",
                     "(function () {\n/* ACEUIAppLoader 0.29.1 -- later in the file */"):
            self.assertIsNone(loader_version.identify_text(text), repr(text[:40]))

    def test_a_package_or_a_release_zip_is_read_through_its_bootstrap_file(self):
        asked = []

        def extract(package, path):
            asked.append((os.path.basename(package), path))
            if os.path.basename(package) == "Other.kspkg":
                raise FileNotFoundError(path)
            if os.path.basename(package) == "Empty.kspkg":
                return b""
            return self.BOOT.encode("utf-8")

        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(loader_version.kspkg, "extract", extract):
            package = write(os.path.join(tmp, "ACEUIAppLoader.kspkg"), b"x")
            self.assertEqual(loader_version.identify(package)["version"], "0.29.1")
            self.assertEqual(asked[-1], ("ACEUIAppLoader.kspkg", bl.BOOT_PATH), "the one file, by the path the build writes it to")
            archive = os.path.join(tmp, "ACEUIAppLoader-0.29.1-game.zip")
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr(cw.ZIP_MEMBER, b"package bytes")
            self.assertEqual(loader_version.identify(archive), {"version": "0.29.1", "game": "0.10.2+release.122", "records": 96})
            self.assertEqual(asked[-1][0], cw.LOADER_NAME, "the package inside the zip")
            self.assertIsNone(loader_version.identify(write(os.path.join(tmp, "Other.kspkg"))), "a package without the file")
            stranger = os.path.join(tmp, "SomeMod-1.0.zip")
            with zipfile.ZipFile(stranger, "w") as z:
                z.writestr("readme.txt", "not a loader")
            self.assertIsNone(loader_version.identify(stranger), "a zip with no loader package in it")
            self.assertIsNone(loader_version.identify(write(os.path.join(tmp, "broken.zip"), b"not a zip")), "a file that is not a zip at all")
            code, printed = quiet(loader_version.main, [stranger])
            self.assertEqual(code, 1)
            self.assertIn("is not a loader package", printed, "said in a line, not in a traceback")
            self.assertIsNone(loader_version.identify(write(os.path.join(tmp, "Empty.kspkg"))), "or with nothing in it")

    def test_a_real_package_is_read_with_the_real_package_reader(self):
        """The other cases answer for the package reader; this one packs a small tree and reads it back."""
        with tempfile.TemporaryDirectory() as tmp:
            source = os.path.join(tmp, "build")
            write(os.path.join(source, *bl.BOOT_PATH.split("/")), self.BOOT.encode("utf-8"))
            write(os.path.join(source, "uiresources", "other.js"), b"// not the bootstrap")
            package = os.path.join(tmp, "out", "ACEUIAppLoader.kspkg")
            os.makedirs(os.path.dirname(package))
            quiet(pk.pack, source, package, pad=False)
            self.assertEqual(loader_version.identify(package), {"version": "0.29.1", "game": "0.10.2+release.122", "records": 96})
            archive = os.path.join(tmp, "ACEUIAppLoader-0.29.1-game.zip")
            with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
                z.write(package, cw.ZIP_MEMBER)
            self.assertEqual(loader_version.identify(archive)["version"], "0.29.1", "and out of a release zip")

            plain = os.path.join(tmp, "plain")
            write(os.path.join(plain, "uiresources", "other.js"), b"// a mod with no bootstrap of the loader's")
            other = os.path.join(tmp, "out", "Other.kspkg")
            quiet(pk.pack, plain, other, pad=False)
            self.assertIsNone(loader_version.identify(other))

    def test_the_command_says_which_loader_or_why_not(self):
        found = {"version": "0.29.1", "game": "0.10.2+release.122", "records": 96}
        self.assertEqual(loader_version.describe(found), "ACE UI App Loader 0.29.1, for game 0.10.2+release.122, 96 table record(s) per replaced file")
        self.assertEqual(loader_version.describe({"version": "0.24.0", "game": None, "records": None}),
                         "ACE UI App Loader 0.24.0, for game (not stamped), an unstated number of table record(s) per replaced file")

        for argv in (["a", "b"], ["--help"]):
            code, printed = quiet(loader_version.main, argv)
            self.assertEqual(code, 1)
            self.assertIn("Usage:", printed)
        with tempfile.TemporaryDirectory() as tmp:
            code, printed = quiet(loader_version.main, [os.path.join(tmp, "none.kspkg")])
            self.assertEqual((code, printed.split(":")[0]), (1, "not found"))
            package = write(os.path.join(tmp, "ACEUIAppLoader.kspkg"), b"x")
            with mock.patch.object(loader_version, "identify", return_value=None):
                code, printed = quiet(loader_version.main, [package])
            self.assertEqual(code, 1)
            self.assertIn("is not a loader package", printed)
            with mock.patch.object(loader_version, "identify", return_value=found) as identify, \
                    mock.patch.dict(os.environ, {"ACE_MODS_DIR": tmp}):
                code, printed = quiet(loader_version.main, [])
            self.assertEqual((code, printed.strip()), (0, loader_version.describe(found)))
            identify.assert_called_once_with(package)


class RunTestsTests(unittest.TestCase):
    def test_the_suites_are_the_library_then_every_app_folder_that_has_tests(self):
        with tempfile.TemporaryDirectory() as apps:
            os.makedirs(os.path.join(apps, "zeta", "tests"))
            os.makedirs(os.path.join(apps, "alpha", "tests"))
            os.makedirs(os.path.join(apps, "notests"))
            write(os.path.join(apps, "afile.txt"))
            with mock.patch.object(run_tests, "APPS_DIR", apps):
                self.assertEqual(run_tests.suites(), [(run_tests.LIB, run_tests._repos.REPO),
                                                      ("alpha", os.path.join(apps, "alpha")), ("zeta", os.path.join(apps, "zeta"))])
        with mock.patch.object(run_tests, "APPS_DIR", os.path.join(tempfile.gettempdir(), "no-such-apps-folder-xyz")):
            self.assertEqual(run_tests.suites(), [(run_tests.LIB, run_tests._repos.REPO)], "no apps folder: the library alone")

    def test_a_suite_passes_when_its_unittest_run_exits_zero(self):
        seen = []

        def fake(cmd, **kwargs):
            seen.append((cmd[1:], kwargs.get("cwd")))
            return Done(0 if kwargs.get("cwd") == "good" else 1)

        with mock.patch.object(run_tests.subprocess, "run", fake):
            ok, printed = quiet(run_tests.run, "lib", "good")
            bad, _ = quiet(run_tests.run, "lib", "bad")
        self.assertEqual((ok, bad), (True, False))
        self.assertEqual(seen[0], (["-m", "unittest", "discover", "-s", "tests", "-v"], "good"), "discovery, in the suite's own folder")
        self.assertIn("=== lib (good) ===", printed)


if __name__ == "__main__":
    unittest.main()
