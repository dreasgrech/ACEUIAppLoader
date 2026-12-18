#!/usr/bin/env python3
"""
check_with.py - will another mod's package and the loader get in each other's way?

The loader replaces two stock files, uiresources/js/cohtml.js and uiresources/hud.html. A
mod whose package replaces either competes for it: the game keeps one copy of a file,
found through one sorted table of every package's records. This replays that lookup for a
STOCK install holding the loader and the given package(s) and nothing else, and says who
ends up with each file both want, and whether each side still works.

It answers "do these two clash", for a mod's author and for a bug report. It does not
answer for one player's folder: other packages in mods tip the same sort. For that, run
post_update.py on the machine, or read the "ways in" line the loader logs on the HUD.

Usage:
  python tools/check_with.py <other.kspkg> [<another.kspkg> ...] [--loader=<kspkg or release zip>]

  --loader   the loader package to check against; may be given more than once. Default: the
             newest release in dist/, both its normal and its alternate zip.

Exit code 0 when the loader still runs (at least one of its two files resolves to it) with
every loader package checked, 2 when it does not with one of them, 1 for a usage error.
"""
import glob
import os
import re
import sys
import tempfile
import zipfile

import _repos
import build_loader as bl
import pack_kspkg as pk

_repos.add_internals_to_path()
import kspkg  # noqa: E402
import lookup_sim  # noqa: E402

LOADER_NAME = os.path.basename(bl.OUT)
GAME = "base"      # lookup_sim's name for content.kspkg, the game's own package
ZIP_MEMBER = "mods/" + LOADER_NAME
DIST_DIR = os.path.join(_repos.REPO, "dist")
MAX_LISTED = 12


def version_key(name):
    """Sort key for a release zip's name by its loader version, numerically (0.9.0 before 0.10.0)."""
    m = re.search(r"-(\d+(?:\.\d+)+)-", name)
    return tuple(int(part) for part in m.group(1).split(".")) if m else ()


def newest_release_zips(dist_dir=DIST_DIR):
    """The normal and alternate zips of the highest loader version in dist/, normal first."""
    zips = [z for z in glob.glob(os.path.join(dist_dir, "ACEUIAppLoader-*.zip")) if version_key(os.path.basename(z))]
    if not zips:
        return []
    top = max(version_key(os.path.basename(z)) for z in zips)
    return sorted((z for z in zips if version_key(os.path.basename(z)) == top), key=lambda z: ("-alternate" in z, z))


def as_package(path, scratch):
    """A loader package on disk for `path`: itself, or the one inside a release zip, unpacked to `scratch`."""
    if not path.lower().endswith(".zip"):
        return path
    with zipfile.ZipFile(path) as z:
        out_dir = os.path.join(scratch, os.path.splitext(os.path.basename(path))[0])
        os.makedirs(out_dir, exist_ok=True)
        out = os.path.join(out_dir, LOADER_NAME)
        with z.open(ZIP_MEMBER) as src, open(out, "wb") as dst:
            while True:
                block = src.read(1 << 20)
                if not block:
                    break
                dst.write(block)
    return out


def paths_by_hash(package):
    """{hash: path} for the files of a package, to name what a hash is in the report."""
    return {entry.hash: path for path, entry in kspkg.read_entries(package).items()}


def verdict(base_hashes, loader, others, targets=bl.TARGETS):
    """
    Replay the lookup for content.kspkg + the loader + `others`, added in the game's order.

    `loader` and each of `others` are (name, every table hash, file hashes only). Returns
      ways:    [(target path, name of the package that ends up with it)]
      runs:    the loader has at least one of its ways in
      menus:   it has cohtml.js, the way in that also covers the menu pages
      others:  {name: [(hash, winner)]} for each DISTINCT stock file that package replaces
      shared:  hashes of stock files both the loader and another package replace
    """
    base = set(base_hashes)
    packages = [loader] + list(others)
    order = lookup_sim.scan_order([name for name, _, _ in packages])
    by_name = {name: (table, files) for name, table, files in packages}
    vector = lookup_sim.merged(sorted(base), [(name, by_name[name][0]) for name in order])
    target_hashes = [pk.path_hash(t) for t in targets]
    owners = lookup_sim.resolve(vector, target_hashes)
    ways = [(pk.normalize(t), owners[pk.path_hash(t)]) for t in targets]
    loader_name = loader[0]
    replaced = {}
    for name, _, files in others:
        distinct = sorted({h for h in files if h in base})
        won = lookup_sim.resolve(vector, distinct) if distinct else {}
        replaced[name] = [(h, won[h]) for h in distinct]
    loader_files = {h for h in loader[2] if h in base}
    shared = sorted({h for rows in replaced.values() for h, _ in rows if h in loader_files})
    return {
        "ways": ways,
        "runs": any(winner == loader_name for _, winner in ways),
        "menus": owners[pk.path_hash(bl.HOST_PATH)] == loader_name,
        "others": replaced,
        "shared": shared,
    }


