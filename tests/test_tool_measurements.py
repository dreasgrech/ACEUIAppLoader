"""The measuring tools and the one-off git tool, which no test called (function coverage measured 2026-12-19).

tune_dups.py and validate_override.py need the installed game and take minutes to hours on
real data; absorb_app.py rewrites git history. Here the game's packages are tables in memory,
the populations are a handful of sets, and git is a fake that answers from a script.
"""
import contextlib
import hashlib
import io
import json
import os
import random
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import absorb_app  # noqa: E402
import build_loader as bl  # noqa: E402
import pack_kspkg as pk  # noqa: E402
import post_update  # noqa: E402
import tune_dups as td  # noqa: E402
import validate_override as vo  # noqa: E402


class Done:
    def __init__(self, returncode=0, stdout="", stderr=""):
        self.returncode = returncode
        self.stdout = stdout
        self.stderr = stderr


def quiet(fn, *args, **kwargs):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        result = fn(*args, **kwargs)
    return result, out.getvalue()


def write(path, data=b""):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)
    return path


HOST = pk.path_hash(bl.HOST_PATH)
PAGE = pk.path_hash(bl.PAGE_PATH)
BASE = sorted([HOST, PAGE] + [pk.path_hash("uiresources/stock%d.png" % i) for i in range(60)])


