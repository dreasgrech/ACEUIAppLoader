"""
Write the wiki's pages from docs/.

The docs stay in this repository: they change in the same commit as the code they describe,
and tests read them. The wiki is a published copy of the pages written for app authors.
This writes that copy into a clone of the wiki's own repository; it never commits or pushes.

    python tools/publish_wiki.py                 write into ../ACEUIAppLoader.wiki
    python tools/publish_wiki.py <folder>        write into another clone of the wiki
    python tools/publish_wiki.py --check         change nothing; exit 1 if the wiki is behind docs/
    python tools/publish_wiki.py --unreleased    list every "not released yet" mark, for the release that takes them off

Clone the wiki once, next to this repository:

    git clone https://github.com/dreasgrech/ACEUIAppLoader.wiki.git

What it writes: one page per entry of GROUPS, Home.md and _Sidebar.md. Every file it writes
ends with MARK, and only files that carry MARK (or are named here) are ever replaced or
removed: a page somebody wrote in the wiki by hand is left alone.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
DEFAULT_WIKI = os.path.join(os.path.dirname(ROOT), "ACEUIAppLoader.wiki")
REPO_URL = "https://github.com/dreasgrech/ACEUIAppLoader"
RAW_URL = "https://raw.githubusercontent.com/dreasgrech/ACEUIAppLoader"
BRANCH = "main"

# The wiki's pages, in the groups and the order of its sidebar: (group, ((docs file, page title), ...)).
# A wiki has no folders: a page's file name is its title with spaces as hyphens, so titles are unique.
# A third item is the page's name in the sidebar and on Home, where its title would repeat its group's
# heading down a whole list ("dom" under "Reference", for the page "dom reference").
GROUPS = (
    ("For players", (
        ("players/installing-the-loader.md", "Installing the loader"),
        ("players/installing-an-app.md", "Installing an app"),
        ("players/using-your-apps.md", "Using your apps"),
        ("players/when-something-is-not-right.md", "When something is not right"),
        ("players/updating-and-removing.md", "Updating and removing"),
    )),
    ("Glossary", (
        ("glossary/glossary.md", "Glossary"),
        ("glossary/words-for-what-you-install.md", "Words for what you install"),
        ("glossary/words-for-what-is-on-the-screen.md", "Words for what is on the screen"),
        ("glossary/words-in-code.md", "Words in code"),
    )),
    ("Getting started", (
        ("getting-started/your-first-app.md", "Your first app"),
        ("getting-started/trying-your-app.md", "Trying your app"),
        ("getting-started/when-your-app-misbehaves.md", "When your app misbehaves"),
        ("getting-started/shipping-your-app.md", "Shipping your app"),
        ("getting-started/app-json.md", "The app.json file"),
        ("getting-started/naming-your-app.md", "Naming your app"),
        ("getting-started/when-an-app-takes-over-a-name.md", "When an app takes over a name"),
        ("getting-started/a-pack-of-apps.md", "A pack of apps"),
        ("getting-started/the-app-lifecycle.md", "The app lifecycle"),
        ("getting-started/the-app-handle.md", "The app handle"),
        ("getting-started/what-the-library-already-does.md", "What the library already does"),
        ("getting-started/naming-work-for-the-profiler.md", "Naming work for the profiler"),
    )),
    ("Examples and recipes", (
        ("example/a-complete-app.md", "A complete app"),
        ("example/a-complete-app-step-by-step.md", "A complete app, step by step"),
        ("example/recipes-for-a-panel.md", "Recipes for a panel"),
        ("example/recipes-for-the-game-and-the-player.md", "Recipes for the game and the player"),
    )),
    ("Guides", (
        ("guides/reading-the-games-data.md", "Reading the game's data"),
        ("guides/keeping-state.md", "Keeping state"),
        ("guides/how-the-games-storage-behaves.md", "How the game's storage behaves"),
        ("guides/asking-the-game.md", "Asking the game"),
        ("guides/how-requests-are-kept-apart.md", "How requests are kept apart"),
        ("guides/working-with-a-controller.md", "Working with a controller"),
        ("guides/joining-the-games-navigation.md", "Joining the game's navigation"),
        ("guides/taking-over-the-menu-actions.md", "Taking over the menu actions"),
        ("guides/rules-and-limits-of-a-navigation-section.md", "Rules and limits of a navigation section"),
        ("guides/how-the-games-navigation-works.md", "How the game's navigation works"),
        ("guides/showing-a-notification.md", "Showing a notification"),
        ("guides/kinds-of-notification.md", "Kinds of notification"),
        ("guides/asking-in-a-dialog.md", "Asking in a dialog"),
        ("guides/kinds-of-dialog.md", "Kinds of dialog"),
        ("guides/taking-the-keyboard.md", "Taking the keyboard"),
        ("guides/how-keyboard-capture-works.md", "How keyboard capture works"),
    )),
    ("Changing the game's menus", (
        ("menus/changing-the-games-menus.md", "Changing the game's menus"),
        ("menus/the-games-pages.md", "The game's pages"),
        ("menus/the-pages-of-a-session.md", "The pages of a session"),
        ("menus/the-menu-pages.md", "The menu pages"),
        ("menus/pages-no-player-can-reach.md", "Pages no player can reach"),
        ("menus/the-games-own-controls.md", "The game's own controls"),
        ("menus/a-section-on-the-ui-apps-tab.md", "A section on the UI APPS tab"),
        ("menus/how-the-games-menus-are-built.md", "How the game's menus are built"),
    )),
    ("The app drawer, windows and options", (
        ("surfaces/the-app-drawer.md", "The app drawer"),
        ("surfaces/the-app-drawers-own-options.md", "The app drawer's own options"),
        ("surfaces/how-the-drawer-opens.md", "How the drawer opens"),
        ("surfaces/highlighting-your-app-from-the-drawer.md", "Highlighting your app from the drawer"),
        ("surfaces/the-games-apps-in-the-drawer.md", "The game's apps in the drawer"),
        ("surfaces/names-on-the-drawers-parts.md", "Names on the drawer's parts"),
        ("surfaces/making-the-drawer-your-own.md", "Making the drawer your own"),
        ("surfaces/apps-on-the-racing-and-free-roam-huds.md", "Apps on the racing and free roam HUDs"),
        ("surfaces/where-switches-and-settings-are-kept.md", "Where switches and settings are kept"),
        ("surfaces/windows.md", "Windows"),
        ("surfaces/where-a-window-opens.md", "Where a window opens"),
        ("surfaces/windows-that-survive-a-reload.md", "Windows that survive a reload"),
        ("surfaces/an-options-window-for-your-app.md", "An options window for your app"),
        ("surfaces/setting-types.md", "Setting types"),
        ("surfaces/laying-out-the-options-window.md", "Laying out the options window"),
        ("surfaces/right-click-and-the-options-window.md", "Right-click and the options window"),
    )),
    ("Building controls", (
        ("controls/building-controls.md", "Building controls"),
        ("controls/a-readout-and-a-bar.md", "A readout and a bar"),
        ("controls/a-button-and-a-switch.md", "A button and a switch"),
        ("controls/a-gauge.md", "A gauge"),
        ("controls/a-scrolling-graph.md", "A scrolling graph"),
    )),
    ("Good practice", (
        ("practice/keeping-an-app-fast.md", "Keeping an app fast"),
        ("practice/being-a-good-neighbour.md", "Being a good neighbour"),
        ("practice/after-an-update.md", "After an update"),
        ("practice/scope-and-names.md", "Scope and names"),
        ("practice/patterns-we-use.md", "Patterns we use"),
        ("practice/how-we-write-our-code.md", "How we write our code"),
    )),
    ("The built-in tools", (
        ("tools/the-built-in-tools.md", "The built-in tools"),
        ("tools/the-dev-console.md", "The Dev Console"),
        ("tools/running-javascript-in-the-dev-console.md", "Running JavaScript in the Dev Console"),
        ("tools/dev-console-commands.md", "Dev Console commands"),
        ("tools/the-ui-profiler.md", "The UI Profiler"),
        ("tools/the-capabilities-probe.md", "The Capabilities Probe"),
    )),
    ("Reference", (
        ("reference/which-part-do-i-need.md", "Which part do I need"),
        ("reference/the-library-at-a-glance.md", "The library at a glance"),
        ("reference/core-reference.md", "core reference", "core"),
        ("reference/console-reference.md", "console reference", "console"),
        ("reference/dom-reference.md", "dom reference", "dom"),
        ("reference/keys-reference.md", "keys reference", "keys"),
        ("reference/scroll-reference.md", "scroll reference", "scroll"),
        ("reference/input-reference.md", "input reference", "input"),
        ("reference/persist-reference.md", "persist reference", "persist"),
        ("reference/panel-reference.md", "panel reference", "panel"),
        ("reference/how-a-panel-behaves.md", "How a panel behaves", "panel: how it behaves"),
        ("reference/loop-reference.md", "loop reference", "loop"),
        ("reference/shared-reference.md", "shared reference", "shared"),
        ("reference/game-reference.md", "game reference", "game"),
        ("reference/dialog-reference.md", "dialog reference", "dialog"),
        ("reference/nav-reference.md", "nav reference", "nav"),
        ("reference/notify-reference.md", "notify reference", "notify"),
        ("reference/pages-reference.md", "pages reference", "pages"),
        ("reference/loader-reference.md", "loader reference", "loader"),
        ("reference/uiapps-reference.md", "uiapps reference", "uiapps"),
        ("reference/names-reference.md", "names reference", "names"),
        ("surfaces/drawer-reference.md", "drawer reference", "drawer"),
        ("surfaces/window-reference.md", "window reference", "window"),
        ("surfaces/settings-reference.md", "settings reference", "settings"),
    )),
    ("For authors of existing mods", (
        ("existing-mods/making-an-existing-mod-work-with-the-loader.md", "Making an existing mod work with the loader"),
        ("existing-mods/keeping-your-files-in-your-own-package.md", "Keeping your files in your own package"),
        ("existing-mods/keeping-the-loaders-name-free.md", "Keeping the loader's name free"),
        ("existing-mods/if-your-mod-installs-or-carries-the-loader.md", "If your mod installs or carries the loader"),
        ("existing-mods/reading-which-loader-is-installed.md", "Reading which loader is installed"),
        ("existing-mods/useful-things-for-an-existing-mod.md", "Useful things for an existing mod"),
        ("existing-mods/two-mods-that-depend-on-each-other.md", "Two mods that depend on each other"),
        ("existing-mods/what-this-engine-does-not-do.md", "What this engine does not do"),
        ("existing-mods/testing-your-mod.md", "Testing your mod"),
        ("existing-mods/reading-the-log.md", "Reading the log"),
        ("existing-mods/what-we-promise.md", "What we promise"),
    )),
    ("How the loader works", (
        ("internals/how-it-works.md", "How it works"),
        ("internals/why-an-override-is-a-coin-toss.md", "Why an override is a coin toss"),
        ("internals/what-makes-the-override-reliable.md", "What makes the override reliable"),
        ("internals/how-reliable-the-override-is.md", "How reliable the override is"),
        ("internals/the-first-measurement.md", "The first measurement"),
        ("internals/finding-the-apps.md", "Finding the apps"),
        ("internals/rules-that-cost-a-launch-to-learn.md", "Rules that cost a launch to learn"),
        ("internals/where-an-apps-root-stands.md", "Where an app's root stands"),
        ("internals/what-the-game-provides-for-mods.md", "What the game provides for mods"),
        ("internals/when-the-game-updates.md", "When the game updates"),
        ("internals/builds-that-come-out-the-same.md", "Builds that come out the same"),
        ("internals/working-on-the-loader-itself.md", "Working on the loader itself"),
    )),
)
PAGES = tuple(page[:2] for _, pages in GROUPS for page in pages)
# What each group holds, in a few words: Home says this for each group and links its first page.
# The whole list of pages is the sidebar's; a second copy of it made Home a wall of links.
ABOUT = {
    "For players": "installing the loader and apps, using them, and what to do when something is not right",
    "Glossary": "what the words on these pages mean: mod, app, page, panel and the rest",
    "Getting started": "a first app, how to try and ship it, its files, its name and its life",
    "Examples and recipes": "one whole app step by step, and short answers to \"how do I...\"",
    "Guides": "the game's data, keeping state, asking the game, controllers, notifications, dialogs and the keyboard",
    "Changing the game's menus": "the game's nineteen pages, and adding to its menus with its own controls",
    "The app drawer, windows and options": "the drawer, windows, and an options window drawn for your app",
    "Building controls": "a readout, a bar, a button, a switch, a gauge and a graph, built for this engine",
    "Good practice": "keeping an app fast, living beside other apps, scope and names, patterns, and surviving updates",
    "The built-in tools": "the Dev Console, the UI Profiler and the Capabilities Probe",
    "Reference": "every part of the library, call by call, with two tested examples each",
    "For authors of existing mods": "making a mod that replaces the game's files work beside the loader",
    "How the loader works": "how the game is made to load it, and how reliable that is",
}
PICTURES = (".png", ".gif", ".jpg", ".jpeg", ".svg")
HOME = "Home.md"
SIDEBAR = "_Sidebar.md"
MARK = "<!-- written by tools/publish_wiki.py from docs/: change it there, not here -->"
LINK = re.compile(r"\]\(([^)\s]+)\)")


def page_name(title):
    """The name a wiki page is linked and stored under."""
    return title.replace(" ", "-")


def target(link, source="", pages=PAGES):
    """
    Where a link in the docs page `source` (its path under docs/) points from the wiki: another
    wiki page, a picture as the repository serves it, or the file in the repository.
    """
    if re.match(r"[a-z][a-z0-9+.-]*:", link) or link.startswith("#"):
        return link
    path, _, anchor = link.partition("#")
    tail = "#" + anchor if anchor else ""
    # as written, the link is relative to the folder its page is in
    in_docs = os.path.normpath(os.path.join(os.path.dirname(source), path)).replace("\\", "/")
    titles = dict(pages)
    if in_docs in titles:
        return page_name(titles[in_docs]) + tail
    in_repo = os.path.normpath(os.path.join("docs", in_docs)).replace("\\", "/")
    if in_repo.lower().endswith(PICTURES):
        return RAW_URL + "/" + BRANCH + "/" + in_repo
    return REPO_URL + "/blob/" + BRANCH + "/" + in_repo + tail


PICTURE_LINE = re.compile(r"^!\[[^\]]*\]\(([^)\s]+)\)\s*$")


def picture_of(line, source):
    """The path under docs/ of the picture a line shows, when the line is a picture and nothing else; else None."""
    found = PICTURE_LINE.match(line)
    if not found or re.match(r"[a-z][a-z0-9+.-]*:", found.group(1)):
        return None
    return os.path.normpath(os.path.join(os.path.dirname(source), found.group(1))).replace("\\", "/")


def convert(text, source, pages=PAGES, have=None):
    """
    A docs page as a wiki page: its first heading dropped (the wiki shows the page's name), its
    links rewritten, and a last line saying where it comes from.
    A picture that `have(path under docs/)` says is not there yet is left out, with the blank line
    after it: a page is written before its screenshot is taken, and a broken picture is worse than none.
    """
    kept = []
    skip_blank = False
    lines = text.replace("\r\n", "\n").split("\n")
    # A wiki shows a page's name as its heading already: the page's own first heading would say it twice.
    if lines and lines[0].startswith("# "):
        lines = lines[1:]
        skip_blank = True
    for line in lines:
        picture = picture_of(line, source)
        if picture and have is not None and not have(picture):
            skip_blank = True
            continue
        if skip_blank and not line.strip():
            skip_blank = False
            continue
        skip_blank = False
        kept.append(line)
    body = LINK.sub(lambda m: "](" + target(m.group(1), source, pages) + ")", "\n".join(kept)).rstrip("\n")
    return body + "\n\n" + MARK + "\n"


def missing_pictures(docs=DOCS, groups=GROUPS):
    """The pictures the pages show that are not in docs/ yet: (path under docs/, page) pairs."""
    waiting = []
    for _, pages in groups:
        for source in (page[0] for page in pages):
            with open(os.path.join(docs, source), encoding="utf-8", newline="") as handle:
                for line in handle.read().replace("\r\n", "\n").split("\n"):
                    picture = picture_of(line, source)
                    if picture and not os.path.isfile(os.path.join(docs, picture)):
                        waiting.append((picture, source))
    return waiting


UNRELEASED = re.compile(r"not released yet", re.I)
VERSION_WORD = re.compile(r"\b(\d+)\.(\d+)\.(\d+)\b")


def unreleased(docs=DOCS, groups=GROUPS):
    """Every line of a published page that says something is not released yet: (docs file, line number, version or None, the line).

    The version is the newest one the line names: the loader the thing comes with. A mark is taken
    off by the release that carries it, and a test fails once VERSION has reached a mark's version.
    """
    found = []
    for _, pages in groups:
        for page in pages:
            with open(os.path.join(docs, page[0]), encoding="utf-8") as handle:
                for number, line in enumerate(handle.read().splitlines(), 1):
                    if UNRELEASED.search(line):
                        versions = sorted(tuple(int(part) for part in found_version) for found_version in VERSION_WORD.findall(line))
                        found.append((page[0], number, versions[-1] if versions else None, line))
    return found


def listed(groups, heading):
    """The groups as lists of links, each under `heading(group)`."""
    lines = []
    for group, pages in groups:
        lines += [heading(group), ""] + ["- [" + page[-1] + "](" + page_name(page[1]) + ")" for page in pages] + [""]
    return lines


def home(groups=GROUPS):
    # no heading of its own: the wiki heads the page with its name
    lines = ["Support for custom UI apps in Assetto Corsa EVO. The loader and its downloads are on the [repository's front page](" + REPO_URL + "#readme).",
             "", "- **Playing with apps?** Start with [Installing the loader](Installing-the-loader).",
             "- **Writing an app or a mod?** Start with [Your first app](Your-first-app).", ""]
    lines += ["| Section | What is in it | Start at |", "| --- | --- | --- |"]
    lines += ["| **" + group + "** | " + ABOUT[group] + " | [" + pages[0][-1] + "](" + page_name(pages[0][1]) + ") |" for group, pages in groups]
    lines += ["", "Every page is listed in the sidebar, under these sections.", ""]
    lines += ["They are published from the `docs` folder of the repository, where the rest of the documentation is: [docs](" + REPO_URL + "/tree/" + BRANCH + "/docs).",
              "", MARK, ""]
    return "\n".join(lines)


def sidebar(groups=GROUPS):
    lines = ["[Home](Home)", ""] + listed(groups, lambda group: "**" + group + "**") + [MARK, ""]
    return "\n".join(lines)


def wanted(docs=DOCS, groups=GROUPS):
    """Every file the wiki should hold, name -> text."""
    pages = tuple(page[:2] for _, group in groups for page in group)
    files = {HOME: home(groups), SIDEBAR: sidebar(groups)}
    for source, title in pages:
        with open(os.path.join(docs, source), encoding="utf-8", newline="") as handle:
            files[page_name(title) + ".md"] = convert(handle.read(), source, pages,
                                                      lambda picture: os.path.isfile(os.path.join(docs, picture)))
    return files


def ours(path):
    """Whether a file in the wiki was written by this tool."""
    try:
        with open(path, encoding="utf-8", newline="") as handle:
            return MARK in handle.read()
    except (OSError, UnicodeDecodeError):
        return False


def plan(wiki, files):
    """What would change: (to write, to remove), as lists of file names."""
    write = []
    for name in sorted(files):
        path = os.path.join(wiki, name)
        current = None
        if os.path.isfile(path):
            with open(path, "rb") as handle:
                current = handle.read()
        if current != files[name].encode("utf-8"):
            write.append(name)
    remove = sorted(name for name in os.listdir(wiki)
                    if name.endswith(".md") and name not in files and ours(os.path.join(wiki, name)))
    return write, remove


def publish(wiki, files, check=False):
    write, remove = plan(wiki, files)
    if check:
        return write, remove
    for name in write:
        with open(os.path.join(wiki, name), "wb") as handle:
            handle.write(files[name].encode("utf-8"))
    for name in remove:
        os.remove(os.path.join(wiki, name))
    return write, remove


def main(argv):
    if "--unreleased" in argv:
        marks = unreleased()
        for source, number, version, _ in marks:
            print("docs/" + source + ":" + str(number) + "  " + (".".join(str(part) for part in version) if version else "no version named"))
        print(str(len(marks)) + " mark(s) on " + str(len({mark[0] for mark in marks})) + " page(s)")
        return 0
    check = "--check" in argv
    rest = [arg for arg in argv if arg != "--check"]
    wiki = os.path.abspath(rest[0]) if rest else DEFAULT_WIKI
    if not os.path.isdir(os.path.join(wiki, ".git")):
        print("no clone of the wiki at " + wiki + ": git clone " + REPO_URL + ".wiki.git next to this repository")
        return 2
    write, remove = publish(wiki, wanted(), check)
    for name in write:
        print(("behind: " if check else "wrote ") + name)
    for name in remove:
        print(("would remove: " if check else "removed ") + name)
    for picture, source in missing_pictures():
        print("left out until it exists: docs/" + picture + " (shown on docs/" + source + ")")
    if not write and not remove:
        print("the wiki has what docs/ has")
    elif not check:
        print("review it, then commit and push it from " + wiki)
    return 1 if check and (write or remove) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