def who(winner):
    """A package name as the report says it."""
    return {LOADER_NAME: "the loader", GAME: "the game's own copy"}.get(winner, winner)


def describe(result, loader_label, names=None):
    """The lines to print for one loader package; `names` maps a hash to a path where known."""
    names = names or {}
    lines = [f"with {loader_label}:"]
    for path, winner in result["ways"]:
        lines.append(f"  {path}: {who(winner)}")
    if not result["runs"]:
        lines.append("  => the loader does NOT run: it lost both of its files")
    elif not result["menus"]:
        lines.append("  => the loader runs in the car only: no UI APPS tab, no apps on menu pages")
    else:
        lines.append("  => the loader runs, on the menus and in the car")
    for name, rows in result["others"].items():
        if not rows:
            lines.append(f"  {name}: replaces no stock file, so nothing here can affect it")
            continue
        kept = [h for h, winner in rows if winner == name]
        lines.append(f"  {name}: replaces {len(rows)} stock file(s), {len(kept)} still resolve to it")
        lost = [(h, winner) for h, winner in rows if winner != name]
        for h, winner in lost[:MAX_LISTED]:
            lines.append(f"      lost {names.get(h, hex(h))} to {who(winner)}")
        if len(lost) > MAX_LISTED:
            lines.append(f"      ... and {len(lost) - MAX_LISTED} more")
    if result["shared"]:
        both = ", ".join(names.get(h, hex(h)) for h in result["shared"])
        lines.append(f"  both replace: {both}. One of them always loses each of these; the mod should leave them out when the loader is installed (docs/existing-mods.md)")
    if any(winner == GAME for rows in result["others"].values() for _, winner in rows):
        lines.append("  a file lost to the game's own copy is not the loader's doing: a single record for a replaced file loses that sort about half the time")
    else:
        lines.append("  no stock file is replaced by both: they do not compete")
    return lines


def read(package, name=None):
    """(name, every table hash, file hashes) for a package on disk."""
    return (name or os.path.basename(package), lookup_sim.read_base_hashes(package), lookup_sim.file_hashes(package))


def main(argv):
    loaders = [a.split("=", 1)[1] for a in argv if a.startswith("--loader=")]
    others = [a for a in argv if not a.startswith("--")]
    unknown = [a for a in argv if a.startswith("--") and not a.startswith("--loader=")]
    if not others or unknown:
        print(__doc__.strip())
        return 1
    missing = [p for p in others + loaders if not os.path.isfile(p)]
    if missing:
        print("not found: " + ", ".join(missing))
        return 1
    loaders = loaders or newest_release_zips()
    if not loaders:
        print(f"no loader package given and no release zip in {DIST_DIR}; pass --loader=<kspkg or zip>")
        return 1
    clash = [p for p in others if os.path.basename(p).upper() == LOADER_NAME.upper()]
    if clash:
        print(f"{clash[0]} is named like the loader's own package; give the other mod's package")
        return 1
    base = lookup_sim.read_base_hashes(lookup_sim.find_base_package())
    other_rows = [read(p) for p in others]
    names = {}
    for p in others:
        names.update(paths_by_hash(p))
    print(f"stock install + the loader + {', '.join(os.path.basename(p) for p in others)}")
    ok = True
    with tempfile.TemporaryDirectory() as scratch:
        for path in loaders:
            package = as_package(path, scratch)
            result = verdict(base, read(package, LOADER_NAME), other_rows)
            ok = ok and result["runs"]
            print("\n".join(describe(result, os.path.basename(path), names)))
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
