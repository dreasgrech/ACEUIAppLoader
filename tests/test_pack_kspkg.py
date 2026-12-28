"""Regression tests for tools/pack_kspkg.py.

Run:  python -m unittest discover -s tests -v
"""
import contextlib
import io
import os
import struct
import sys
import tempfile
import unittest
import unittest.mock
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import pack_kspkg as pk  # noqa: E402  (also puts ACEGameInternals/tools on sys.path)

# (path, FNV-1a-64 of lower-case UTF-16LE path) pairs taken from packages the game
# accepted: Kunos' sample mod and the working PedalGraph build of 2026-09-13.
KNOWN_HASHES = {
    "content\\cars\\ks_modded_car\\materials\\ext_disc.material": 0x62C8DEBE5C3DA,
    "uiresources\\js": 0x63FFC0801177D5FD,
    "uiresources\\hud.html": 0x7700B1ABAB4127BE,
    "uiresources": 0x895214693E38CC80,
    "uiresources\\js\\pedalgraph.js": 0xACE2C8788A1CAC3E,
    "content\\cars": 0xA914DD54706887DB,
    "content": 0xB867BC33525EFEC4,
}


def read_table(path):
    """Parse a package the way the game does: 64 MB table at the end, XOR'd, sorted."""
    with open(path, "rb") as f:
        f.seek(0, 2)
        size = f.tell()
        f.seek(size - pk.TABLE_SIZE)
        table = bytearray(f.read(pk.TABLE_SIZE))
    pk.xor_buffer(table)
    entries = []
    for i in range(pk.MAX_ENTRIES):
        e = table[i * pk.ENTRY_SIZE:(i + 1) * pk.ENTRY_SIZE]
        h = struct.unpack_from("<Q", e, 0xE8)[0]
        if h == 0:
            break
        plen = struct.unpack_from("<h", e, 0xE6)[0]
        align, flags = struct.unpack_from("<iH", e, 0xE0)
        fsize, foff = struct.unpack_from("<qq", e, 0xF0)
        entries.append({"path": bytes(e[:plen]).decode("ascii"), "hash": h, "flags": flags,
                        "size": fsize, "offset": foff, "align": align, "index": i,
                        "padding": bytes(e[plen:0xE0])})
    return size, table, entries


class HashTests(unittest.TestCase):
    def test_known_hashes(self):
        for path, expected in KNOWN_HASHES.items():
            self.assertEqual(pk.path_hash(path), expected, path)

    def test_hash_is_case_and_separator_insensitive(self):
        a = pk.path_hash("UIResources/JS/PedalGraph.JS")
        b = pk.path_hash("uiresources\\js\\pedalgraph.js")
        self.assertEqual(a, b)

    def test_selftest_passes(self):
        pk.selftest()


class XorTests(unittest.TestCase):
    def test_xor_roundtrip_any_length(self):
        for n in (0, 1, 7, 8, 9, 15, 16, 1000, 1001):
            data = bytearray((i * 37 + 11) & 0xFF for i in range(n))
            buf = bytearray(data)
            pk.xor_buffer(buf)
            if n:
                self.assertNotEqual(buf, data)
            pk.xor_buffer(buf)
            self.assertEqual(buf, data)

    def test_xor_of_zeros_is_key_pattern(self):
        buf = bytearray(24)
        pk.xor_buffer(buf)
        self.assertEqual(bytes(buf), pk.KEY_BYTES * 3)


class PackTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.src = os.path.join(self.tmp.name, "src")
        os.makedirs(os.path.join(self.src, "uiresources", "js"))
        os.makedirs(os.path.join(self.src, "content", "cars", "somecar", "displays"))
        self.files = {
            "uiresources/hud.html": b"<html>hud</html>",
            "uiresources/js/pedalgraph.js": bytes(range(256)) * 40,
            "content/cars/somecar/displays/display.html": b"<html>display</html>\r\n",
        }
        for rel, data in self.files.items():
            with open(os.path.join(self.src, rel), "wb") as f:
                f.write(data)
        self.out = os.path.join(self.tmp.name, "out", "test.kspkg")

    def tearDown(self):
        self.tmp.cleanup()

    def test_structure_matches_format(self):
        written = pk.pack(self.src, self.out, pad=False)
        size, table, entries = read_table(self.out)

        self.assertEqual(size % pk.BLOB_ALIGN, 0, "package size must be 1 MB aligned")
        with open(self.out, "rb") as f:
            self.assertEqual(f.read(pk.HEADER_SIZE), b"\0" * pk.HEADER_SIZE, "1 MB zero header")

        hashes = [e["hash"] for e in entries]
        self.assertEqual(hashes, sorted(hashes), "entries sorted by hash")
        self.assertEqual(len(hashes), len(set(hashes)), "no duplicate hashes")
        self.assertEqual(struct.unpack_from("<Q", table, len(entries) * pk.ENTRY_SIZE)[0], 0,
                         "zero terminator right after the last entry")
        # remainder of the table is XOR'd zeros, i.e. the raw file holds the key pattern
        with open(self.out, "rb") as f:
            f.seek(size - pk.TABLE_SIZE + (len(entries) + 1) * pk.ENTRY_SIZE)
            self.assertEqual(f.read(64), pk.KEY_BYTES * 8)

        for e in entries:
            self.assertEqual(e["align"], 0)
            self.assertEqual(e["padding"], b"\0" * len(e["padding"]), "path field NUL padded")
            self.assertEqual(e["path"], e["path"].lower(), "paths stored lower case")
            self.assertNotIn("/", e["path"])
            self.assertEqual(pk.path_hash(e["path"]), e["hash"])

        dirs = {e["path"] for e in entries if e["flags"] & pk.FLAG_DIR}
        files = {e["path"]: e for e in entries if not e["flags"] & pk.FLAG_DIR}
        self.assertEqual(dirs, {"uiresources", "uiresources\\js", "content", "content\\cars",
                                "content\\cars\\somecar", "content\\cars\\somecar\\displays"})
        self.assertEqual(set(files), {rel.replace("/", "\\") for rel in self.files})
        for e in entries:
            if e["flags"] & pk.FLAG_DIR:
                self.assertEqual((e["size"], e["offset"]), (0, 0))

        # blobs start right after the header and are packed back to back
        blobs = sorted((e["offset"], e["size"]) for e in files.values())
        self.assertEqual(blobs[0][0], pk.HEADER_SIZE)
        for (o, s), (o2, _) in zip(blobs, blobs[1:]):
            self.assertEqual(o + s, o2)
        self.assertLessEqual(blobs[-1][0] + blobs[-1][1], size - pk.TABLE_SIZE)

        # blob content is the source, unmodified (no --encrypt)
        with open(self.out, "rb") as f:
            for rel, data in self.files.items():
                e = files[rel.replace("/", "\\")]
                self.assertEqual(e["flags"], 0)
                f.seek(e["offset"])
                self.assertEqual(f.read(e["size"]), data)

        self.assertEqual(len(written), len(self.files))
        pk.verify(self.out, written)

    def test_encrypt_flag_xors_blobs(self):
        written = pk.pack(self.src, self.out, encrypt=True, pad=False)
        _, _, entries = read_table(self.out)
        files = {e["path"]: e for e in entries if not e["flags"] & pk.FLAG_DIR}
        with open(self.out, "rb") as f:
            for rel, data in self.files.items():
                e = files[rel.replace("/", "\\")]
                self.assertEqual(e["flags"], pk.FLAG_XOR)
                f.seek(e["offset"])
                blob = bytearray(f.read(e["size"]))
                self.assertNotEqual(bytes(blob), data)
                pk.xor_buffer(blob)
                self.assertEqual(bytes(blob), data)
        pk.verify(self.out, written)

    def test_ignores_junk_files(self):
        for junk in ("desktop.ini", "Thumbs.db", ".gitkeep", "notes.tmp", "x.pyc"):
            with open(os.path.join(self.src, "uiresources", junk), "wb") as f:
                f.write(b"junk")
        os.makedirs(os.path.join(self.src, ".git"))
        with open(os.path.join(self.src, ".git", "HEAD"), "wb") as f:
            f.write(b"ref")
        pk.pack(self.src, self.out, pad=False)
        _, _, entries = read_table(self.out)
        paths = {e["path"] for e in entries}
        for p in paths:
            self.assertNotIn("junk", p)
            self.assertFalse(p.startswith(".git"))
            self.assertFalse(p.endswith((".ini", ".db", ".gitkeep", ".tmp", ".pyc")), p)

    def test_rejects_long_and_non_ascii_paths(self):
        with self.assertRaises(SystemExit):
            pk.make_entry("a" * pk.PATH_FIELD, 0, 0, 0)
        with self.assertRaises(SystemExit):
            pk.make_entry("uiresources\\caf\u00e9.js", 0, 0, 0)

    def test_empty_source_is_an_error(self):
        empty = os.path.join(self.tmp.name, "empty")
        os.makedirs(empty)
        with self.assertRaises(SystemExit):
            pk.pack(empty, self.out, pad=False)

    def test_verify_detects_corruption(self):
        written = pk.pack(self.src, self.out, pad=False)
        e = [w for w in written if w[0].endswith("hud.html")][0]
        with open(self.out, "r+b") as f:
            f.seek(e[2])
            f.write(b"X")
        with self.assertRaises(SystemExit):
            pk.verify(self.out, written)

    def test_pack_is_deterministic(self):
        pk.pack(self.src, self.out, pad=False)
        with open(self.out, "rb") as f:
            first = f.read()
        pk.pack(self.src, self.out, pad=False)
        with open(self.out, "rb") as f:
            self.assertEqual(f.read(), first)