class TuneDupsTests(unittest.TestCase):
    def test_a_population_is_the_same_every_time_and_shaped_like_real_folders(self):
        installed = [("Mine.kspkg", [1, 2, 3])]
        sets = td.population(installed, 12)

        self.assertEqual(sets, td.population(installed, 12), "seeded: a measurement can be taken again on the same folders")
        self.assertNotEqual(sets, td.population(installed, 12, seed=1), "another seed, other folders")
        self.assertEqual(len(sets), 12)
        with_mine = 0
        for others in sets:
            synthetic = [o for o in others if o[0] != "Mine.kspkg"]
            with_mine += len(others) - len(synthetic)
            self.assertTrue(1 <= len(synthetic) <= 6)
            for name, hashes in synthetic:
                self.assertTrue(name.endswith(".kspkg"))
                self.assertTrue(250 <= len(hashes) < 1200, "sized like the car mods measured")
        self.assertTrue(0 < with_mine < 12, "what is installed here is in some of the sets, not all and not none")
        self.assertTrue(all(o[0] != "Mine.kspkg" for s in td.population([], 5) for o in s))

    def test_the_hashes_scored_are_the_files_the_padding_and_one_extra_record_per_duplicate(self):
        paths = ["uiresources/js/cohtml.js", "uiresources/hud.html", "uiresources/x.js"]
        targets = ["uiresources/js/cohtml.js", "uiresources/hud.html"]
        pads = ["uiresources/pad/00", "uiresources/pad/01"]
        plain = td.candidate_hashes(paths, targets, 1, pads)
        many = td.candidate_hashes(paths, targets, 8, pads)

        self.assertEqual(plain, [pk.path_hash(p) for p in paths + pads], "one record each, no duplicates")
        self.assertEqual(len(many), len(plain) + 7 * len(targets))
        self.assertEqual(many.count(HOST), 8)
        self.assertEqual(many.count(PAGE), 8)
        self.assertEqual(many.count(pk.path_hash("uiresources/x.js")), 1, "only the overrides are repeated")

    def test_a_set_is_won_when_the_overrides_resolve_to_this_package_any_of_them_or_all(self):
        new = [pk.path_hash("uiresources/brand/new%d.js" % i) for i in range(2)]     # not in the game: nobody to lose to
        others = [[("Zcar.kspkg", [pk.path_hash("content/cars/z/%d" % i) for i in range(30)])], []]
        ours = new + [pk.path_hash("uiresources/pad/00")]

        wins, per = td.score(BASE, ours, new, others, "Mine.kspkg")
        self.assertEqual((wins, per), (2, [2, 2]), "a path only this package has resolves to it in every set")

        wins, per = td.score(BASE, [new[0]], new, others, "Mine.kspkg")
        self.assertEqual((wins, per), (2, [2, 0]), "one of two is enough when either will do")
        wins, per = td.score(BASE, [new[0]], new, others, "Mine.kspkg", require="all")
        self.assertEqual((wins, per), (0, [2, 0]), "and not when the package needs both")

        wins, per = td.score(BASE, [], new, others, "Mine.kspkg")
        self.assertEqual((wins, per), (0, [0, 0]), "a package without the files wins nothing")
        self.assertEqual(td.score(BASE, ours, new, [], "Mine.kspkg"), (0, [0, 0]), "no sets, no wins")

        # against the game's own records it is the sort's business who wins; what is pinned is that this
        # replay of the sort gives what it gave when the test was written (computed 2026-12-20, 62 base records)
        self.assertEqual(td.score(BASE, [HOST] * 16 + [PAGE] * 16, [HOST, PAGE], others, "Mine.kspkg"), (1, [1, 0]))
        self.assertEqual(td.score(BASE, [HOST] * 16 + [PAGE] * 16, [HOST, PAGE], others, "Mine.kspkg", require="all"), (0, [1, 0]),
                         "one of two files in one set: a win when either will do, none when both are needed")

    def test_the_real_build_must_write_exactly_the_records_that_were_scored(self):
        packed = []
        original = sys.stdout

        def pack(build_dir, out, **kwargs):
            packed.append((build_dir, os.path.basename(out), kwargs))
            print("noise the tuning does not want on screen")

        with mock.patch.object(td.pk, "pack", pack), mock.patch.object(td.lookup_sim, "read_base_hashes", return_value=[3, 1, 2]):
            _, printed = quiet(td.confirm_against_a_real_build, "build", ["t"], 8, [1, 2, 3], "game", "mods")
            self.assertIn("confirmed against a real build: 3 records, identical hash set", printed)
            self.assertNotIn("noise", printed, "the packer's own output is kept off the screen")
            self.assertEqual(packed[0][0:2], ("build", os.path.basename(bl.OUT)), "packed under the name the game will load it by")
            self.assertEqual(packed[0][2], {"game_dir": "game", "mods_dir": "mods", "dups": 8, "dup_targets": ["t"]})
            with self.assertRaises(SystemExit) as stop:
                quiet(td.confirm_against_a_real_build, "build", ["t"], 8, [1, 2, 3, 3], "game", "mods")
            self.assertIn("not planning the same package", str(stop.exception))
        self.assertIs(sys.stdout, original)

        # the packer itself failing: the screen it was taken from must be given back all the same
        def broken(build_dir, out, **kwargs):
            print("half a line")
            raise RuntimeError("the packer fell over")

        seen = io.StringIO()
        with mock.patch.object(td.pk, "pack", broken), contextlib.redirect_stdout(seen):
            mine = sys.stdout
            with self.assertRaises(RuntimeError):
                td.confirm_against_a_real_build("build", ["t"], 8, [1], "game", "mods")
            self.assertIs(sys.stdout, mine, "stdout is put back when the packer throws")
        self.assertEqual(seen.getvalue(), "", "and what the packer had printed stayed off the screen")

    def test_the_stream_populations_are_three_slices_one_after_another_of_the_validation_stream(self):
        drawn = []

        def scenario(rng, real):
            drawn.append((rng.random(), real))
            return len(drawn)

        with mock.patch.object(vo, "load_real_car_mods", return_value=["real"]), mock.patch.object(vo, "scenario", scenario):
            a, b, c = td.stream_populations(4)
        self.assertEqual((a, b, c), ([1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]), "rows 0 to 3N-1, in order")
        expected = random.Random(vo.SEED)
        self.assertEqual([d[0] for d in drawn], [expected.random() for _ in range(12)], "from the validation's own seed")
        self.assertTrue(all(d[1] == ["real"] for d in drawn), "with the real car mods on disk")

    def tune(self, build, **kwargs):
        """tune() with the game answered from a table, the padding search skipped and no real build."""
        self.scratch_seen = []

        def plan(files, dirs, game_dir, mods_dir, package_name, dups=1, dup_targets=()):
            self.scratch_seen.append((os.path.isdir(mods_dir), sorted(os.listdir(mods_dir)) if os.path.isdir(mods_dir) else None))
            return ["uiresources/pad/00"], None

        with mock.patch.object(td.lookup_sim, "find_base_package", return_value="content.kspkg"), \
                mock.patch.object(td.lookup_sim, "read_base_hashes", return_value=BASE), \
                mock.patch.object(td.pk, "plan_padding", side_effect=plan) as padding, \
                mock.patch.object(td.pk, "installed_packages", return_value=[("Here.kspkg", [9, 8], [9])]) as installed, \
                mock.patch.object(td, "confirm_against_a_real_build") as confirm, \
                mock.patch.object(td.build_loader, "game_version", return_value="0.10.2+release.122"):
            result, printed = quiet(td.tune, build, [bl.HOST_PATH, bl.PAGE_PATH], (1, 8), 3, **kwargs)
        return result, printed, padding, installed, confirm

    def make_build(self, tmp):
        build = os.path.join(tmp, "build")
        write(os.path.join(build, "uiresources", "js", "cohtml.js"), b"x")
        write(os.path.join(build, "uiresources", "hud.html"), b"y")
        return build

    def test_tuning_needs_the_installed_game(self):
        with mock.patch.object(td.lookup_sim, "find_base_package", return_value=None):
            with self.assertRaises(SystemExit) as stop:
                quiet(td.tune, "build", ["t"], (1,), 1)
        self.assertIn("content.kspkg not found", str(stop.exception))

    def test_a_release_is_tuned_for_a_stock_install_and_records_what_it_was_measured_on(self):
        with tempfile.TemporaryDirectory() as tmp:
            build = self.make_build(tmp)
            result, printed, padding, installed, confirm = self.tune(build, release=True)
            scratch = padding.call_args[0][3]

            self.assertEqual(result["dups"], 8, "the candidate that won more of the selection sets, not just any candidate")
            self.assertEqual((result["selection"], result["unseen"]), (6, 2), "its score on the sets it was chosen on, and on the ones kept back")
            self.assertIn("   1 record(s):   2/6 ", printed, "the plain build's score, which lost: " + printed)
            self.assertEqual(result["fingerprint"], post_update.fingerprint_of(build, [bl.HOST_PATH, bl.PAGE_PATH]),
                             "the file set it was measured for, which is what a build compares")
            self.assertEqual(result["targets"], [pk.normalize(bl.HOST_PATH), pk.normalize(bl.PAGE_PATH)])
            self.assertEqual((result["release"], result["require"], result["population"]), (True, "any", "built-in"))
            self.assertEqual((result["scenarios"], result["selection_sets"]), (3, 6), "two populations to choose on")
            self.assertEqual(result["game"], "0.10.2+release.122")
            installed.assert_not_called()
            self.assertIn("0 installed alongside", printed, "none of this machine's packages are in a release's populations")
            self.assertEqual(self.scratch_seen, [(True, []), (True, [])], "the padding was planned against a folder that was there, and empty, both times")
            self.assertNotEqual(scratch, pk.default_mods_dir(), "and it is not the player's")
            self.assertFalse(os.path.exists(scratch), "and is removed afterwards")
            self.assertEqual(padding.call_count, 2, "once per candidate")
            self.assertEqual(confirm.call_args[0][2], result["dups"], "the chosen count is checked against a real build")

    def test_a_machine_tuning_plans_against_the_given_mods_folder_and_never_deletes_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            build = self.make_build(tmp)
            mods = os.path.join(tmp, "mods")
            os.makedirs(mods)
            result, printed, padding, installed, _ = self.tune(build, mods_dir=mods, package_name="Other.kspkg", require="all")

            self.assertEqual(installed.call_args[0], (mods, "Other.kspkg"), "the packages beside it, under the name it will load by")
            self.assertEqual(padding.call_args[0][3:5], (mods, "Other.kspkg"))
            self.assertIn("1 installed alongside", printed)
            self.assertEqual((result["release"], result["require"]), (False, "all"))
            self.assertTrue(os.path.isdir(mods), "the player's folder is still there")

    def test_a_stream_tuning_says_which_rows_of_the_stream_it_was_taken_on(self):
        with tempfile.TemporaryDirectory() as tmp:
            build = self.make_build(tmp)
            rows = ([[]] * 3, [[]] * 3, [[]] * 3)
            with mock.patch.object(td, "stream_populations", return_value=rows) as stream:
                result, printed, _, _, _ = self.tune(build, release=True, stream=True)
            stream.assert_called_once_with(3)
            self.assertEqual(result["population"], "validation stream rows 0-8")
            self.assertIn("from the validation stream", printed)


