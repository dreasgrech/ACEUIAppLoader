"""
Write the wiki's pages from docs/.

The docs stay in this repository: they change in the same commit as the code they describe,
and tests read them. The wiki is a published copy of the pages written for app authors.
This writes that copy into a clone of the wiki's own repository; it never commits or pushes.

    python tools/publish_wiki.py                 write into ../ACEUIAppLoader.wiki
    python tools/publish_wiki.py <folder>        write into another clone of the wiki
    python tools/publish_wiki.py --check         change nothing; exit 1 if the wiki is behind docs/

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
GROUPS = (
    ("Getting started", (
        ("getting-started/your-first-app.md", "Your first app"),
        ("getting-started/app-json.md", "The app.json file"),
        ("getting-started/the-app-lifecycle.md", "The app lifecycle"),
        ("getting-started/the-app-handle.md", "The app handle"),
        ("getting-started/what-the-library-already-does.md", "What the library already does"),
        ("getting-started/naming-work-for-the-profiler.md", "Naming work for the profiler"),
    )),
    ("Guides", (
        ("guides/keeping-state.md", "Keeping state"),
        ("guides/how-the-games-storage-behaves.md", "How the game's storage behaves"),
        ("guides/asking-the-game.md", "Asking the game"),
        ("guides/how-requests-are-kept-apart.md", "How requests are kept apart"),
        ("guides/taking-the-keyboard.md", "Taking the keyboard"),
        ("guides/how-keyboard-capture-works.md", "How keyboard capture works"),
    )),
    ("Reference", (
        ("reference/the-library-at-a-glance.md", "The library at a glance"),
        ("reference/core-reference.md", "core reference"),
        ("reference/console-reference.md", "console reference"),
        ("reference/dom-reference.md", "dom reference"),
        ("reference/keys-reference.md", "keys reference"),
        ("reference/scroll-reference.md", "scroll reference"),
        ("reference/persist-reference.md", "persist reference"),
        ("reference/panel-reference.md", "panel reference"),
        ("reference/loop-reference.md", "loop reference"),
        ("reference/shared-reference.md", "shared reference"),
        ("reference/game-reference.md", "game reference"),
        ("reference/pages-reference.md", "pages reference"),
        ("reference/loader-reference.md", "loader reference"),
        ("reference/uiapps-reference.md", "uiapps reference"),
    )),
    # the long pages still to be split into short ones
    ("Long pages, being split into shorter ones", (
        ("ui.md", "The surfaces the loader draws"),
        ("pages.md", "Changing the game's menus"),
        ("existing-mods.md", "Making an existing mod work with the loader"),
        ("how-it-works.md", "How it works"),
    )),
)
PAGES = tuple(page for _, pages in GROUPS for page in pages)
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


def convert(text, source, pages=PAGES):
    """A docs page as a wiki page: its links rewritten, and a last line saying where it comes from."""
    body = LINK.sub(lambda m: "](" + target(m.group(1), source, pages) + ")", text.replace("\r\n", "\n")).rstrip("\n")
    return body + "\n\n" + MARK + "\n"


def listed(groups, heading):
    """The groups as lists of links, each under `heading(group)`."""
    lines = []
    for group, pages in groups:
        lines += [heading(group), ""] + ["- [" + title + "](" + page_name(title) + ")" for _, title in pages] + [""]
    return lines


def home(groups=GROUPS):
    lines = ["# ACE UI App Loader", "",
             "Support for custom UI apps in Assetto Corsa EVO. The loader, its downloads and how to install it are on the [repository's front page](" + REPO_URL + "#readme).",
             "", "These pages are for people who write apps and mods for it. New here? Start with [Your first app](Your-first-app).", ""]
    lines += listed(groups, lambda group: "## " + group)
    lines += ["They are published from the `docs` folder of the repository, where the rest of the documentation is: [docs](" + REPO_URL + "/tree/" + BRANCH + "/docs).",
              "", MARK, ""]
    return "\n".join(lines)


def sidebar(groups=GROUPS):
    lines = ["[Home](Home)", ""] + listed(groups, lambda group: "**" + group + "**") + [MARK, ""]
    return "\n".join(lines)


def wanted(docs=DOCS, groups=GROUPS):
    """Every file the wiki should hold, name -> text."""
    pages = tuple(page for _, group in groups for page in group)
    files = {HOME: home(groups), SIDEBAR: sidebar(groups)}
    for source, title in pages:
        with open(os.path.join(docs, source), encoding="utf-8", newline="") as handle:
            files[page_name(title) + ".md"] = convert(handle.read(), source, pages)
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
    if not write and not remove:
        print("the wiki has what docs/ has")
    elif not check:
        print("review it, then commit and push it from " + wiki)
    return 1 if check and (write or remove) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