class DuplicateRecordTests(unittest.TestCase):
    """
    Extra table records for an overridden file (pack --dups/--dup).

    The game takes the lookup hash straight from the entry's 0xE8 field and keeps only
    {hash, size, offset, flags, package index} in memory -- no path -- so a decoy that
    wins a lookup reads exactly the same bytes as the real record.
    """
    TARGET = "uiresources\\hud.html"
    DUPS = 8

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.src = os.path.join(self.tmp.name, "src")
        os.makedirs(os.path.join(self.src, "uiresources", "js"))
        for rel, data in (("uiresources/hud.html", b"<html>hud</html>"),
                          ("uiresources/js/cohtml.js", b"// stock + library\n" * 50)):
            with open(os.path.join(self.src, rel), "wb") as f:
                f.write(data)
        self.out = os.path.join(self.tmp.name, "out", "test.kspkg")
        self.written = pk.pack(self.src, self.out, pad=False, dups=self.DUPS, dup_targets=[self.TARGET])
        _, _, self.entries = read_table(self.out)

    def tearDown(self):
        self.tmp.cleanup()

    def carrying_target_hash(self):
        return [e for e in self.entries if e["hash"] == pk.path_hash(self.TARGET)]

    def test_target_gets_exactly_dups_records(self):
        self.assertEqual(len(self.carrying_target_hash()), self.DUPS)

    def test_every_record_points_at_the_same_blob(self):
        seen = {(e["size"], e["offset"], e["flags"]) for e in self.carrying_target_hash()}
        self.assertEqual(len(seen), 1, "decoys must be indistinguishable from the real record")

    def test_only_one_of_them_carries_the_real_path(self):
        paths = [e["path"] for e in self.carrying_target_hash()]
        self.assertEqual(paths.count(self.TARGET), 1)
        self.assertEqual(len(set(paths)), self.DUPS, "decoy paths must be unique")

    def test_the_real_file_appears_once_in_the_directory_listing(self):
        named = [e for e in self.entries if e["path"] == self.TARGET]
        self.assertEqual(len(named), 1, "the startup preload walks these names")

    def test_decoys_keep_out_of_every_preloaded_folder(self):
        # uiresources/js, /branding, /images, /fonts and content/cars/common_assets/displays
        # are walked at startup; a decoy there would be read once per record.
        preloaded = ("uiresources\\js", "uiresources\\branding", "uiresources\\images",
                     "uiresources\\fonts", "content\\cars\\common_assets\\displays")
        for e in self.carrying_target_hash():
            if e["path"] != self.TARGET:
                self.assertTrue(e["path"].startswith(pk.DECOY_PARENT + "\\"), e["path"])
                self.assertFalse(e["path"].startswith(preloaded), e["path"])

    def test_table_stays_sorted_with_equal_hashes_adjacent(self):
        hashes = [e["hash"] for e in self.entries]
        self.assertEqual(hashes, sorted(hashes))

    def test_verify_accepts_the_package(self):
        pk.verify(self.out, self.written, dups=self.DUPS, dup_targets=[self.TARGET])

    def test_verify_rejects_a_decoy_that_points_somewhere_else(self):
        decoy = next(e for e in self.carrying_target_hash() if e["path"] != self.TARGET)
        with open(self.out, "r+b") as f:
            f.seek(0, 2)
            table_at = f.tell() - pk.TABLE_SIZE
            f.seek(table_at + decoy["index"] * pk.ENTRY_SIZE)
            entry = bytearray(f.read(pk.ENTRY_SIZE))
            pk.xor_buffer(entry)
            struct.pack_into("<q", entry, 0xF0, decoy["size"] + 1)
            pk.xor_buffer(entry)
            f.seek(table_at + decoy["index"] * pk.ENTRY_SIZE)
            f.write(entry)
        with self.assertRaises(SystemExit):
            pk.verify(self.out, self.written, dups=self.DUPS, dup_targets=[self.TARGET])

    def test_duplicating_a_file_that_is_not_packaged_is_an_error(self):
        with self.assertRaises(SystemExit):
            pk.pack(self.src, self.out, pad=False, dups=4, dup_targets=["uiresources/nope.html"])

    def test_dups_without_a_target_is_an_error(self):
        with self.assertRaises(SystemExit):
            pk.pack(self.src, self.out, pad=False, dups=4, dup_targets=[])

    def test_default_build_has_no_duplicates(self):
        out = os.path.join(self.tmp.name, "out", "plain.kspkg")
        pk.pack(self.src, out, pad=False)
        _, _, entries = read_table(out)
        hashes = [e["hash"] for e in entries]
        self.assertEqual(len(hashes), len(set(hashes)))


