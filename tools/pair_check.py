#!/usr/bin/env python3
"""
pair_check.py - the normal and the alternate download, folder by folder.

The page for players says of the two downloads that they never both lost in the same mods
folder. That was measured with the normal download's padding as the build found it. A padding
recorded for it by sturdy_layout.py is another package as far as the lookup goes, so the claim
has to be measured again for the pair that will ship.

For every folder of the validation stream (all three of its populations) on the unchanged game,
and for the first folders against game packages with records added, this works out per folder
which of the two ways in (cohtml.js, hud.html) each package wins:

  normal     the release's record count with the padding recorded in dups.json (else the build's)
  before     the same with the build's own padding, to compare
  alternate  the alternate's record count with the build's own padding for it

and reports, for the normal against the alternate: folders where the normal lost a way in and
whether the alternate has it there, and folders where both lost the same way in or both lost
every way in. Only reads; nothing is built, written or installed.

Usage:
  python tools/pair_check.py [--stream=N] [--changed=20,200,2000] [--bases=N] [--folders=N]
"""
import json
import os
import shutil
import sys
import tempfile
import time

import _repos
import build_loader
import pack_kspkg as pk
import sturdy_layout as sl
import tune_dups as td

_repos.add_internals_to_path()
import lookup_sim  # noqa: E402


def package(files, dirs, targets, dups, name, layout=None):
    """(hashes, layout) of the loader with `dups` records per override, under `layout` or the padding the build finds."""
    paths = [rel for rel, _ in files] + list(dirs) + ([pk.DECOY_PARENT] if dups > 1 else [])
    core = td.candidate_hashes(paths, targets, dups, [])
    if layout is None:
        scratch = tempfile.mkdtemp(prefix="ace-pair-")
        try:
            pad_paths, _ = pk.plan_padding(files, dirs + ([pk.DECOY_PARENT] if dups > 1 else []), None, scratch, name,
                                           dups=dups, dup_targets=targets)
        finally:
            shutil.rmtree(scratch, ignore_errors=True)
        layout = sl.layout_of(pad_paths)
    return sl.hashes_of(core, layout), layout


def won(base, hashes, target_hashes, others, name):
    """Per override, whether this folder leaves it resolving to the package."""
    packages = [(name, hashes)] + list(others)
    packages.sort(key=lambda p: p[0].upper())
    vector = lookup_sim.merged(base, packages)
    out = []
    for h in target_hashes:
        at = lookup_sim.lower_bound(vector, h)
        out.append(at < len(vector) and vector[at][0] == h and vector[at][1] == name)
    return out


def tally(base, packs, target_hashes, sets, name):
    """Counts over folders for the three packages; `packs` is {label: hashes}."""
    ways = len(target_hashes)
    out = {"of": len(sets), "lost": {label: [0] * ways for label in packs}, "none": {label: 0 for label in packs},
           "normal_lost_alternate_has": [0] * ways, "both_lost_same": [0] * ways, "both_lost_all": 0, "normal_lost_all_alternate_runs": 0}
    for others in sets:
        got = {label: won(base, hashes, target_hashes, others, name) for label, hashes in packs.items()}
        for label in packs:
            for i in range(ways):
                out["lost"][label][i] += 0 if got[label][i] else 1
            out["none"][label] += 0 if any(got[label]) else 1
        for i in range(ways):
            if not got["normal"][i]:
                if got["alternate"][i]:
                    out["normal_lost_alternate_has"][i] += 1
                else:
                    out["both_lost_same"][i] += 1
        if not any(got["normal"]):
            if any(got["alternate"]):
                out["normal_lost_all_alternate_runs"] += 1
            else:
                out["both_lost_all"] += 1
    return out


