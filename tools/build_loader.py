#!/usr/bin/env python3
"""
build_loader.py - build the ACEUIAppLoader package.

1. Extract the stock `uiresources/js/cohtml.js` from the installed content.kspkg
   (never committed; it is Kunos'/Coherent's file).
2. Append the library files in LIB_ORDER (src/ACEUIAppLoader.*.js) to it
   -> build/uiresources/js/cohtml.js. The order matters: core defines the
   namespace, console hooks console.* before the stock bundle runs, loader
   comes second to last and starts loading apps once the DOM exists, and the
   drawer comes last because it registers an ACEUIAppLoader.ready callback.
3. Copy the bundled apps -- the developer tools in apps/, the manifest-listed files
   and nothing else -- to build/uiresources/ACEUIAppLoaderBuiltIn/<name>/, and write the
   index the loader reads, ACEUIAppLoaderBuiltIn/apps.json. They go in as NEW paths, which
   always resolve whatever the package layout turns out to be; only cohtml.js is an
   override. They are deliberately not at the installed apps' path: loose files never
   beat packed files, so a bundled app there could never be overridden, and iterating on
   one with install_app.py would silently do nothing.
4. Pack build/ with tools/pack_kspkg.py (which adds the padding that makes this
   single override win the game's lookup) -> dist/ACEUIAppLoader.kspkg.
5. --install copies it to the game's mods folder.

Usage:
  python tools/build_loader.py [--install] [--no-verify] [--no-apps] [--no-host]
                               [--release] [--dups=N|auto]

  --install   copy the result into the game's mods folder
  --no-verify skip re-reading the package to check every entry against its source
  --no-apps   build the library alone, without the developer apps in apps/
  --no-host   leave out the cohtml.js override, so the HUD page is the only way in
  --release   plan the padding for a STOCK install instead of this machine's apps
              folder -- what a package other people will install has to be built for
  --alternate the second release package: same files, the record count dups.json holds
              under "alternate" (tune_dups.py --alternate). Implies --release. Packages
              that differ only in record count lose the game's lookup on disjoint folders,
              so a player whose folder beats one is handed the other.
  --dups=N    write N table records for each override instead of one, so the game's
              merged vector holds N of ours against the base package's single record.
              `auto` reads the measurement in dups.json. See pack_kspkg.py for why this
              matters and tune_dups.py for why N has to be measured rather than chosen.
"""
import json
import os
import re
import shutil
import sys
import tempfile

import _repos
import install_app

_repos.add_internals_to_path()
import kspkg  # noqa: E402
import pack_kspkg as pk  # noqa: E402

HOST_PATH = "uiresources/js/cohtml.js"
# The second way in. Every stock page loads cohtml.js, and the page itself is a file in
# content.kspkg too, so overriding it is a SECOND, independent tie for the same library --
# and the script it adds sits at a new path, which always resolves whatever the merged
# layout turns out to be. The loader runs if either tie falls our way.
PAGE_PATH = "uiresources/hud.html"
BOOT_PATH = "uiresources/ACEUIAppLoaderBuiltIn/loader.js"
PAGE_ANCHOR = "<script src='js/cohtml.js'></script>"
PAGE_TAG = "<script src='ACEUIAppLoaderBuiltIn/loader.js'></script>"
TARGETS = (HOST_PATH, PAGE_PATH)   # the overrides that carry duplicate records
APPS_DIR = os.path.join(_repos.REPO, "apps")
BUILTIN_PATH = "uiresources/ACEUIAppLoaderBuiltIn"
BUILTIN_INDEX = "apps.json"
SRC_DIR = os.path.join(_repos.REPO, "src")
LIB_ORDER = [
    "ACEUIAppLoader.core.js",
    "ACEUIAppLoader.console.js",
    "ACEUIAppLoader.dom.js",
    "ACEUIAppLoader.keys.js",
    "ACEUIAppLoader.scroll.js",
    "ACEUIAppLoader.persist.js",
    "ACEUIAppLoader.panel.js",
    "ACEUIAppLoader.loop.js",
    "ACEUIAppLoader.input.js",
    "ACEUIAppLoader.shared.js",
    "ACEUIAppLoader.game.js",
    "ACEUIAppLoader.dialog.js",
    "ACEUIAppLoader.nav.js",
    "ACEUIAppLoader.notify.js",
    "ACEUIAppLoader.pages.js",
    "ACEUIAppLoader.loader.js",
    "ACEUIAppLoader.drawer.js",
    "ACEUIAppLoader.window.js",
    "ACEUIAppLoader.settings.js",
    "ACEUIAppLoader.names.js",
    "ACEUIAppLoader.uiapps.js",
]
BUILD_DIR = os.path.join(_repos.REPO, "build")
OUT = os.path.join(_repos.REPO, "dist", "ACEUIAppLoader.kspkg")
DUPS_FILE = os.path.join(_repos.REPO, "dups.json")


