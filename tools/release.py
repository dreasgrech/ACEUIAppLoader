#!/usr/bin/env python3
"""
release.py - build the download other people will install, and nothing else by mistake.

The package on this machine is tuned for THIS mods folder (build_loader.py without
--release plans the padding against the packages installed here, and dups.json records a
different count for it). `dist/ACEUIAppLoader.kspkg` is whatever build ran last, so a
release taken from there can be the wrong one without anything saying so. This does the
release build the one right way and wraps it the one right way:

  1. refuses a dirty working tree (a release is a commit, not a moment);
  2. runs every test suite (tools/run_tests.py);
  3. builds with --release --dups=auto, which plans for a stock install and refuses a
     duplicate-count measurement taken for another file set;
  4. writes dist/ACEUIAppLoader-<version>-<game build>.zip, laid out as the contents of
     `Saved Games\\ACE`, and prints its SHA-256; then the same again for the ALTERNATE
     package (--alternate: the same files with the other measured record count, which loses
     the game's lookup on different folders), as ...-alternate.zip:

         mods/
           ACEUIAppLoader.kspkg
           uiresources/
             ACEUIAppLoader/
               PUT APPS HERE.txt

The zip carries the version; the package inside keeps its exact name, because the padding
was planned under that name and the scan order depends on it. The apps folder is created
empty so a player sees where apps go, and the note in it says what an app download is.
Every app zip has the same root, so every download installs the same way: drag `mods`
(and, for an app, `Video`) into `Saved Games\\ACE`, merge.

Then, before uploading: install the package from that zip here, launch once, and run
check_ingame_log.py; the log should carry no "Text transformation" and no "alignItems"
warnings (docs/building.md, Releasing).

Usage:
  python tools/release.py [--skip-tests] [--allow-dirty] [--allow-tagged]
"""
import datetime
import hashlib
import os
import re
import subprocess
import sys
import zipfile

import _repos
import build_loader as bl
import install_app

KNOWN_FLAGS = {"--skip-tests", "--allow-dirty", "--allow-tagged"}

# Inside the zip: the game's mods folder, and the loose apps root the loader reads.
ZIP_MODS = "mods"
ZIP_PACKAGE = ZIP_MODS + "/" + os.path.basename(bl.OUT)
ZIP_APPS_DIR = ZIP_MODS + "/" + install_app.APPS_SUBDIR.replace(os.sep, "/")
ZIP_NOTE = ZIP_APPS_DIR + "/PUT APPS HERE.txt"

APPS_NOTE = """This folder is where UI apps for the ACE UI App Loader live.

You do not put anything in here by hand. Each app is its own download: a zip laid out
like this one, which you extract into Saved Games\\ACE the same way. It puts a folder in
here and a small, completely empty marker file in Saved Games\\ACE\\Video, and the app
needs BOTH to appear in the drawer. The marker is how the game tells the loader the app
exists; a folder on its own is not seen.

Apps and the loader: https://github.com/dreasgrech/ACEUIAppLoader#apps

The loader ignores this file.
"""


def dirty_files():
    """Paths git reports as modified or untracked, or [] when the tree is clean."""
    out = subprocess.run(["git", "status", "--porcelain"], cwd=_repos.REPO, capture_output=True, text=True)
    if out.returncode != 0:
        raise SystemExit("git status failed: " + out.stderr.strip())
    return [line for line in out.stdout.splitlines() if line.strip()]


def tagged(version):
    """
    True when git already has the tag of this version on ANOTHER commit than the one being built:
    a release under that name has been made, and this tree is not it. The tagged commit itself may
    be built again (tag first and build after, or build that release's zips anew). Only tags this
    clone knows are seen: one made on GitHub and not fetched is not.
    """
    tag = "v" + version
    out = subprocess.run(["git", "tag", "--list", tag], cwd=_repos.REPO, capture_output=True, text=True)
    if out.returncode != 0:
        raise SystemExit("git tag failed: " + out.stderr.strip())
    if tag not in out.stdout.split():
        return False
    commits = []
    for ref in (tag + "^{commit}", "HEAD"):
        found = subprocess.run(["git", "rev-parse", ref], cwd=_repos.REPO, capture_output=True, text=True)
        if found.returncode != 0:
            raise SystemExit("git rev-parse " + ref + " failed: " + found.stderr.strip())
        commits.append(found.stdout.strip())
    return commits[0] != commits[1]


def release_name(version, game, alternate=False):
    """`ACEUIAppLoader-0.24.0-0.9.1+release.6.zip`, or `...-alternate.zip`: the loader version and the game build it was made for."""
    return f"ACEUIAppLoader-{version}-{game or 'unknown-game'}{'-alternate' if alternate else ''}.zip"


# Every entry of a zip carries one fixed timestamp, so the zip's checksum depends on the commit
# alone: two builds of the same commit give the same bytes, and a published checksum can be
# checked by anyone rebuilding from source (the package itself is reproducible already).
# An app's zip carries this one; the loader's carries its release's own (release_stamp).
ZIP_TIMESTAMP = (1980, 1, 1, 0, 0, 0)

CHANGELOG = os.path.join(_repos.REPO, "CHANGELOG.md")
HOURS = 24
MINUTES = 60
ALTERNATE_SECOND = 30
# what a zip entry can hold
ZIP_FIRST_YEAR = 1980
ZIP_LAST_YEAR = 2107


