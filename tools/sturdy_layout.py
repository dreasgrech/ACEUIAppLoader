#!/usr/bin/env python3
"""
sturdy_layout.py - choose the release package's padding by measurement, not by taking the first that wins.

Padding is what makes the package's overrides win the game's lookup (pack_kspkg.py). The build
takes the SMALLEST padding that wins on a stock install. The paddings that win come in short
runs of neighbours, so the smallest is the edge of its run, and the edge is the first to go when
anything shifts the vector. One thing that shifts it was never measured: the game's own package
changing under the loader. A tool that edits content.kspkg (it adds records for what it
installs) does that, and so does a game update between two of our releases.

Measured 2026-12-25 for 0.30.0 (96 records, padding 85, the first of the run 85 to 89), on 60
folders of the validation stream: on an unchanged game both ways in held in 60 and 60; with 20
and 200 records added to the game's package the menu way in (cohtml.js) held in 52 and 49. A
padding further into the run held in 60 and 59.

What this does, for the count dups.json already holds for the release:

  1. every padding that wins on a stock install with an empty mods folder (one lookup each);
  2. a screen: each of those against changed copies of the game's package, mods folder empty,
     to shortlist a few;
  3. the guard: the first-found padding and the shortlist on the release's own selection
     folders with the game unchanged. A candidate goes on only if it wins at least as many
     folders, and at least as many folders for EACH override, as the first-found one. The
     unchanged game is what nearly every player has, and nothing is traded away from it;
  4. the candidates that pass, and the first-found one, on folders against changed packages;
  5. the best of them is recorded if it beats the first-found one there, with what it scored
     on folders and packages it was not chosen on.

Nothing is recorded when no candidate passes the guard or none is sturdier: the build then
does what it always did. The record is under the release's entry in dups.json, so a new
measurement of the count (tune_dups.py --release --write) drops it, and the build checks the
fingerprint of that entry as before and that the padding named still wins (pack_kspkg.py).

Usage:
  python tools/sturdy_layout.py [--write] [--stream=N] [--changed=20,200,2000] [--bases=K]
                                [--folders=M] [--salts=S] [--max-pad=P] [--shortlist=K] [--beside=<kspkg>;...]

  --write      record the padding chosen in dups.json; without it this only reports
  --stream     folders per population from the validation stream (default: what the release's
               count was measured on). Two populations to choose on, one kept back
  --changed    how many records the changed packages gain (default 20,200,2000)
  --bases      changed packages for each of those, to choose on; as many again are kept back
  --folders    folders each changed package is scored on (default 60)
  --salts      padding folder names to try, 0 to S (default 8, the build's quick search)
  --max-pad    paddings to try under each (default 160, the build's wide search)
  --shortlist  candidates taken to the guard (default 3)
  --beside     packages that replace game files themselves, ";" between them, measured beside the
               loader alone and in folders (default: ACEDOOM's sound package, when it is built).
               A padding that is worse there than the build's own is refused.

Slow: about a second and a half for a folder. The defaults are some hours; it is run once for a
release, after tune_dups.py --release.
"""
import io
import json
import os
import random
import shutil
import sys
import tempfile
import time

import _repos
import build_loader
import pack_kspkg as pk
import tune_dups as td

_repos.add_internals_to_path()
import lookup_sim  # noqa: E402

MODE = "release"
DEFAULT_CHANGED = (20, 200, 2000)
DEFAULT_BASES = 2
DEFAULT_FOLDERS = 60
DEFAULT_SALTS = pk.QUICK_SALT
DEFAULT_MAX_PAD = pk.WIDE_PAD
DEFAULT_SHORTLIST = 3
SELECT_SEED = 20261225
HOLDOUT_SEED = 52216202
SCREEN_SEEDS = 8
# Packages that replace game files themselves, measured beside the loader. The stream's folders hold car mods, which
# only add files; a padding chosen on those alone (count 135, 2026-12-26) lost the menu way in with nothing installed
# but ACEDOOM's sound package, where the build's own padding loses only the HUD page and nobody notices (checked
# against the developer's own mods folder, 2026-12-28).
DEFAULT_BESIDE = (os.path.join(os.path.dirname(_repos.REPO), "ACEDOOM", "dist", "ACEUIAppLoader-doom.kspkg"),)
BESIDE_FOLDERS = 100