def read_version():
    with open(os.path.join(_repos.REPO, "VERSION"), encoding="utf-8") as f:
        return f.read().strip()


def marker(name):
    return f"\n\n/* ---- {name} (ACEUIAppLoader {read_version()}, appended by ACEUIAppLoader/tools/build_loader.py) ---- */\n"


GAME_VERSION_RE = re.compile(rb"\d+\.\d+\.\d+\+release\.\d+")


def game_version(game_dir=None):
    """
    The version the game reports for itself, read out of the exe.

    There is no version resource on it and no version file beside it, but the string the
    game logs at startup is a literal in the binary and appears exactly once. An ambiguous
    or missing match returns "", because no stamp is better than a wrong one.
    """
    exe = os.path.join(game_dir or _repos.game_dir(), "AssettoCorsaEVO.exe")
    if not os.path.exists(exe):
        return ""
    with open(exe, "rb") as f:
        found = sorted({m.group().decode("ascii") for m in GAME_VERSION_RE.finditer(f.read())})
    return found[0] if len(found) == 1 else ""


VIA_HOST = "cohtml"
VIA_PAGE = "page"


def stamp(version, via=""):
    """
    Records the game build the package was made for, so the loader can say so when the
    game has moved on. Appended after the library, and read in loader.start() -- which runs
    on DOMContentLoaded, by which time this line has been parsed.

    `via` records which of the two ways in this copy of the library is, so the loader's log
    can say which of them reached the page (either is enough; a folder of other mods can
    cost one of them, and so can another mod that replaces the same file).
    """
    out = ""
    if version:
        out += ("\n\n/* the game build this package was made for; the loader compares it with\n"
                "   ModelUIState.game_version and says so when they differ */\n"
                f'ACEUIAppLoader.builtFor = "{version}";\n')
    if via:
        out += f'\n/* which way in this copy is */\nACEUIAppLoader.via = "{via}";\n'
    return out


def stamp_records(build_dir, dups, with_host=True):
    """
    Append `ACEUIAppLoader.records = N;` to both artefacts, so the loader's boot line says
    which package a player has -- the primary and the alternate differ in nothing a log
    could otherwise show. Written after the count is decided, which is after assemble().
    For the bootstrap it goes inside the guard, before the closing `}());`.
    """
    line = f"\n/* how many table records each override carries; the primary and the alternate release differ here */\nACEUIAppLoader.records = {int(dups)};\n"
    if with_host:
        with open(os.path.join(build_dir, *HOST_PATH.split("/")), "ab") as f:
            f.write(line.encode("utf-8"))
    boot = os.path.join(build_dir, *BOOT_PATH.split("/"))
    with open(boot, encoding="utf-8") as f:
        text = f.read()
    tail = "\n}());\n"
    if not text.endswith(tail):
        raise SystemExit(f"{BOOT_PATH} does not end with the guard's closing line")
    with open(boot, "w", encoding="utf-8", newline="\n") as f:
        f.write(text[:-len(tail)] + line.rstrip("\n") + tail)