class PaddingSearchTests(unittest.TestCase):
    """
    The padding search must simulate the package that is actually written.

    Regression: duplicate records were added after plan_padding had already chosen a
    layout, so the search predicted a package with 65 entries while 128 were written.
    It reported another installed package's override as still winning; in game that
    override had lost.
    """
    TARGET = "uiresources\\js\\cohtml.js"

    def setUp(self):
        self.calls = {}
        self.real = (pk.lookup_sim.find_base_package, pk.lookup_sim.read_base_hashes,
                     pk.lookup_sim.find_padding, pk.installed_packages)

        def find_padding(base, mod_paths, overrides, hash_fn, **kw):
            self.calls["mod_paths"] = list(mod_paths)
            return [], {hash_fn(p): kw.get("mod_name", "mod") for p in overrides}

        pk.lookup_sim.find_base_package = lambda game_dir=None: "fake-content.kspkg"
        pk.lookup_sim.read_base_hashes = lambda path: [pk.path_hash(self.TARGET)]
        pk.lookup_sim.find_padding = find_padding
        pk.installed_packages = lambda mods_dir, exclude: []

    def tearDown(self):
        (pk.lookup_sim.find_base_package, pk.lookup_sim.read_base_hashes,
         pk.lookup_sim.find_padding, pk.installed_packages) = self.real

    def plan(self, **kw):
        pk.plan_padding([(self.TARGET, "ignored")], [], game_dir="x", mods_dir=None, **kw)
        return self.calls["mod_paths"]

    def test_duplicate_records_are_part_of_the_searched_hash_set(self):
        paths = self.plan(dups=8, dup_targets=[self.TARGET])
        self.assertEqual(paths.count(self.TARGET), 8, "the search must see every record")

    def test_a_plain_build_searches_one_record_per_file(self):
        self.assertEqual(self.plan().count(self.TARGET), 1)


