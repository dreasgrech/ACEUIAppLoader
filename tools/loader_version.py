#!/usr/bin/env python3
"""
loader_version.py - which loader is this package?

A program that installs the loader for the player, or a mod whose own package carries a
copy of the loader's files, has to know which loader is in `mods` before it touches it:
replacing a newer one with an older one takes the player's update away, and a package
cannot be told from another release's by its size (the same for every release made for one
game build) or, up to 0.29.1, by its file time.

The package says what it is, and has since 0.24.0, in a file of its own that no other mod
replaces: `uiresources\\ACEUIAppLoaderBuiltIn\\loader.js`. Its first line names the version,

    /* ACEUIAppLoader 0.29.1 -- the library, loaded by our copy of hud.html.

and its last lines the game build the package was made for and how many table records each
of its two replaced files carries (the normal and the alternate download differ in that and
in nothing else):

    ACEUIAppLoader.builtFor = "0.10.2+release.122";
    ACEUIAppLoader.records = 96;

This reads them, for a package or for a release zip. tests/test_loader_tools.py holds the
build to these lines, so a program that reads them itself can rely on them: the three
patterns below are all there is to it, once the file is out of the package. Getting it out
takes a package reader; this tool uses the one in ACEGameInternals, which has to be checked
out beside this repo (docs/building.md).

Usage:
  python tools/loader_version.py [<ACEUIAppLoader.kspkg or release zip>]

With no argument: the package installed in this machine's mods folder. Exit code 0 when it
is a loader package, 1 when it is not one or is not there.
"""
import os
import re
import sys
import tempfile
import zipfile
import zlib

import _repos
import build_loader as bl
import check_with

_repos.add_internals_to_path()
import kspkg  # noqa: E402

# The first line of the bootstrap: the version, at the very start of the file.
HEAD = re.compile(r"\A/\* ACEUIAppLoader (\d+\.\d+\.\d+) -- ")
BUILT_FOR = re.compile(r'^ACEUIAppLoader\.builtFor = "([^"]+)";$', re.MULTILINE)
RECORDS = re.compile(r"^ACEUIAppLoader\.records = (\d+);$", re.MULTILINE)


def identify_text(boot):
    """`{version, game, records}` from the text of the package's bootstrap file, or None when it is not one.

    `game` and `records` are None where the file does not say (a build made without a game
    version, or before the record count was decided)."""
    head = HEAD.match(boot)
    if not head:
        return None
    game = BUILT_FOR.findall(boot)
    records = RECORDS.findall(boot)
    return {"version": head.group(1), "game": game[-1] if game else None,
            "records": int(records[-1]) if records else None}


def identify(path):
    """`{version, game, records}` for a package or a release zip, or None when it is not a loader's."""
    with tempfile.TemporaryDirectory() as scratch:
        try:
            # a zip without the package in it, or a file that is not a zip at all, is not a loader's either
            package = check_with.as_package(path, scratch)
            blob = kspkg.extract(package, bl.BOOT_PATH)
        except (KeyError, OSError, ValueError, RuntimeError, NotImplementedError, zipfile.BadZipFile, zlib.error):
            return None
    if not blob:
        return None
    return identify_text(blob.decode("utf-8", "replace"))


def describe(found):
    """The one line to print."""
    return ("ACE UI App Loader %s, for game %s, %s table record(s) per replaced file"
            % (found["version"], found["game"] or "(not stamped)",
               found["records"] if found["records"] is not None else "an unstated number of"))


def main(argv):
    if len(argv) > 1 or any(a.startswith("--") for a in argv):
        print(__doc__)
        return 1
    path = argv[0] if argv else os.path.join(_repos.mods_dir(), os.path.basename(bl.OUT))
    if not os.path.isfile(path):
        print("not found: " + path)
        return 1
    found = identify(path)
    if not found:
        print("%s is not a loader package: it has no %s that starts with the loader's version line" % (path, bl.BOOT_PATH))
        return 1
    print(describe(found))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