def library_sources():
    """[(file name, text)] in load order; checks the version constant and that nothing is missing."""
    version = read_version()
    out = []
    for name in LIB_ORDER:
        path = os.path.join(SRC_DIR, name)
        if not os.path.exists(path):
            raise SystemExit(f"missing library file {path}")
        with open(path, encoding="utf-8") as f:
            out.append((name, f.read()))
    core = dict(out)["ACEUIAppLoader.core.js"]
    if f'const VERSION = "{version}";' not in core:
        raise SystemExit(f"src/ACEUIAppLoader.core.js VERSION does not match VERSION file ({version})")
    unlisted = sorted(n for n in os.listdir(SRC_DIR) if n.endswith(".js") and n not in LIB_ORDER)
    if unlisted:
        raise SystemExit(f"src/ has files not in LIB_ORDER: {unlisted}")
    return out


def bundled_apps(apps_dir=APPS_DIR):
    """[(shipped folder, info)] for every app under apps/, in load order (by name).

    The manifest is read through install_app, so a bundled app is held to exactly the
    rules a loose one is: known keys only, a version, listed files that exist, and a
    folder whose name is the app's.
    """
    out = []
    for name in sorted(os.listdir(apps_dir) if os.path.isdir(apps_dir) else []):
        app = os.path.join(apps_dir, name)
        folders = [d for d in sorted(os.listdir(app))
                   if os.path.isfile(os.path.join(app, d, install_app.APP_FILE))] if os.path.isdir(app) else []
        if not folders:
            continue
        if len(folders) > 1:
            raise SystemExit(f"{app} holds more than one app folder: {folders}")
        src = os.path.join(app, folders[0])
        out.append((src, install_app.load_app_info(src)))
    return out


def copy_apps(build_dir, apps_dir=APPS_DIR):
    """The listed files, the index the loader reads, and nothing else."""
    apps = bundled_apps(apps_dir)
    root = os.path.join(build_dir, *BUILTIN_PATH.split("/"))
    index = []
    os.makedirs(root, exist_ok=True)
    for src, info in apps:
        dest = os.path.join(root, info["name"])
        files = [install_app.APP_FILE]
        for key in ("scripts", "styles", "files"):
            files.extend(info.get(key, []))
        os.makedirs(dest, exist_ok=True)
        for rel in files:
            shutil.copyfile(os.path.join(src, rel), os.path.join(dest, rel))
        index.append({"name": info["name"], "version": info["version"],
                      "title": info.get("title", info["name"]), "developer": bool(info.get("developer"))})
        print(f"bundled app {info['name']} {info['version']}: {len(files)} file(s)")
    with open(os.path.join(root, BUILTIN_INDEX), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"apps": index}, f, indent=2)
        f.write("\n")
    return index


BRAND = "dreasgrech/ACEUIAppLoader"
# The strip the bootstrap puts on the HUD when the library running is another version than
# this package's: the attribute that marks it, and how long it stays when nobody clicks it.
VERSIONS_NOTICE_ATTR = "data-aceuiapploader-versions"
VERSIONS_NOTICE_MS = 30000


