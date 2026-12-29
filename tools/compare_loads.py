#!/usr/bin/env python3
"""
compare_loads.py - do the apps end up the same loaded together as loaded one after another?

The loader can add every app's scripts to the page a few at a time (`loader.setTogether`),
which is some eight times quicker on a HUD that is still loading its session. Quicker is only
worth having if nothing else changes: the same apps loaded, in the same order, having said and
registered the same things, with no error that was not there before.

This reads the game's logs and compares, page by page, the loads made each way:

  - which apps loaded, failed or were skipped, and the order they finished in
  - what was registered with the loader's shared registry, and in what order
  - every line each app wrote while it loaded and in the moments after, numbers aside
  - the errors and warnings the page logged
  - how far the game's own page moved while the apps loaded, which the loader watches frame by frame

A line counts as a difference only when it is in every load made one way and in none made the
other: what comes and goes between two loads made the same way is the game's own noise, and is
counted, not listed.

Usage:
  python tools/compare_loads.py [<log file> ...] [--page=hud.html] [--min-apps=N] [--show=N]

  no file      every log in Saved Games\\ACE\\logs
  --page       the page to compare (default hud.html, where the loads are slow)
  --min-apps   leave out loads with fewer apps than this (default 10: a HUD with the apps on)
  --show       how many differing lines to list for each kind (default 12)

Exit code 0 when no stable difference was found, 2 when one was, 1 when there was nothing to
compare (no load made each way).
"""
import glob
import os
import re
import sys

import _repos

LINE = re.compile(r"^\[(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d+)\] \[gameface\] \[(\w+)\] (.*)$")
START = re.compile(r"^\[ACEUIAppLoader\] loader \S+ on /(\S+)")
TOGETHER = re.compile(r"^\[ACEUIAppLoader\] \[together\] (\d+) script\(s\) of \d+ app\(s\) added (at once|\d+ at a time)")
NOT_USED = "[ACEUIAppLoader] [together] not used on this page"
OUT_OF_STEP = "[ACEUIAppLoader] [together] out of step"
AFTER = "[ACEUIAppLoader] load times, the "
DONE = re.compile(r"^\[ACEUIAppLoader\] app (\S+) (loaded|FAILED)\s*$")
ENDED = re.compile(r"^\[ACEUIAppLoader\] app (\S+?):? .*(skipped|not loaded on this page)\s*$")
MOVED = re.compile(r"the game's page moved (\d+) px sideways and (\d+) px up or down")
MOVED_BY = 2        # px of the game's page moving that is not counted: a rounding either way
SHARED = re.compile(r"^\[ACEUIAppLoader\] \[shared\] (\S+) registered")
TAG = re.compile(r"^\[([^\]]+)\] ")
NUMBER = re.compile(r"-?\d+(?:\.\d+)?")
# the loader's own lines about how long things took, and the probe's rows, which measure the very thing that differs
TIMING = ("[ACEUIAppLoader] load times", "[ACEUIAppLoader] [together]", "[ACEUIAppLoader] [styles] added a second time", "[ACEUIAppLoader] app ",
          "[ACEUIAppLoader] [drawer] highlight", "[ACEUIAppLoader] [drawer] pointer jumped", "[ACEUIAppLoader] [console] carried ")
# The Capabilities Probe is the tool these measurements were made with: what it writes changed from one day's build to
# the next (rows added, the rows that make errors on purpose held back), which is not a difference between the two ways
# of loading. Its lines, and the errors it makes on purpose, are left out.
PROBE = ("[ACE UI Capabilities Probe]", "capabilities probe", "CapabilitiesProbe", "__loadtest", "__capabilitiesProbe", "JS Error (Line): /**")
FEWEST = 3


def loads_of(path):
    """The page loads in one log: [{page, mode, lines: [(level, text)], out_of_step}], each up to the line that ends its first three seconds."""
    out = []
    current = None
    with open(path, encoding="utf-8", errors="replace") as handle:
        for raw in handle:
            match = LINE.match(raw.rstrip("\r\n"))
            if not match:
                continue
            level, text = match.group(2), match.group(3).rstrip()
            started = START.match(text)
            if started:
                current = {"page": started.group(1), "mode": "one after another", "lines": [], "open": True, "out_of_step": False, "log": os.path.basename(path)}
                out.append(current)
                continue
            if current is None or not current["open"]:
                continue
            if TOGETHER.match(text):
                current["mode"] = "together"
            elif text.startswith(NOT_USED):
                current["mode"] = "one after another"
            elif text.startswith(OUT_OF_STEP):
                current["out_of_step"] = True
            current["lines"].append((level, text))
            if text.startswith(AFTER):
                current["open"] = False
    return out


def facts(load):
    """What a load came to, as things to compare."""
    texts = [text for _, text in load["lines"]]
    finished = [(m.group(1), m.group(2)) for m in (DONE.match(t) for t in texts) if m]
    ended = sorted({m.group(1) + ": " + m.group(2) for m in (ENDED.match(t) for t in texts) if m})
    said = set()
    for level, text in load["lines"]:
        if text.startswith(TIMING) or any(mark in text for mark in PROBE):
            continue
        tag = TAG.match(text)
        if not tag and level == "info":
            continue                        # the game's own chatter, which no app wrote
        said.add(("%s | " % level if level != "info" else "") + NUMBER.sub("N", text))
    return {
        "apps": len(finished),
        "order": [name for name, _ in finished],
        "status": sorted("%s %s" % pair for pair in finished) + ended,
        "shared": [m.group(1) for m in (SHARED.match(t) for t in texts) if m],
        "said": said,
        "moved": next(((int(m.group(1)), int(m.group(2))) for m in (MOVED.search(t) for t in texts) if m), None),
    }