def changed_bases(base, counts, per_count, seed):
    """
    Copies of the game's hash set with records added: [(label, hashes, sorted)].

    What a changed package looks like to the lookup is only its hash set, and the hash of a
    path is as good as random, so new records are random 64-bit values not already there.
    Seeded: a measurement says exactly which packages it was taken on.
    """
    have = set(base)
    out = []
    for count in counts:
        for index in range(per_count):
            rng = random.Random(seed * 1000003 + count * 1009 + index)
            extra = set()
            while len(extra) < count:
                value = rng.getrandbits(64)
                if value and value not in have:
                    extra.add(value)
            out.append(("+%d #%d" % (count, index), sorted(list(base) + list(extra))))
    return out


def layout_of(pad_paths):
    """(salt, count) of a padding as lookup_sim.pad_names writes it: the parent's name carries the salt."""
    if not pad_paths:
        return (0, 0)
    parent = pad_paths[0]
    tail = parent[len(lookup_sim.PAD_PARENT):]
    return (int(tail) if tail else 0, len(pad_paths) - 1)


def hashes_of(core, layout):
    """The package's whole hash set under a padding."""
    salt, count = layout
    return list(core) + [pk.path_hash(p) for p in lookup_sim.pad_names(count, salt)]


def wins_alone(base, hashes, target_hashes, package_name):
    """Per override, whether it resolves to the package with nothing else in the mods folder."""
    vector = lookup_sim.merged(base, [(package_name, hashes)])
    got = lookup_sim.resolve(vector, target_hashes)
    return [got[h] == package_name for h in target_hashes]


def winning_layouts(base, core, target_hashes, package_name, salts, max_pad, say=None):
    """Every (salt, count) whose padding makes every override win on this base with an empty mods folder, in the build's search order."""
    found = []
    for salt in range(salts + 1):
        started = time.time()
        here = [(salt, count) for count in range(max_pad + 1)
                if all(wins_alone(base, hashes_of(core, (salt, count)), target_hashes, package_name))]
        found += here
        if say:
            say("  padding folder %d: %d of %d paddings win (%.0fs)" % (salt, len(here), max_pad + 1, time.time() - started))
    return found


def screen(layouts, changed, core, target_hashes, package_name):
    """Each layout against changed packages with an empty mods folder: {layout: (packages with a way in, single wins)}."""
    out = {}
    for layout in layouts:
        hashes = hashes_of(core, layout)
        either = single = 0
        for _, base in changed:
            got = wins_alone(base, hashes, target_hashes, package_name)
            either += 1 if any(got) else 0
            single += sum(got)
        out[layout] = (either, single)
    return out


def shortlist(screened, first, size):
    """The `size` layouts that screened best, the first-found one left out: most packages with a way in, then most single wins, then the build's order."""
    order = sorted((layout for layout in screened if layout != first),
                   key=lambda layout: (-screened[layout][0], -screened[layout][1], layout))
    return order[:size]


def measure(base, hashes, target_hashes, sets, package_name):
    """A layout on folders: {"sets": folders with a way in, "per": folders won for each override, "of": folders}."""
    wins, per = td.score(base, hashes, target_hashes, sets, package_name, "any")
    return {"sets": wins, "per": list(per), "of": len(sets)}


def measure_changed(changed, hashes, target_hashes, sets, package_name):
    """A layout on folders against each changed package, summed."""
    total = {"sets": 0, "per": [0] * len(target_hashes), "of": 0}
    for _, base in changed:
        got = measure(base, hashes, target_hashes, sets, package_name)
        total["sets"] += got["sets"]
        total["per"] = [a + b for a, b in zip(total["per"], got["per"])]
        total["of"] += got["of"]
    return total


def neighbour(path, base):
    """A package that replaces game files, as the lookup sees it: (name, its records, the game files it replaces)."""
    hashes = lookup_sim.read_base_hashes(path)
    have = set(base)
    return (os.path.basename(path), hashes, sorted({h for h in lookup_sim.file_hashes(path) if h in have}))


def beside(base, hashes, target_hashes, sets, package_name, other):
    """
    A layout on folders that all hold `other` as well: the loader's score as `measure` gives it,
    and "theirs", the folders where `other` keeps every game file it replaces. Our padding
    moves the whole table, so it can cost a neighbour a file as well as us.
    """
    name, records, replaced = other
    out = {"sets": 0, "per": [0] * len(target_hashes), "of": len(sets), "theirs": 0}
    for others in sets:
        packages = [(package_name, hashes), (name, records)] + list(others)
        packages.sort(key=lambda p: p[0].upper())
        vector = lookup_sim.merged(base, packages)
        got = lookup_sim.resolve(vector, list(target_hashes) + list(replaced))
        ways = [got[h] == package_name for h in target_hashes]
        out["sets"] += 1 if any(ways) else 0
        out["per"] = [a + (1 if won else 0) for a, won in zip(out["per"], ways)]
        out["theirs"] += 1 if all(got[h] == name for h in replaced) else 0
    return out