def boot_guard(version):
    """
    The opening of the bootstrap: leave when the library is on the page already.

    "Already" is the library itself, not anything under its name: another mod can put a
    stand-in there (Paddock 1.0.4's own menu loader defines `window.ACEUIAppLoader` with the
    five calls its app needs, on every page), and the first guard, `if (window.ACEUIAppLoader)`,
    took that for the library and left the HUD with no loader at all. The library is told by
    its brand (0.29.1 on) or by the shape every release under this name has had since 0.22.0
    (`VERSION`, `loader`, `app`); a copy of an older release in another mod's package must
    still count, or the library would load twice and start every app twice.

    When the library that is there is another version than this package's, both are logged:
    it came from a file this package did not put there.
    And said on the HUD, by this file itself, in a strip at the foot of the screen: the
    library that runs is the other copy, usually an older one, and has no way to know. A
    player who updated the loader and still runs the old one (Vita Corsa 0.7.3 keeps a copy
    of cohtml.js in its own package and did not see the update) otherwise sees nothing at
    all. It cannot help when the whole package was replaced with an older one: then this file
    is the older one too. Gone with a click or after VERSIONS_NOTICE_MS, and not shown again
    in that game session once it went either way (localStorage dies with the game); a page
    that reloads before then shows it again.
    """
    return ("/* ACEUIAppLoader %(v)s -- the library, loaded by our copy of hud.html.\n"
            "   Does nothing when the cohtml.js override already won its tie. */\n"
            "(function () {\n"
            "    const there = window.ACEUIAppLoader;\n"
            "\n"
            "    // the library itself, of any release; not another mod's stand-in under the same name\n"
            "    if (there && (there.BRAND === \"%(b)s\" || (typeof there.VERSION === \"string\" && Boolean(there.loader) && typeof there.app === \"function\"))) {\n"
            "        there.pageRoute = true;\n"
            "        there.pageCopy = \"%(v)s\";\n"
            "\n"
            "        if (there.VERSION !== \"%(v)s\") {\n"
            "            console.log(\"[ACEUIAppLoader] two versions of the loader are installed: this page runs \" + there.VERSION\n"
            "                + \" from another js/cohtml.js, and this package is %(v)s (another mod's package carries a copy of the loader's files, or an older loader package was left in mods)\");\n"
            "\n"
            "            // on the HUD as well, once per game session: the library that is running is the other copy,\n"
            "            // which knows nothing of this one, so this file has to say it itself\n"
            "            const SAID_KEY = \"aceuiapploader.versions.said\";\n"
            "            const pair = there.VERSION + \" / %(v)s\";\n"
            "            const said = function () {\n"
            "                try { return localStorage.getItem(SAID_KEY) === pair; } catch (ignore) { return false; }\n"
            "            };\n"
            "            // which of the two is the older: number by number, as far as three places\n"
            "            const runningIsOlder = function () {\n"
            "                const running = String(there.VERSION).split(\".\");\n"
            "                const mine = \"%(v)s\".split(\".\");\n"
            "                let i;\n"
            "\n"
            "                for (i = 0; i < 3; i += 1) {\n"
            "                    const step = (parseInt(running[i], 10) || 0) - (parseInt(mine[i], 10) || 0);\n"
            "\n"
            "                    if (step !== 0) { return step < 0; }\n"
            "                }\n"
            "\n"
            "                return true;\n"
            "            };\n"
            "            const say = function () {\n"
            "                if (!document.body || said() || document.querySelector(\"[%(a)s]\")) { return; }\n"
            "\n"
            "                const notice = document.createElement(\"div\");\n"
            "                // said, for this game session, once it has had its time or was clicked away: a page that\n"
            "                // reloads before then (Escape and resume) took the strip with it, and shows it again\n"
            "                const off = function () {\n"
            "                    if (notice.parentNode) { notice.parentNode.removeChild(notice); }\n"
            "\n"
            "                    try { localStorage.setItem(SAID_KEY, pair); } catch (ignore) { /* no storage: it is said again on the next HUD load */ }\n"
            "                };\n"
            "\n"
            "                notice.setAttribute(\"%(a)s\", \"\");\n"
            "                notice.textContent = runningIsOlder()\n"
            "                    ? \"Two versions of ACE UI App Loader are installed and the older one, \" + there.VERSION + \", is running (the other is %(v)s).\"\n"
            "                        + \" Another mod's package carries its own copy of the loader, or an older loader package is still in Saved Games\\\\ACE\\\\mods.\"\n"
            "                        + \" Run that mod's setup again, or delete the older package. Click to dismiss.\"\n"
            "                    : \"Two versions of ACE UI App Loader are installed: \" + there.VERSION + \" is running, and an older one, %(v)s, is still in Saved Games\\\\ACE\\\\mods.\"\n"
            "                        + \" Install the current loader, or delete the older package. Click to dismiss.\";\n"
            "                notice.style.position = \"fixed\";\n"
            "                notice.style.left = \"0\";\n"
            "                notice.style.right = \"0\";\n"
            "                notice.style.bottom = \"0\";\n"
            "                notice.style.padding = \"0.5rem 1rem\";\n"
            "                notice.style.background = \"#bd0000\";\n"
            "                notice.style.color = \"#fff\";\n"
            "                notice.style.fontFamily = \"var(--font-family-main)\";\n"
            "                notice.style.fontSize = \"0.8rem\";\n"
            "                notice.style.textAlign = \"center\";\n"
            "                notice.style.zIndex = \"9500\";\n"
            "                notice.style.cursor = \"pointer\";\n"
            "                notice.addEventListener(\"click\", off);\n"
            "                document.body.appendChild(notice);\n"
            "                window.setTimeout(off, %(ms)d);\n"
            "            };\n"
            "\n"
            "            if (document.body) { say(); } else { document.addEventListener(\"DOMContentLoaded\", say); }\n"
            "        }\n"
            "\n"
            "        return;\n"
            "    }\n" % {"v": version, "b": BRAND, "a": VERSIONS_NOTICE_ATTR, "ms": VERSIONS_NOTICE_MS})


