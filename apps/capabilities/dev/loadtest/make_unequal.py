#!/usr/bin/env python3
"""
make_unequal.py - the second half of the load test fixture: scripts of very different sizes.

The eight scripts of each group a-d are the same few bytes, so "they ran in order" says little:
files of one size arrive in the order they were asked for. Real apps are not like that (one is
7 MB, the next 3 KB). This writes groups e, f and g with a 3 MB script first, a 500 KB one
third and tiny ones between, two 3 MB scripts h1 and h2, and k1, k3 and k4 (k2 is left out on
purpose: a file that is not there), and for the third round m1-m8 and p1-p40 (see below). They
are generated, not kept in the repository.

Usage:
  python make_unequal.py <folder>     e.g. "...\\mods\\uiresources\\ACEUIAppLoader\\zz-loadtest"
"""
import os
import sys

BIG = 3 * 1024 * 1024
MIDDLE = 500 * 1024
HEAD = '/* A fixture of the Capabilities Probe row "scripts together: sizes, events, a missing file". Not part of any package. */\n'
LINE = "// " + "x" * 96 + "\n"
SELF = '(window.__loadtestSelf = window.__loadtestSelf || []).push(document.currentScript ? String(document.currentScript.getAttribute("src")) : "none");\n'


def script(name, size):
    code = HEAD + '(window.__loadtest = window.__loadtest || []).push("%s");\n' % name
    return code + LINE * max(0, (size - len(code)) // len(LINE))


def main(argv):
    if len(argv) != 1 or not os.path.isdir(argv[0]):
        print(__doc__)
        return 2
    written = 0
    for group in "efg":
        for i in range(1, 9):
            name = "%s%d" % (group, i)
            size = BIG if i == 1 else (MIDDLE if i == 3 else 0)
            with open(os.path.join(argv[0], name + ".js"), "w", encoding="utf-8", newline="\n") as f:
                f.write(script(name, size))
            written += 1
    for name, size in (("h1", BIG), ("h2", BIG), ("k1", 0), ("k3", 0), ("k4", 0)):
        with open(os.path.join(argv[0], name + ".js"), "w", encoding="utf-8", newline="\n") as f:
            f.write(script(name, size))
        written += 1
    # the third round: m1-m8, each saying what it sees as its own address; m3 throws after it has run,
    # m5 declares a name m2 declared (the engine refuses it whole); and p1-p40, forty tiny ones
    for i in range(1, 9):
        name = "m%d" % i
        code = HEAD + SELF + '(window.__loadtest = window.__loadtest || []).push("%s");\n' % name
        if i in (2, 5):
            code = HEAD + "const __loadtestTwice = %d;\n" % i + SELF + '(window.__loadtest = window.__loadtest || []).push("%s");\n' % name
        if i == 3:
            code += 'throw new Error("capabilities probe: thrown by m3, on purpose");\n'
        with open(os.path.join(argv[0], name + ".js"), "w", encoding="utf-8", newline="\n") as f:
            f.write(code)
        written += 1
    for i in range(1, 41):
        with open(os.path.join(argv[0], "p%d.js" % i), "w", encoding="utf-8", newline="\n") as f:
            f.write(script("p%d" % i, 0))
        written += 1
    # the stylesheet row: two stylesheets, each with one rule, and two tiny scripts to ask for beside them
    for name, px in (("late1", 77), ("late2", 78)):
        with open(os.path.join(argv[0], name + ".css"), "w", encoding="utf-8", newline="\n") as f:
            f.write("/* A fixture of the Capabilities Probe row about stylesheets added by a script. */\n.cp-%s { width: %dpx !important; }\n" % (name, px))
        written += 1
    for name in ("q1", "q2"):
        with open(os.path.join(argv[0], name + ".js"), "w", encoding="utf-8", newline="\n") as f:
            f.write(script(name, 0))
        written += 1
    print("wrote %d scripts to %s" % (written, argv[0]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