def passes_beside(candidate, first):
    """The guard beside a neighbour: no worse for either way in, and the neighbour keeps its files in as many folders."""
    return passes_guard(candidate, first) and candidate["theirs"] >= first["theirs"]


def passes_guard(candidate, first):
    """
    Whether a layout is at least as good as the first-found one on an unchanged game: as many
    folders with a way in, and as many folders for each override. Per override, not in sum: a
    layout that gains on one way in what it loses on the other has lost something for a player
    who depended on the other.
    """
    return candidate["sets"] >= first["sets"] and all(c >= f for c, f in zip(candidate["per"], first["per"]))


def better(a, b):
    """Whether measurement `a` beats `b`: more folders with a way in, then more single wins."""
    return (a["sets"], sum(a["per"])) > (b["sets"], sum(b["per"]))


def choose(first, stock, changed):
    """
    The layout to record, or None for "leave the build as it is".

    `stock` and `changed` map layouts to their measurements; `stock` has the first-found one,
    `changed` has it and every candidate that passed the guard. The sturdiest under change wins,
    and only if it beats the first-found one there: the first-found one is kept on a tie,
    because it is what every release so far was measured with.
    """
    passed = [layout for layout in changed if layout != first and passes_guard(stock[layout], stock[first])]
    if not passed:
        return None
    best = sorted(passed, key=lambda layout: (-changed[layout]["sets"], -sum(changed[layout]["per"]), layout))[0]
    return best if better(changed[best], changed[first]) else None


def confirm_against_a_real_build(build_dir, targets, dups, layout, scored, mods_dir):
    """Pack for real with the padding chosen and check the records written are the ones that were scored (see tune_dups.py)."""
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, os.path.basename(build_loader.OUT))
        quiet = io.StringIO()
        stdout, sys.stdout = sys.stdout, quiet
        try:
            pk.pack(build_dir, out, mods_dir=mods_dir, dups=dups, dup_targets=targets, layout=layout)
        finally:
            sys.stdout = stdout
        written = lookup_sim.read_base_hashes(out)
    if sorted(written) != sorted(scored):
        raise SystemExit(f"the measurement scored {len(scored)} records but a real build writes {len(written)}; "
                         "the two are not planning the same package")
    print(f"confirmed against a real build: {len(written)} records, identical hash set")


def recorded_release(build_dir, targets, dups_file=None):
    """The release's entry in dups.json, which must be for this file set: the count this measures a padding for."""
    dups_file = dups_file or td.OUT_FILE
    if not os.path.exists(dups_file):
        raise SystemExit(f"no {dups_file}: run python tools/tune_dups.py --release --write first")
    with open(dups_file, encoding="utf-8") as handle:
        entry = json.load(handle).get(MODE)
    if not entry:
        raise SystemExit("dups.json has no release measurement: run python tools/tune_dups.py --release --write first")
    files, dirs = pk.collect(build_dir)
    want = pk.paths_fingerprint([rel for rel, _ in files] + list(dirs), [pk.normalize(t) for t in targets])
    if entry.get("fingerprint") != want:
        raise SystemExit(f"the release measurement is for another set of files ({entry.get('fingerprint')} != {want}): "
                         "run python tools/tune_dups.py --release --write first")
    return entry