def assemble_page(build_dir, base_pkg, sources, built_for=""):
    """
    Our copy of the stock HUD page plus the library at a new path.

    The page is Kunos' own, byte for byte, with one script tag added, so it has to be
    re-extracted for every game version: if the stock page changes and we serve last
    version's copy, the whole HUD breaks rather than merely failing to load the loader.
    The anchor check below is what makes that a build failure instead of a launch one.

    The library copy is wrapped in a guard because both ways in can win at once, and
    loading it twice would register every app twice. cohtml.js runs first (the page loads
    it above our tag), so when that tie went our way this file does nothing at all.
    """
    stock = kspkg.extract(base_pkg, PAGE_PATH).decode("utf-8")
    if PAGE_ANCHOR not in stock:
        raise SystemExit(f"stock {PAGE_PATH} no longer contains {PAGE_ANCHOR!r}; "
                         f"the page changed in this game version -- re-check before building")
    # Match the page's own line ending: the stock file is entirely CRLF, and a lone LF in
    # the middle of it would be the one byte that is not Kunos'.
    eol = "\r\n" if "\r\n" in stock else "\n"
    page = stock.replace(PAGE_ANCHOR, PAGE_ANCHOR + eol + "    " + PAGE_TAG, 1)
    target = os.path.join(build_dir, *PAGE_PATH.split("/"))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "w", encoding="utf-8", newline="") as f:
        f.write(page)

    boot = os.path.join(build_dir, *BOOT_PATH.split("/"))
    os.makedirs(os.path.dirname(boot), exist_ok=True)
    with open(boot, "w", encoding="utf-8", newline="\n") as f:
        f.write(boot_guard(read_version()))
        for name, text in sources:
            f.write(marker(name))
            f.write(text)
        f.write(stamp(built_for, VIA_PAGE))
        f.write("\n}());\n")
    print(f"assembled {PAGE_PATH}: stock {len(stock)} bytes + one script tag, "
          f"and {BOOT_PATH} ({len(sources)} library files, guarded)")