def merge(a, b):
    if a is None:
        return b
    out = dict(a)
    out["of"] = a["of"] + b["of"]
    for key in ("lost",):
        out[key] = {label: [x + y for x, y in zip(a[key][label], b[key][label])] for label in a[key]}
    out["none"] = {label: a["none"][label] + b["none"][label] for label in a["none"]}
    for key in ("normal_lost_alternate_has", "both_lost_same"):
        out[key] = [x + y for x, y in zip(a[key], b[key])]
    for key in ("both_lost_all", "normal_lost_all_alternate_runs"):
        out[key] = a[key] + b[key]
    return out


def say(title, got, targets):
    names = [t.split("\\")[-1] for t in targets]
    print(f"{title}: {got['of']} folders")
    for label in ("normal", "before", "alternate"):
        print("   %-9s lost %s; no way in at all in %d" % (label, ", ".join("%s in %d" % (n, c) for n, c in zip(names, got["lost"][label])), got["none"][label]))
    print("   where the normal lost a way in, the alternate has it: %s" % ", ".join("%s %d of %d" % (n, has, has + same)
          for n, has, same in zip(names, got["normal_lost_alternate_has"], got["both_lost_same"])))
    print("   both lost the same way in: %s" % ", ".join("%s in %d" % (n, c) for n, c in zip(names, got["both_lost_same"])))
    print("   the normal with no way in at all: the alternate runs in %d, neither runs in %d" % (got["normal_lost_all_alternate_runs"], got["both_lost_all"]))


def main(argv):
    flags = {a for a in argv if a.startswith("--")}
    base_pkg = lookup_sim.find_base_package()
    if not base_pkg:
        raise SystemExit("content.kspkg not found; this needs the installed game (set ACE_GAME_DIR)")
    base = sorted(lookup_sim.read_base_hashes(base_pkg))
    build = build_loader.assemble()
    files, dirs = pk.collect(build)
    targets = [pk.normalize(t) for t in build_loader.TARGETS]
    target_hashes = [pk.path_hash(t) for t in targets]
    name = os.path.basename(build_loader.OUT)
    with open(td.OUT_FILE, encoding="utf-8") as f:
        recorded = json.load(f)
    release, alternate = recorded["release"], recorded["alternate"]
    layout = release.get("layout")
    normal, used = package(files, dirs, targets, int(release["dups"]), name, (layout["salt"], layout["pad"]) if layout else None)
    before, first = package(files, dirs, targets, int(release["dups"]), name)
    other, other_layout = package(files, dirs, targets, int(alternate["dups"]), name)
    print("normal: %d records, padding folder %d count %d%s; before: count %d; alternate: %d records, padding folder %d count %d"
          % (release["dups"], used[0], used[1], " (recorded)" if layout else " (the build's own)", first[1], alternate["dups"], other_layout[0], other_layout[1]))
    packs = {"normal": normal, "before": before, "alternate": other}

    stream = sl.option(flags, "--stream", int(release.get("scenarios", td.DEFAULT_SCENARIOS)))
    select_a, select_b, holdout = td.stream_populations(stream)
    sets = list(select_a) + list(select_b) + list(holdout)
    started = time.time()
    stock = tally(base, packs, target_hashes, sets, name)
    say("the game unchanged (%.0fs)" % (time.time() - started), stock, targets)

    counts = sl.option(flags, "--changed", sl.DEFAULT_CHANGED, lambda text: tuple(int(x) for x in text.split(",")))
    bases = sl.changed_bases(base, counts, sl.option(flags, "--bases", sl.DEFAULT_BASES), sl.SELECT_SEED) \
        + sl.changed_bases(base, counts, sl.option(flags, "--bases", sl.DEFAULT_BASES), sl.HOLDOUT_SEED)
    few = sets[:sl.option(flags, "--folders", sl.DEFAULT_FOLDERS)]
    started = time.time()
    changed = None
    for _, changed_base in bases:
        changed = merge(changed, tally(changed_base, packs, target_hashes, few, name))
    say("%d changed game packages, %d folders each (%.0fs)" % (len(bases), len(few), time.time() - started), changed, targets)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