class NamedPaddingTests(unittest.TestCase):
    """
    A padding chosen by measurement is named to the packer outright (tools/sturdy_layout.py). It is checked before it is
    used, exactly as the search checks each padding it tries, and the search itself is as it always was without one.
    The lookup here is the real replay, over a base small enough to run in a moment.
    """
    TARGET = "uiresources\\js\\cohtml.js"
    NAME = "Loader.kspkg"

    def setUp(self):
        self.base = sorted([pk.path_hash(self.TARGET)] + [pk.path_hash("content\\stock%d.bin" % i) for i in range(400)])
        self.real = (pk.lookup_sim.find_base_package, pk.lookup_sim.read_base_hashes, pk.installed_packages)
        self.others = []
        pk.lookup_sim.find_base_package = lambda game_dir=None: "fake-content.kspkg"
        pk.lookup_sim.read_base_hashes = lambda path: list(self.base)
        pk.installed_packages = lambda mods_dir, exclude: list(self.others)
        self.files = [(self.TARGET, "ignored"), ("uiresources\\loader\\new.js", "ignored")]
        self.dirs = ["uiresources", "uiresources\\js", "uiresources\\loader"]

    def tearDown(self):
        (pk.lookup_sim.find_base_package, pk.lookup_sim.read_base_hashes, pk.installed_packages) = self.real

    def wins(self, layout):
        mod_paths = [rel for rel, _ in self.files] + self.dirs
        return pk.layout_wins(self.base, mod_paths, [self.TARGET], self.others, self.NAME, layout)[2]

    def split(self):
        """One padding that wins here and one that does not, found by the replay itself."""
        tried = [(salt, count) for salt in range(3) for count in range(40)]
        won = [layout for layout in tried if self.wins(layout)]
        lost = [layout for layout in tried if not self.wins(layout)]
        self.assertTrue(won and lost, "this base must have paddings of both kinds for the test to mean anything")
        return won, lost

    def test_a_named_padding_that_wins_is_the_one_used_and_the_search_is_not_run(self):
        won, _ = self.split()
        layout = won[-1]
        with unittest.mock.patch.object(pk.lookup_sim, "find_padding", side_effect=AssertionError("the search must not run")):
            pad, lines = pk.plan_padding(self.files, self.dirs, game_dir="x", mods_dir=None, package_name=self.NAME, layout=layout)
        self.assertEqual(pad, pk.lookup_sim.pad_names(layout[1], layout[0]), "exactly the padding named: its folder and its count")
        self.assertTrue(any("chosen by measurement" in line for line in lines), "and the build's output says it was named, not found")

    def test_a_named_padding_that_does_not_win_stops_the_build(self):
        _, lost = self.split()
        with self.assertRaises(SystemExit) as stop:
            pk.plan_padding(self.files, self.dirs, game_dir="x", mods_dir=None, package_name=self.NAME, layout=lost[0])
        self.assertIn("does NOT make every override win", str(stop.exception))
        self.assertIn("measure it again", str(stop.exception))

    def test_without_a_named_padding_the_search_finds_what_it_always_found(self):
        won, _ = self.split()
        pad, _ = pk.plan_padding(self.files, self.dirs, game_dir="x", mods_dir=None, package_name=self.NAME)
        first = [layout for layout in sorted(won) if layout[0] == 0]
        self.assertEqual(pad, pk.lookup_sim.pad_names(first[0][1], 0) if first else pad, "the smallest that wins")
        self.assertEqual(pk.plan_padding(self.files, self.dirs, "x", None, self.NAME, 1, ())[0], pad, "called as every caller before called it")

    def test_a_named_padding_must_leave_another_packages_override_winning_too(self):
        other = "content\\stock7.bin"
        self.others = [("Other.kspkg", [pk.path_hash(other)] + [pk.path_hash("x\\o%d" % i) for i in range(30)], [pk.path_hash(other)])]
        tried = [(salt, count) for salt in range(3) for count in range(40)]
        mod_paths = [rel for rel, _ in self.files] + self.dirs
        for layout in tried:
            pad, winners, ok = pk.layout_wins(self.base, mod_paths, [self.TARGET], self.others, self.NAME, layout)
            ours = winners[pk.path_hash(self.TARGET)] == self.NAME
            theirs = winners[pk.path_hash(other)] == "Other.kspkg"
            self.assertEqual(ok, ours and theirs, "a padding is good only when both hold: %r" % (layout,))

    def test_pack_hands_a_named_padding_on_and_nothing_when_none_is_named(self):
        seen = []

        def plan(files, dirs, game_dir, mods_dir, name, dups=1, dup_targets=(), **more):
            seen.append(more)
            return [], []

        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "src")
            os.makedirs(os.path.join(src, "uiresources"))
            with open(os.path.join(src, "uiresources", "a.txt"), "wb") as f:
                f.write(b"a")
            with unittest.mock.patch.object(pk, "plan_padding", side_effect=plan), contextlib.redirect_stdout(io.StringIO()):
                pk.pack(src, os.path.join(tmp, "one.kspkg"), mods_dir=tmp)
                pk.pack(src, os.path.join(tmp, "two.kspkg"), mods_dir=tmp, layout=(1, 9))
        self.assertEqual(seen, [{}, {"layout": (1, 9)}], "an older stand-in for the search, which takes no layout, still fits a build that names none")


@unittest.skipUnless(os.environ.get("ACE_SDK_SAMPLE"), "set ACE_SDK_SAMPLE=1 to check against the SDK sample package")
class SdkSampleCompatTests(unittest.TestCase):
    """Cross-checks our reader/hash against Kunos' own ks_modded_car.kspkg (531 MB)."""

    ZIP = r"C:\AssettoEvoSDKDocumentation\Sample Mod\ks_modded_car_kspkg.zip"

    def test_sample_package_parses_with_our_rules(self):
        if not os.path.exists(self.ZIP):
            self.skipTest("SDK sample zip not found")
        with tempfile.TemporaryDirectory() as tmp:
            with zipfile.ZipFile(self.ZIP) as z:
                z.extract("ks_modded_car.kspkg", tmp)
            size, _, entries = read_table(os.path.join(tmp, "ks_modded_car.kspkg"))
            self.assertEqual(size % pk.BLOB_ALIGN, 0)
            self.assertGreater(len(entries), 400)
            hashes = [e["hash"] for e in entries]
            self.assertEqual(hashes, sorted(hashes))
            for e in entries:
                self.assertEqual(pk.path_hash(e["path"]), e["hash"], e["path"])
                self.assertEqual(e["align"], 0)
            self.assertEqual(min(e["offset"] for e in entries if not e["flags"] & pk.FLAG_DIR), pk.HEADER_SIZE)


if __name__ == "__main__":
    unittest.main()