def assemble(build_dir=BUILD_DIR, game_dir=None, with_apps=True, with_host=True):
    """
    Build the package tree. `with_host=False` leaves out the cohtml.js override, so the
    HUD page is the only way in -- which is how that route gets tested on its own. With
    both present the page route never has to carry anything, because cohtml.js runs first
    and wins far more often than not.
    """
    base_pkg = os.path.join(game_dir or _repos.game_dir(), "content.kspkg")
    if not os.path.exists(base_pkg):
        raise SystemExit(f"content.kspkg not found at {base_pkg} (set ACE_GAME_DIR)")
    sources = library_sources()
    built_for = game_version(game_dir)

    if os.path.isdir(build_dir):
        shutil.rmtree(build_dir)
    if with_host:
        stock = kspkg.extract(base_pkg, HOST_PATH)
        # Refuse a base that already carries the library: pointed at a game folder whose
        # content.kspkg has been modified, we would otherwise append a second copy.
        if marker(LIB_ORDER[0]).strip() in stock.decode("utf-8", "replace"):
            raise SystemExit(f"the stock {HOST_PATH} in {base_pkg} already contains the library; "
                             f"this is not an untouched game install")
        target = os.path.join(build_dir, *HOST_PATH.split("/"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        appended = 0
        with open(target, "wb") as f:
            f.write(stock)
            for name, text in sources:
                f.write(marker(name).encode("utf-8"))
                f.write(text.encode("utf-8"))
                appended += len(text)
            f.write(stamp(built_for, VIA_HOST).encode("utf-8"))
        print(f"assembled {HOST_PATH}: stock {len(stock)} bytes + {len(sources)} library files, "
              f"{appended} chars (v{read_version()}, for game {built_for or 'unknown'})")
    else:
        print(f"NOT assembling {HOST_PATH}: the HUD page is the only way in for this build")

    assemble_page(build_dir, base_pkg, sources, built_for)

    if with_apps:
        copy_apps(build_dir)

    return build_dir


def release_mods_dir(stack):
    """
    An empty folder to plan the padding against, for a package other people will install.

    A normal build plans against THIS machine's mods folder, so the layout it picks is the
    one that keeps the packages you happen to have installed working. A stranger has a
    different set -- usually none -- and a package tuned for your folder is tuned for a
    world they are not in. A release is therefore planned for a stock install: content.kspkg
    and our file, nothing else.
    """
    empty = tempfile.mkdtemp(prefix="ace-release-")
    stack.append(empty)
    return empty


def recorded_dups(build_dir, targets, release=False, alternate=False):
    """
    The duplicate count tools/tune_dups.py measured for THIS file set.

    A tuning is only valid for the package it was measured against -- which counts win
    depends on the whole hash set -- so a mismatched fingerprint is a build failure
    rather than a silent fallback to an arbitrary number.
    """
    mode = "alternate" if alternate else ("release" if release else "machine")
    retune = f"run python tools/tune_dups.py{' --alternate' if alternate else (' --release' if release else '')} --write"
    if not os.path.exists(DUPS_FILE):
        raise SystemExit(f"--dups=auto needs {DUPS_FILE}: {retune}")
    with open(DUPS_FILE, encoding="utf-8") as f:
        recorded = json.load(f).get(mode)
    if not recorded:
        raise SystemExit(f"{DUPS_FILE} has no '{mode}' measurement: {retune}")
    files, dirs = pk.collect(build_dir)
    want = pk.paths_fingerprint([rel for rel, _ in files] + list(dirs), targets)
    if recorded.get("fingerprint") != want:
        raise SystemExit(f"{DUPS_FILE} [{mode}] was measured for a different package "
                         f"({recorded.get('fingerprint')} != {want}); {retune}")
    print(f"duplicates: {recorded['dups']} per override, measured for "
          f"{'a stock install' if release else 'this machine'}{' (the alternate package)' if alternate else ''} "
          f"({recorded.get('unseen', '?')}/{recorded['scenarios']} unseen package sets)")
    return int(recorded["dups"])


def recorded_layout(release=False, alternate=False, game=None):
    """
    The padding tools/sturdy_layout.py chose for the release package, as (salt, count), or None.

    None is "search as always": the smallest padding that wins. It is the answer for a machine
    build and for the alternate package, which that tool does not measure, for a dups.json
    that names no padding, and for one whose padding was measured on another game build than
    the one installed (how sturdy a padding is was measured against that game's package).
    Called after recorded_dups, which has already refused an entry for another file set; the
    packer refuses a padding that does not win.
    """
    if not release or alternate or not os.path.exists(DUPS_FILE):
        return None
    with open(DUPS_FILE, encoding="utf-8") as f:
        recorded = json.load(f).get("release") or {}
    layout = recorded.get("layout")
    if not isinstance(layout, dict) or not isinstance(layout.get("salt"), int) or not isinstance(layout.get("pad"), int):
        return None
    measured_on = (recorded.get("sturdy") or {}).get("game")
    game = game_version(None) if game is None else game
    if measured_on != game:
        print(f"padding: the one recorded was measured on game {measured_on}, this is {game}: searching as always "
              "(python tools/sturdy_layout.py --write measures it again)")
        return None
    print(f"padding: folder {layout['salt']}, count {layout['pad']}, chosen by measurement (tools/sturdy_layout.py)")
    return (layout["salt"], layout["pad"])


KNOWN_FLAGS = {"--install", "--no-verify", "--no-apps", "--no-host", "--release", "--alternate"}
VALUED_FLAGS = ("--dups=",)


if __name__ == "__main__":
    flags = set(sys.argv[1:])
    # A typo'd flag must not look like success: --instal used to build the package and
    # quietly not install it, which reads exactly like a build that worked.
    unknown = sorted(f for f in flags if f not in KNOWN_FLAGS and not f.startswith(VALUED_FLAGS))
    if unknown:
        print(__doc__)
        raise SystemExit("unknown option(s): " + ", ".join(unknown))
    # argv, not the set: given --dups=16 --dups=32 the set would pick one arbitrarily, and
    # this option decides the whole construction.
    given = [a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--dups=")]
    if len(set(given)) > 1:
        raise SystemExit("--dups given more than once: " + ", ".join(sorted(set(given))))
    asked = given[0] if given else "1"
    if asked != "auto" and not asked.isdigit():
        raise SystemExit(f"--dups takes a whole number or 'auto', not {asked!r}")
    with_host = "--no-host" not in flags
    alternate = "--alternate" in flags
    release = "--release" in flags or alternate
    temporary = []
    build = assemble(with_apps="--no-apps" not in flags, with_host=with_host)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    # The overrides this build actually carries, which is also what a recorded measurement
    # has to have been taken for -- a --no-host build has only the page.
    wanted = list(TARGETS) if with_host else [PAGE_PATH]
    dups = recorded_dups(build, wanted, release=release, alternate=alternate) if asked == "auto" else int(asked)
    targets = wanted if dups > 1 else []
    stamp_records(build, dups, with_host=with_host)
    mods_dir = release_mods_dir(temporary) if release else None
    if release:
        print("release build: padding planned for a stock install, not this machine's mods folder")
    # a padding chosen by measurement belongs to the count it was measured with: only with --dups=auto
    layout = recorded_layout(release=release, alternate=alternate) if asked == "auto" and with_host else None
    try:
        written = pk.pack(build, OUT, dups=dups, dup_targets=targets, mods_dir=mods_dir, layout=layout)
        if "--no-verify" not in flags:
            pk.verify(OUT, written, dups=dups, dup_targets=targets)
    finally:
        for path in temporary:
            shutil.rmtree(path, ignore_errors=True)
    if release and "--install" in flags:
        print("NOTE: installing a release build here; it is padded for a stock install, so any "
              "other package you have may stop overriding. Rebuild without --release afterwards.")
    if "--install" in flags:
        dest = os.path.join(_repos.mods_dir(), os.path.basename(OUT))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copyfile(OUT, dest)
        print(f"installed {dest}")