def record(entry, chosen, measured, dups_file=None):
    """
    Put the padding chosen under the release's entry, or take one that was there away when none is chosen.
    Everything else in the file is left as it is.
    """
    dups_file = dups_file or td.OUT_FILE
    with open(dups_file, encoding="utf-8") as handle:
        recorded = json.load(handle)
    updated = dict(entry)
    updated.pop("layout", None)
    updated.pop("sturdy", None)
    if chosen is not None:
        updated["layout"] = {"salt": chosen[0], "pad": chosen[1]}
    updated["sturdy"] = measured
    recorded[MODE] = updated
    with open(dups_file, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(recorded, handle, indent=2, sort_keys=True)
        handle.write("\n")
    return dups_file


def run(build_dir, targets, entry, stream, changed_counts, bases, folders, salts, max_pad, short, say=print, besides=()):
    """The whole measurement. Returns (layout chosen or None, what was measured, the chosen layout's hashes or None, dups, scratch mods dir is gone)."""
    base_pkg = lookup_sim.find_base_package()
    if not base_pkg:
        raise SystemExit("content.kspkg not found; this needs the installed game (set ACE_GAME_DIR)")
    base = sorted(lookup_sim.read_base_hashes(base_pkg))
    files, dirs = pk.collect(build_dir)
    targets = [pk.normalize(t) for t in targets]
    target_hashes = [pk.path_hash(t) for t in targets]
    package_name = os.path.basename(build_loader.OUT)
    dups = int(entry["dups"])
    paths = [rel for rel, _ in files] + list(dirs) + ([pk.DECOY_PARENT] if dups > 1 else [])
    core = td.candidate_hashes(paths, targets, dups, [])

    scratch = tempfile.mkdtemp(prefix="ace-release-")
    try:
        pad_paths, _ = pk.plan_padding(files, dirs + ([pk.DECOY_PARENT] if dups > 1 else []), None, scratch, package_name,
                                       dups=dups, dup_targets=targets)
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    first = layout_of(pad_paths)
    say(f"{dups} records per override; the build's own padding: folder {first[0]}, count {first[1]}")

    say(f"1. paddings that win on a stock install (folders 0 to {salts}, counts 0 to {max_pad}):")
    winners = winning_layouts(base, core, target_hashes, package_name, salts, max_pad, say)
    if first not in winners:
        winners.append(first)
    say(f"   {len(winners)} in all")

    # with one neighbour that replaces game files and nothing else installed: one lookup a padding, so every padding
    # is asked, and only those that are no worse there than the build's own go on. A way in lost here is lost for
    # everyone who installs just the two.
    neighbours = [neighbour(path, base) for path in besides]
    alone = {}
    for other in neighbours:
        alone[other[0]] = beside(base, hashes_of(core, first), target_hashes, [[]], package_name, other)
        kept = [layout for layout in winners
                if layout == first or passes_beside(beside(base, hashes_of(core, layout), target_hashes, [[]], package_name, other), alone[other[0]])]
        say("1b. beside %s alone (replaces %d game file(s)): the build's own padding keeps ways in %s and leaves it %s; %d of %d paddings are no worse"
            % (other[0], len(other[2]), alone[other[0]]["per"], "its files" if alone[other[0]]["theirs"] else "WITHOUT one of its files", len(kept), len(winners)))
        winners = kept

    screen_bases = changed_bases(base, changed_counts, SCREEN_SEEDS, SELECT_SEED + 1)
    say(f"2. screen: each against {len(screen_bases)} changed packages, mods folder empty")
    screened = screen(winners, screen_bases, core, target_hashes, package_name)
    listed = shortlist(screened, first, short)
    for layout in [first] + listed:
        say("   folder %d count %3d: a way in on %d of %d, %d single wins%s"
            % (layout[0], layout[1], screened[layout][0], len(screen_bases), screened[layout][1], "  (the build's own)" if layout == first else ""))

    select_a, select_b, holdout = td.stream_populations(stream)
    selection = list(select_a) + list(select_b)
    say(f"3. the guard: the game unchanged, {len(selection)} folders")
    stock = {}
    for layout in [first] + listed:
        started = time.time()
        stock[layout] = measure(base, hashes_of(core, layout), target_hashes, selection, package_name)
        say("   folder %d count %3d: %d of %d folders, per override %s%s  (%.0fs)"
            % (layout[0], layout[1], stock[layout]["sets"], stock[layout]["of"], stock[layout]["per"],
               "" if layout == first else ("  passes" if passes_guard(stock[layout], stock[first]) else "  REFUSED: worse for the unchanged game"),
               time.time() - started))

    passed = [layout for layout in listed if passes_guard(stock[layout], stock[first])]

    # the same guard on folders that hold a neighbour too
    near = {}
    for other in neighbours:
        some = selection[:BESIDE_FOLDERS]
        say(f"3b. the guard beside {other[0]}: the game unchanged, {len(some)} folders with it in each")
        near[other[0]] = {}
        for layout in [first] + passed:
            started = time.time()
            got = beside(base, hashes_of(core, layout), target_hashes, some, package_name, other)
            near[other[0]][layout] = got
            say("   folder %d count %3d: %d of %d folders, per override %s, it keeps its files in %d%s  (%.0fs)"
                % (layout[0], layout[1], got["sets"], got["of"], got["per"], got["theirs"],
                   "" if layout == first else ("  passes" if passes_beside(got, near[other[0]][first]) else "  REFUSED: worse beside it"), time.time() - started))
        passed = [layout for layout in passed if passes_beside(near[other[0]][layout], near[other[0]][first])]
    select_bases = changed_bases(base, changed_counts, bases, SELECT_SEED)
    sets = selection[:folders]
    changed = {}
    if passed:
        say(f"4. under change: {len(select_bases)} changed packages, {len(sets)} folders each")
        for layout in [first] + passed:
            started = time.time()
            changed[layout] = measure_changed(select_bases, hashes_of(core, layout), target_hashes, sets, package_name)
            say("   folder %d count %3d: %d of %d folders, per override %s  (%.0fs)"
                % (layout[0], layout[1], changed[layout]["sets"], changed[layout]["of"], changed[layout]["per"], time.time() - started))
    else:
        say("4. no candidate is as good as the build's own padding on an unchanged game: nothing to measure under change")

    chosen = choose(first, {layout: stock[layout] for layout in [first] + passed}, {layout: changed[layout] for layout in changed if layout == first or layout in passed}) if passed else None
    measured = {
        "first": {"salt": first[0], "pad": first[1]},
        "stream": stream, "changed": list(changed_counts), "bases": bases, "folders": len(sets),
        "seeds": {"select": SELECT_SEED, "holdout": HOLDOUT_SEED},
        "stock": {"%d/%d" % layout: stock[layout] for layout in stock},
        "beside": {name: {"alone": alone[name], "folders": {"%d/%d" % layout: got for layout, got in near[name].items()}} for name in near},
        "under_change": {"%d/%d" % layout: changed[layout] for layout in changed},
        "game": build_loader.game_version(None),
    }
    if chosen is None:
        say("\nno padding recorded: " + ("none passed the guard" if not passed else "none was sturdier than the build's own under change"))
        return None, measured, None, dups

    say(f"\nchosen: folder {chosen[0]}, count {chosen[1]}")
    held_bases = changed_bases(base, changed_counts, bases, HOLDOUT_SEED)
    held_sets = list(holdout)[:folders]
    say(f"5. on what it was not chosen on: {len(holdout)} folders unchanged, {len(held_bases)} changed packages on {len(held_sets)} folders")
    unseen = {}
    for layout in (first, chosen):
        hashes = hashes_of(core, layout)
        unseen["%d/%d" % layout] = {"stock": measure(base, hashes, target_hashes, list(holdout), package_name),
                                    "under_change": measure_changed(held_bases, hashes, target_hashes, held_sets, package_name)}
        say("   folder %d count %3d: unchanged %s; under change %s" % (layout[0], layout[1], unseen["%d/%d" % layout]["stock"], unseen["%d/%d" % layout]["under_change"]))
    measured["unseen"] = unseen
    return chosen, measured, hashes_of(core, chosen), dups


def option(flags, name, default, convert=int):
    found = next((a.split("=", 1)[1] for a in flags if a.startswith(name + "=")), None)
    return default if found is None else convert(found)


if __name__ == "__main__":
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    build = build_loader.assemble()
    wanted = list(build_loader.TARGETS)
    release = recorded_release(build, wanted)
    stream = option(flags, "--stream", int(release.get("scenarios", td.DEFAULT_SCENARIOS)))
    counts = option(flags, "--changed", DEFAULT_CHANGED, lambda text: tuple(int(x) for x in text.split(",")))
    chosen, measured, hashes, dups = run(build, wanted, release, stream, counts,
                                         option(flags, "--bases", DEFAULT_BASES), option(flags, "--folders", DEFAULT_FOLDERS),
                                         option(flags, "--salts", DEFAULT_SALTS), option(flags, "--max-pad", DEFAULT_MAX_PAD),
                                         option(flags, "--shortlist", DEFAULT_SHORTLIST),
                                         besides=[path for path in option(flags, "--beside", DEFAULT_BESIDE, lambda text: tuple(p for p in text.split(";") if p)) if os.path.isfile(path)])
    if chosen is not None:
        empty = tempfile.mkdtemp(prefix="ace-release-")
        try:
            confirm_against_a_real_build(build, [pk.normalize(t) for t in wanted], dups, chosen, hashes, empty)
        finally:
            shutil.rmtree(empty, ignore_errors=True)
    if "--write" in flags:
        print(f"wrote {record(release, chosen, measured)} [{MODE}]")
    else:
        print("(re-run with --write to record this for build_loader.py --release)")