class ValidateOverrideTests(unittest.TestCase):
    def test_results_go_beside_the_mods_folder_by_default(self):
        with mock.patch.dict(os.environ, {"ACE_MODS_DIR": os.path.join("X", "ACE", "mods")}):
            self.assertEqual(vo.default_out(), os.path.join("X", "ACE", "validation", "override-runs.jsonl"))

    def test_real_car_mods_are_every_package_one_folder_down_and_none_when_the_folder_is_absent(self):
        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.object(vo, "CAR_MOD_DIR", os.path.join(tmp, "nowhere")):
                self.assertEqual(vo.load_real_car_mods(), [])
            write(os.path.join(tmp, "b_mod", "zeta.kspkg"))
            write(os.path.join(tmp, "b_mod", "readme.txt"))
            write(os.path.join(tmp, "a_mod", "Alpha.KSPKG"))
            write(os.path.join(tmp, "loose.kspkg"))
            with mock.patch.object(vo, "CAR_MOD_DIR", tmp), \
                    mock.patch.object(vo.lookup_sim, "read_base_hashes", side_effect=lambda p: [len(os.path.basename(p))]):
                self.assertEqual(vo.load_real_car_mods(), [("Alpha.KSPKG", [11]), ("zeta.kspkg", [10])],
                                 "by folder then name; a package loose in the top folder and other files are not car mods")

    def test_a_synthetic_mod_is_named_to_sort_anywhere_and_sized_like_a_real_one(self):
        rng = random.Random(7)
        firsts = set()
        for _ in range(200):
            name, hashes = vo.synthetic(rng)
            self.assertRegex(name, r"^[0-9A-Za-z_-][a-z0-9_]{7}\.kspkg$")
            self.assertTrue(vo.SYNTHETIC_MIN <= len(hashes) < vo.SYNTHETIC_MAX)
            self.assertEqual(hashes, sorted(hashes))
            firsts.add(name[0].upper() < "A")
        self.assertEqual(firsts, {True, False}, "some sort before the loader's package and some after")
        self.assertEqual(vo.synthetic(random.Random(7)), vo.synthetic(random.Random(7)), "seeded")

    def test_a_scenario_is_some_real_mods_topped_up_with_synthetic_ones(self):
        real = [("Real%d.kspkg" % i, [i]) for i in range(3)]
        rng = random.Random(vo.SEED)
        seen = set()
        for _ in range(300):
            others = vo.scenario(rng, real)
            seen.add(len(others))
            self.assertIn(len(others), vo.MOD_COUNTS)
            names = [n for n, _ in others]
            reals = [n for n in names if n.startswith("Real")]
            self.assertEqual(len(reals), min(len(others), 3), "the real ones first, each at most once")
            self.assertEqual(len(set(reals)), len(reals))
        self.assertEqual(seen, set(vo.MOD_COUNTS), "from none to thirty other packages")
        alone = [vo.scenario(random.Random(seed), []) for seed in range(20)]
        self.assertTrue(any(alone), "with no real mods on disk there are still folders with packages in them")
        self.assertTrue(all(len(n) == len("x1234567.kspkg") for others in alone for n, _ in others), "all of them synthetic")
        self.assertEqual(vo.scenario(random.Random(5), real), vo.scenario(random.Random(5), real), "the stream can be replayed")

    def test_wins_says_whether_each_target_resolves_to_the_package_and_whether_that_is_enough(self):
        targets = ("uiresources/brand/a.js", "uiresources/brand/b.js")       # not in the game
        a, b = (pk.path_hash(t) for t in targets)
        other = ("Zcar.kspkg", [pk.path_hash("content/cars/z/%d" % i) for i in range(20)])

        self.assertEqual(vo.wins(BASE, [("Mine.kspkg", [a, b]), other], targets, "Mine.kspkg", "all"), (True, [True, True]))
        self.assertEqual(vo.wins(BASE, [("Mine.kspkg", [a]), other], targets, "Mine.kspkg", "any"), (True, [True, False]))
        self.assertEqual(vo.wins(BASE, [("Mine.kspkg", [a]), other], targets, "Mine.kspkg", "all"), (False, [True, False]))
        self.assertEqual(vo.wins(BASE, [other], targets, "Mine.kspkg", "any"), (False, [False, False]))
        self.assertEqual(vo.wins(BASE, [("Mine.kspkg", [a, b]), ("Other.kspkg", [])], targets, "Other.kspkg", "any")[0], False,
                         "the files are somebody else's")
        # nobody has the file, and the next record up in the table is this package's: that is not a win
        self.assertEqual(vo.wins(BASE, [("Mine.kspkg", [b + 1])], targets, "Mine.kspkg", "any"), (False, [False, False]),
                         "a neighbouring record of the package's is not the file")
        self.assertEqual(vo.wins(BASE, [("Mine.kspkg", [a + 1, b + 1])], targets, "Mine.kspkg", "all"), (False, [False, False]))

    def test_a_results_file_is_tied_to_the_packages_it_measured(self):
        with tempfile.TemporaryDirectory() as tmp:
            blob = write(os.path.join(tmp, "p.kspkg"), b"package")
            self.assertEqual(vo.fingerprint(blob), hashlib.md5(b"package").hexdigest()[:12])

            out = os.path.join(tmp, "runs.jsonl")
            vo.stamp(out, {"A.kspkg": "111"}, "content.kspkg")
            with open(out + ".meta.json", encoding="utf-8") as f:
                self.assertEqual(json.load(f), {"packages": {"A.kspkg": "111"}, "game": "content.kspkg", "seed": vo.SEED})
            self.assertIsNone(vo.stamp(out, {"A.kspkg": "111"}, "content.kspkg"), "the same packages again: carry on")
            with self.assertRaises(SystemExit) as stop:
                vo.stamp(out, {"A.kspkg": "222"}, "content.kspkg")
            self.assertIn("different packages", str(stop.exception))
            self.assertIn("Start a new file", str(stop.exception))

    def run_tool(self, tmp, target, tables=None):
        loader = write(os.path.join(tmp, "dist", "ACEUIAppLoader.kspkg"), b"loader")
        doom = write(os.path.join(tmp, "doom", "ACEUIAppLoader-doom.kspkg"), b"doom")
        out = os.path.join(tmp, "validation", "runs.jsonl")
        tables = tables or {
            "content.kspkg": BASE,
            "ACEUIAppLoader.kspkg": [HOST] * 8 + [PAGE] * 8,
            "ACEUIAppLoader-doom.kspkg": [pk.path_hash(t) for t in vo.DOOM_TARGETS] * 8,
        }
        with mock.patch.object(vo, "LOADER_PKG", loader), mock.patch.object(vo, "DOOM_PKG", doom), \
                mock.patch.object(vo.lookup_sim, "find_base_package", return_value="content.kspkg"), \
                mock.patch.object(vo.lookup_sim, "read_base_hashes", side_effect=lambda p: tables[os.path.basename(p)]), \
                mock.patch.object(vo, "load_real_car_mods", return_value=[]):
            code, printed = quiet(vo.run, out, 1.0, target)
        with open(out, encoding="utf-8") as f:
            rows = [json.loads(line) for line in f if line.strip()]
        return code, printed, rows

    def test_a_run_writes_one_row_per_scenario_and_a_resumed_run_carries_on_where_it_stopped(self):
        with tempfile.TemporaryDirectory() as once, tempfile.TemporaryDirectory() as twice:
            code, printed, whole = self.run_tool(once, 6)
            self.assertEqual(code, 0)
            self.assertEqual(len(whole), 6)
            self.assertIn("wrote 6 scenario(s) this run; 6 in total", printed)
            for row in whole:
                self.assertEqual(sorted(row), ["both_doom", "both_doom_each", "both_loader", "both_loader_each", "loader", "loader_each", "n", "real"])
                self.assertIn(row["n"], vo.MOD_COUNTS)
                self.assertEqual(row["real"], 0)
                self.assertEqual(row["loader"], any(row["loader_each"]), "the loader needs either of its files")
                self.assertEqual(row["both_doom"], all(row["both_doom_each"]), "DOOM needs both of its")
                self.assertEqual(row["both_doom_each"], [True, True], "files only DOOM's package has resolve to it")

            self.run_tool(twice, 4)
            _, printed, resumed = self.run_tool(twice, 6)
            self.assertIn("(resuming, 4 already done)", printed)
            self.assertIn("wrote 2 scenario(s) this run; 6 in total", printed)
            self.assertEqual(resumed, whole, "stopped and resumed gives the rows one run gives: no folder twice, none skipped")

            _, printed, same = self.run_tool(twice, 6)
            self.assertIn("wrote 0 scenario(s) this run", printed)
            self.assertEqual(same, whole, "a run with its target met adds nothing")

    def test_a_run_refuses_without_both_built_packages_or_without_the_game(self):
        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.object(vo, "LOADER_PKG", os.path.join(tmp, "none.kspkg")):
                with self.assertRaises(SystemExit) as stop:
                    quiet(vo.run, os.path.join(tmp, "o.jsonl"), 1.0, 1)
            self.assertIn("the loader package is not built", str(stop.exception))
            built = write(os.path.join(tmp, "a.kspkg"))
            with mock.patch.object(vo, "LOADER_PKG", built), mock.patch.object(vo, "DOOM_PKG", os.path.join(tmp, "none.kspkg")):
                with self.assertRaises(SystemExit) as stop:
                    quiet(vo.run, os.path.join(tmp, "o.jsonl"), 1.0, 1)
            self.assertIn("ACEDOOM's package is not built", str(stop.exception))
            with mock.patch.object(vo, "LOADER_PKG", built), mock.patch.object(vo, "DOOM_PKG", built), \
                    mock.patch.object(vo.lookup_sim, "find_base_package", return_value=None):
                with self.assertRaises(SystemExit) as stop:
                    quiet(vo.run, os.path.join(tmp, "o.jsonl"), 1.0, 1)
            self.assertIn("content.kspkg not found", str(stop.exception))
            self.assertFalse(os.path.exists(os.path.join(tmp, "o.jsonl")), "nothing was written")

    def test_the_summary_gives_a_rate_per_folder_size_and_per_file(self):
        """Every figure differs from its neighbours, so a column printed twice, two columns swapped or
        the two files of a package swapped all show (the first fixture had every row of a line equal)."""
        def row(n, real, loader_each, both_loader_each, doom_each):
            return {"n": n, "real": real, "loader": any(loader_each), "loader_each": loader_each,
                    "both_loader": any(both_loader_each), "both_loader_each": both_loader_each,
                    "both_doom": all(doom_each), "both_doom_each": doom_each}

        T, F = True, False
        rows = [
            row(0, 0, [T, T], [T, T], [T, F]),
            row(2, 1, [F, T], [F, F], [T, T]),
            row(2, 0, [F, F], [T, F], [T, T]),
            row(1, 0, [T, T], [F, F], [T, T]),
            row(30, 0, [T, T], [T, T], [F, T]),
            row(4, 0, [T, T], [T, T], [F, T]),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "runs.jsonl")
            with open(out, "w", encoding="utf-8") as f:
                f.write("\n".join(json.dumps(r) for r in rows) + "\n\n")
            code, printed = quiet(vo.summarise, out)
            lines = [" ".join(l.split()) for l in printed.splitlines()]

            self.assertEqual(code, 0)
            self.assertIn("6 scenarios, 1 real car mod installs among them", lines)
            # other packages, n, loader alone, loader beside DOOM, DOOM
            self.assertIn("0 1 100.00% 100.00% 0.00%", lines)
            self.assertIn("1-2 3 66.67% 33.33% 100.00%", lines, "three columns, three different figures")
            self.assertIn("3-5 1 100.00% 100.00% 0.00%", lines)
            self.assertIn("21-30 1 100.00% 100.00% 0.00%", lines)
            self.assertIn("ALL 6 83.33% 66.67% 50.00%", lines)
            self.assertFalse(any(l.startswith(("6-10 ", "11-20 ")) for l in lines), "a size with no folders has no line")
            self.assertIn("uiresources/js/cohtml.js lost 2 33.33% on its own", lines)
            self.assertIn("uiresources/hud.html lost 1 16.67% on its own", lines, "each file by itself, not the two swapped")
            self.assertIn("BOTH at once lost 1 16.667% (independence would predict 0.3)", lines)
            self.assertIn("content/sfx/gui.bank lost 2 33.33% on its own", lines)
            self.assertIn("system/gui_events.table lost 1 16.67% on its own", lines)
            self.assertIn("package failed 3 50.00% -- needing both ADDS the two risks together", lines)

            empty = write(os.path.join(tmp, "empty.jsonl"), b"\n")
            code, printed = quiet(vo.summarise, empty)
            self.assertEqual((code, printed.strip()), (0, "no results yet"))

    def test_the_command_line_runs_summarises_or_refuses(self):
        with self.assertRaises(SystemExit) as stop:
            quiet(vo.main, ["--nonsense"])
        self.assertIn("unknown option(s): --nonsense", str(stop.exception))
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "runs.jsonl")
            with self.assertRaises(SystemExit) as stop:
                quiet(vo.main, ["--summary", "--out=" + out])
            self.assertIn("no results at " + out, str(stop.exception))
            write(out, b"\n")
            with mock.patch.object(vo, "summarise", return_value=0) as summarise, mock.patch.object(vo, "run", return_value=0) as run:
                self.assertEqual(vo.main(["--summary", "--out=" + out]), 0)
                summarise.assert_called_once_with(out)
                run.assert_not_called()
                vo.main(["--out=" + out, "--hours=0.5", "--target=40"])
                run.assert_called_once_with(out, 0.5, 40)
                with mock.patch.object(vo, "default_out", return_value="default.jsonl"):
                    vo.main([])
                self.assertEqual(run.call_args[0], ("default.jsonl", vo.DEFAULT_HOURS, vo.DEFAULT_TARGET))