def release_stamp(version, alternate=False, changelog=None):
    """
    The timestamp the loader's release zip carries: one of its own for every release and for
    each of its two packages, still decided by the commit alone.

    The package is the same size in every release for one game build, and with one fixed
    timestamp it also came out of every zip with the same file time. A mod that watches the
    mods folder by name, size and time (Vita Corsa 0.7.3 does, to know when to rebuild the
    package it keeps a copy of the loader's cohtml.js in) then cannot see that the loader was
    updated, or swapped for the alternate package, and goes on running its older copy.

    The date is the release's own, from its CHANGELOG heading; two releases can share a day
    (0.29.0 and 0.29.1 did), so the time of day is the version: hour = minor, minute = patch,
    and the alternate package 30 seconds after the normal one. The stamps differ; they are not
    in order (the hour and the minute wrap, and a normal package is "earlier" than its
    alternate), so they say "another package", never "a newer one".
    """
    # resolved here rather than in the signature, where it would be bound once at import
    with open(changelog or CHANGELOG, encoding="utf-8") as f:
        text = f.read()
    heading = re.search(r"^## " + re.escape(version) + r"[ \t]+\S+[ \t]+(\d{4})-(\d{2})-(\d{2})[ \t]*$", text, re.MULTILINE)
    if not heading:
        raise SystemExit(f"CHANGELOG.md has no '## {version} — YYYY-MM-DD' heading; a release is dated by it")
    year, month, day = (int(heading.group(i)) for i in (1, 2, 3))
    try:
        datetime.date(year, month, day)
    except ValueError as e:
        raise SystemExit(f"CHANGELOG.md dates {version} {heading.group(1)}-{heading.group(2)}-{heading.group(3)}, which is not a date ({e})")
    if not ZIP_FIRST_YEAR <= year <= ZIP_LAST_YEAR:
        raise SystemExit(f"CHANGELOG.md dates {version} in {year}; a zip holds {ZIP_FIRST_YEAR} to {ZIP_LAST_YEAR}")
    parts = [int(p) for p in re.findall(r"\d+", version)]
    minor = parts[1] if len(parts) > 1 else 0
    patch = parts[2] if len(parts) > 2 else 0
    return (year, month, day, minor % HOURS, patch % MINUTES, ALTERNATE_SECOND if alternate else 0)


def entry(name, stamp=ZIP_TIMESTAMP):
    info = zipfile.ZipInfo(name, date_time=stamp)
    info.compress_type = zipfile.ZIP_DEFLATED
    return info


def write_zip(dest, items, stamp=ZIP_TIMESTAMP):
    """Write `items` = [(published path, bytes)] as a reproducible zip; returns dest. release_app.py uses it too."""
    os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
    with zipfile.ZipFile(dest, "w", compresslevel=9) as z:
        for path, blob in items:
            z.writestr(entry(path, stamp), blob)
    return dest


def zip_release(package, dest, stamp=ZIP_TIMESTAMP):
    """Write the release zip around a built package; returns dest. The layout is the module's docstring."""
    with open(package, "rb") as f:
        blob = f.read()
    return write_zip(dest, [(ZIP_PACKAGE, blob), (ZIP_NOTE, APPS_NOTE.replace("\n", "\r\n"))], stamp)


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main(argv):
    unknown = sorted(a for a in argv if a not in KNOWN_FLAGS)
    if unknown:
        print(__doc__)
        raise SystemExit("unknown option(s): " + ", ".join(unknown))

    dirty = dirty_files()
    if dirty and "--allow-dirty" not in argv:
        raise SystemExit("the working tree is not clean; commit first (or --allow-dirty to build anyway):\n  "
                         + "\n  ".join(dirty))

    # zips named after a version that is already out would pass for that release with other contents
    if tagged(bl.read_version()) and "--allow-tagged" not in argv:
        raise SystemExit("v%s is already tagged, on another commit than this one: raise VERSION (and src/ACEUIAppLoader.core.js, "
                         "and date its CHANGELOG heading) before building a release, or --allow-tagged to build under that "
                         "name all the same" % bl.read_version())

    # asked first: the zips are dated by the release's CHANGELOG heading, and finding it missing
    # after the suites and the first build would be several minutes too late
    for alternate in (False, True):
        release_stamp(bl.read_version(), alternate)

    if "--skip-tests" not in argv:
        print("running every suite...", flush=True)
        tests = subprocess.run([sys.executable, os.path.join(_repos.REPO, "tools", "run_tests.py")], cwd=_repos.REPO)
        if tests.returncode != 0:
            raise SystemExit("tests failed; not building a release from this tree")

    for alternate in (False, True):
        print(f"\nbuilding the {'alternate' if alternate else 'primary'} package for a stock install...", flush=True)
        build = subprocess.run([sys.executable, os.path.join(_repos.REPO, "tools", "build_loader.py"),
                                "--alternate" if alternate else "--release", "--dups=auto"], cwd=_repos.REPO)
        if build.returncode != 0:
            raise SystemExit("the release build failed")
        stamp = release_stamp(bl.read_version(), alternate)
        dest = zip_release(bl.OUT, os.path.join(os.path.dirname(bl.OUT),
                                                release_name(bl.read_version(), bl.game_version(), alternate)), stamp)
        print(f"\nrelease: {dest} ({os.path.getsize(dest) // 1024} KB)")
        print("stamped: %04d-%02d-%02d %02d:%02d:%02d (the file time the package gets when extracted)" % stamp)
        print(f"sha256:  {sha256(dest)}")
        print("inside:  " + ", ".join(zipfile.ZipFile(dest).namelist()))
    print("\nnote: dist/ACEUIAppLoader.kspkg is now the ALTERNATE build; the zips hold each package under its own name")
    print("next: extract the primary zip into Saved Games\\ACE here (merge), launch once, python tools/check_ingame_log.py")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