def stable(a, b):
    """Lines in every load of `a` and in none of `b`."""
    if not a or not b:
        return set()
    always = set.intersection(*[f["said"] for f in a])
    ever = set.union(*[f["said"] for f in b])
    return always - ever


def often(a, b):
    """Lines in at least half the loads of `a` and in none of `b`, with how many of `a` have each: [(line, count)]."""
    if not a or not b:
        return []
    ever = set.union(*[f["said"] for f in b])
    counts = {}
    for got in a:
        for line in got["said"] - ever:
            counts[line] = counts.get(line, 0) + 1
    return sorted(((line, count) for line, count in counts.items() if count * 2 >= len(a) and count < len(a)), key=lambda item: (-item[1], item[0]))


def main(argv):
    flags = {a for a in argv if a.startswith("--")}
    files = [a for a in argv if not a.startswith("--")]
    option = lambda name, default: next((a.split("=", 1)[1] for a in flags if a.startswith(name + "=")), default)
    page = option("--page", "hud.html")
    least = int(option("--min-apps", "10"))
    show = int(option("--show", "12"))
    if not files:
        files = sorted(glob.glob(os.path.join(os.path.dirname(_repos.mods_dir()), "logs", "log-*.txt")))
    groups = {"one after another": [], "together": []}
    tripped = []
    for path in files:
        for load in loads_of(path):
            if load["page"] != page:
                continue
            got = facts(load)
            if got["apps"] < least:
                continue
            got["log"] = load["log"]
            groups[load["mode"]].append(got)
            if load["out_of_step"]:
                tripped.append(load["log"])
    plain, together = groups["one after another"], groups["together"]
    print("%s, loads with %d apps or more: %d one after another, %d together, from %d log(s)"
          % (page, least, len(plain), len(together), len({f["log"] for f in plain + together})))
    if tripped:
        print("OUT OF STEP in: " + ", ".join(sorted(set(tripped))))
    if not plain or not together:
        print("nothing to compare: it takes at least one load made each way")
        return 1

    differs = bool(tripped)
    # only loads with the same apps can be held against each other: a session with an app switched off is another list
    by_apps = {}
    for mode, loads in groups.items():
        for got in loads:
            by_apps.setdefault(tuple(sorted(got["order"])), {"one after another": [], "together": []})[mode].append(got)
    compared = 0
    for apps, both in sorted(by_apps.items(), key=lambda item: -len(item[1]["one after another"]) - len(item[1]["together"])):
        a, b = both["one after another"], both["together"]
        if not a or not b:
            continue
        compared += 1
        print("\n%d apps, %d load(s) one after another against %d together:" % (len(apps), len(a), len(b)))
        if len(a) < FEWEST or len(b) < FEWEST:
            print("   too few to say anything: it takes %d loads made each way" % FEWEST)
            continue
        # A difference is one way of loading never giving what the other gives. What varies between loads made the
        # same way (a tool switched on during the session registers again) is not one.
        for label, key in (("the order the apps finished in", "order"), ("what became of each app", "status"),
                           ("what was registered as shared, and its order", "shared")):
            one, other = {tuple(f[key]) for f in a}, {tuple(f[key]) for f in b}
            if one == other and len(one) == 1:
                print("   %s: the same in every load" % label)
            elif one & other:
                print("   %s: %d form(s) one after another, %d together, %d of them seen both ways" % (label, len(one), len(other), len(one & other)))
                only = other - one
                if only:
                    differs = True
                    print("      SEEN ONLY TOGETHER: " + " | ".join(sorted(" ".join(form) for form in only))[:400])
            else:
                differs = True
                print("   %s: DIFFERS, no form is seen both ways" % label)
                for mode, forms in (("one after another", one), ("together", other)):
                    print("      %s: %s" % (mode, " | ".join(sorted(" ".join(form) for form in forms))[:400]))
        for label, only in (("only when loaded one after another", stable(a, b)), ("only when loaded together", stable(b, a))):
            print("   lines %s, in every such load: %d" % (label, len(only)))
            for line in sorted(only)[:show]:
                print("      " + line[:200])
            differs = differs or bool(only)
        # the game's own page, watched by the loader with every frame: an app drawn before its stylesheet is at work pushes it aside
        watched = {mode: [f["moved"] for f in loads if f["moved"] is not None] for mode, loads in (("one after another", a), ("together", b))}
        if watched["one after another"] and watched["together"]:
            most = {mode: (max(dx for dx, _ in got), max(dy for _, dy in got)) for mode, got in watched.items()}
            worse = most["together"][0] > most["one after another"][0] + MOVED_BY or most["together"][1] > most["one after another"][1] + MOVED_BY
            print("   the game's page moved, at most: %d px sideways and %d px up or down one after another (%d loads), %d and %d together (%d loads)%s"
                  % (most["one after another"] + (len(watched["one after another"]),) + most["together"] + (len(watched["together"]), "  MORE TOGETHER" if worse else "")))
            differs = differs or worse
        else:
            print("   the game's page: not watched in these loads (a loader from before it was)")
        # short of every load: worth a look, not proof of anything
        for label, some, total in (("one after another", often(a, b), len(a)), ("together", often(b, a), len(b))):
            if some:
                print("   lines in half or more of the loads made %s and in none made the other way: %d" % (label, len(some)))
                for line, count in some[:show]:
                    print("      %d of %d: %s" % (count, total, line[:190]))
        noise = len(set.union(*[f["said"] for f in a + b])) - len(set.intersection(*[f["said"] for f in a + b]))
        print("   lines that come and go between loads made the same way (the game's noise): %d" % noise)
    if not compared:
        print("nothing to compare: no set of apps was loaded both ways")
        return 1
    print("\n" + ("A DIFFERENCE was found." if differs else "No difference found: the apps end up the same either way."))
    return 2 if differs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