class AbsorbAppTests(unittest.TestCase):
    def test_a_command_that_fails_stops_everything_after_it(self):
        with mock.patch.object(absorb_app.subprocess, "run", return_value=Done(0, "  abc123\n")):
            self.assertEqual(absorb_app.run(["git", "rev-parse", "HEAD"], "repo", capture=True), "abc123")
            result, printed = quiet(absorb_app.run, ["git", "fetch", "x"], "repo")
            self.assertEqual(result, "")
            self.assertIn("repo> git fetch x", printed, "a command that changes things is shown as it runs")
        with mock.patch.object(absorb_app.subprocess, "run", return_value=Done(1, "", "fatal: nope\n")):
            with self.assertRaises(SystemExit) as stop:
                absorb_app.run(["git", "x"], "repo", capture=True)
            self.assertIn("failed in repo: git x", str(stop.exception))
            self.assertIn("fatal: nope", str(stop.exception))
            with self.assertRaises(SystemExit) as stop:
                quiet(absorb_app.run, ["git", "merge"], "repo")
            self.assertEqual(str(stop.exception), "failed: git merge")

    def test_git_out_is_the_output_or_nothing(self):
        seen = []

        def fake(cmd, **kwargs):
            seen.append((cmd, kwargs.get("cwd")))
            return Done(0 if cmd[1] == "status" else 1, " M a.txt \n", "error")

        with mock.patch.object(absorb_app.subprocess, "run", fake):
            self.assertEqual(absorb_app.git_out(["status", "--porcelain"], "repo"), " M a.txt",
                             "the end is trimmed and the front is not: a status line starts with a space for an unstaged change")
            self.assertEqual(absorb_app.git_out(["log"], "repo"), "", "a failure is not fatal here, it is no answer")
        self.assertEqual(seen[0], (["git", "status", "--porcelain"], "repo"))

    def test_the_apps_name_is_the_one_folder_with_an_app_json_unless_that_file_names_it(self):
        with tempfile.TemporaryDirectory() as repo:
            os.makedirs(os.path.join(repo, "docs"))
            write(os.path.join(repo, "app.json"), b"{}")          # at the top: not an app folder
            with self.assertRaises(SystemExit) as stop:
                absorb_app.app_name(repo)
            self.assertIn("expected exactly one folder", str(stop.exception))
            write(os.path.join(repo, "devconsole", "app.json"), b'{"version": "1.0.0"}')
            self.assertEqual(absorb_app.app_name(repo), "devconsole", "the folder's name")
            write(os.path.join(repo, "devconsole", "app.json"), b'{"name": "console"}')
            self.assertEqual(absorb_app.app_name(repo), "console", "the app's own name wins")
            write(os.path.join(repo, "second", "app.json"), b"{}")
            with self.assertRaises(SystemExit) as stop:
                absorb_app.app_name(repo)
            self.assertIn("['devconsole', 'second']", str(stop.exception))

    def check(self, here, app, answers, filter_repo=0):
        """check() with git answering from `answers`: {(folder, first git argument): what git prints}.

        git itself is the fake, not the tool's own git_out, so the text goes through whatever
        git_out does to it: a fake of git_out handed check() a line the real one never gave it,
        and hid that the first line of a status had lost its leading space (review, 2026-12-20)."""
        def run(cmd, cwd=None, **kwargs):
            if cmd[:2] == ["git", "filter-repo"]:
                return Done(filter_repo)
            return Done(0, answers.get((cwd, cmd[1]), "") + "\n")

        with mock.patch.object(absorb_app.subprocess, "run", run), mock.patch.object(absorb_app._repos, "REPO", here):
            return quiet(absorb_app.check, app, "devconsole")

    def test_the_checks_pass_on_a_clean_pushed_repo_and_say_everything_that_is_wrong_at_once(self):
        with tempfile.TemporaryDirectory() as tmp:
            here = os.path.join(tmp, "loader")
            app = os.path.join(tmp, "ACEDevConsole")
            os.makedirs(os.path.join(app, ".git"))
            os.makedirs(here)

            _, printed = self.check(here, app, {})
            self.assertEqual(printed, "", "nothing to say")
            _, printed = self.check(here, app, {(here, "status"): " M src/elsewhere.js"})
            self.assertIn("uncommitted work elsewhere; the merge does not touch it", printed, "work elsewhere is reported, not refused")

            with self.assertRaises(SystemExit) as stop:
                self.check(here, app, {(here, "status"): " M apps/devconsole/x.js\n M apps/devconsolex/y.js\n M src/z.js"})
            self.assertIn("uncommitted changes where the app is going", str(stop.exception))
            self.assertIn("apps/devconsole/x.js", str(stop.exception))
            self.assertNotIn("devconsolex", str(stop.exception), "another app's folder is not where this one is going")
            self.assertNotIn("src/z.js", str(stop.exception))
            # the clash is seen wherever it stands in the status, staged or not, and for a deleted file too
            for status in (" D apps/devconsole/gone.js", "M  apps/devconsole/staged.js\n M src/z.js", " M src/z.js\n?? apps/devconsole/new.js"):
                with self.assertRaises(SystemExit) as stop:
                    self.check(here, app, {(here, "status"): status})
                self.assertIn("uncommitted changes where the app is going", str(stop.exception), status)

            os.makedirs(os.path.join(here, "apps", "devconsole"))
            with self.assertRaises(SystemExit) as stop:
                self.check(here, os.path.join(tmp, "notgit"), {(os.path.join(tmp, "notgit"), "status"): "?? x",
                                                                (os.path.join(tmp, "notgit"), "log"): "abc one\ndef two"}, filter_repo=1)
            said = str(stop.exception)
            for part in ("is not a git repository", "has uncommitted changes", "has commits that are not pushed", "abc one",
                         "git-filter-repo is not installed", "already exists"):
                self.assertIn(part, said)
            self.assertEqual(said.count("\n- "), 5, "all five problems in one message")

    def test_the_plan_is_clone_rewrite_branch_fetch_merge_and_tidy_up(self):
        with mock.patch.object(absorb_app, "git_out", return_value="trunk"), mock.patch.object(absorb_app._repos, "REPO", "HERE"):
            scratch, steps = absorb_app.plan(os.path.join("X", "ACEDevConsole"), "devconsole")
        with mock.patch.object(absorb_app, "git_out", return_value=""), mock.patch.object(absorb_app._repos, "REPO", "HERE"):
            _, detached = absorb_app.plan(os.path.join("X", "ACEDevConsole"), "devconsole")

        self.assertEqual(scratch, os.path.join(tempfile.gettempdir(), "ace-absorb-devconsole"))
        self.assertEqual([s[1][1] for s in steps], ["clone", "filter-repo", "checkout", "remote", "fetch", "merge", "remote"])
        self.assertEqual(steps[0], (os.path.dirname(scratch), ["git", "clone", os.path.join("X", "ACEDevConsole"), scratch]))
        self.assertEqual(steps[1][0], scratch, "history is rewritten in the scratch clone, never in the app's repo")
        self.assertIn("apps/devconsole", steps[1][1])
        self.assertIn(":devconsole/", steps[1][1], "its tags are kept apart from the loader's")
        self.assertTrue(all(cwd == "HERE" for cwd, _ in steps[2:]), "the rest happens in this repo")
        self.assertEqual(steps[2][1], ["git", "checkout", "-b", "absorb-devconsole"], "on a branch of its own")
        self.assertEqual(steps[5][1][-1], "devconsole-absorb/trunk", "the app's current branch is merged")
        self.assertIn("--allow-unrelated-histories", steps[5][1])
        self.assertIn("absorb ACEDevConsole as apps/devconsole", steps[5][1])
        self.assertEqual(steps[6][1], ["git", "remote", "remove", "devconsole-absorb"])
        self.assertEqual(detached[5][1][-1], "devconsole-absorb/main", "with no branch name to go by, main")
        self.assertFalse(any("push" in cmd for _, cmd in steps), "it never pushes")

    def test_the_report_says_what_to_check_afterwards(self):
        with mock.patch.object(absorb_app._repos, "REPO", "HERE"):
            _, printed = quiet(absorb_app.report, "devconsole")
        self.assertIn("then check, in HERE:", printed)
        self.assertIn("git log --oneline -- apps/devconsole", printed)
        self.assertIn('--format="%an <%ae>"', printed, "the percent signs come out single")
        self.assertIn("delete apps/devconsole/.gitignore", printed)


if __name__ == "__main__":
    unittest.main()
