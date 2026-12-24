"""tools/publish_wiki.py: the wiki's pages are written from docs/, with links that work from the wiki."""
import os
import re
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import publish_wiki as W  # noqa: E402


SOME = (("library.md", "The library"), ("pages.md", "Changing the game's menus"), ("getting-started/app-json.md", "The app.json file"))


class LinkTests(unittest.TestCase):
    def test_a_link_to_a_published_page_becomes_a_wiki_link_and_keeps_its_anchor(self):
        self.assertEqual(W.target("library.md", "", SOME), "The-library")
        self.assertEqual(W.target("library.md#asking-the-game", "", SOME), "The-library#asking-the-game")
        self.assertEqual(W.target("pages.md", "", SOME), "Changing-the-game's-menus")

    def test_a_link_is_read_from_the_folder_its_page_is_in(self):
        here = "getting-started/your-first-app.md"
        self.assertEqual(W.target("app-json.md", here, SOME), "The-app.json-file")
        self.assertEqual(W.target("../library.md#asking-the-game", here, SOME), "The-library#asking-the-game")
        self.assertEqual(W.target("getting-started/app-json.md", "library.md", SOME), "The-app.json-file")
        self.assertEqual(W.target("../style.md", here, SOME), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/style.md")
        self.assertEqual(W.target("../../README.md", here, SOME), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/README.md")

    def test_a_picture_points_at_the_file_itself_so_that_it_is_drawn(self):
        self.assertEqual(W.target("images/drawer.png", "", SOME), "https://raw.githubusercontent.com/dreasgrech/ACEUIAppLoader/main/docs/images/drawer.png")
        self.assertEqual(W.target("../images/Drawer.GIF", "getting-started/your-first-app.md", SOME),
                         "https://raw.githubusercontent.com/dreasgrech/ACEUIAppLoader/main/docs/images/Drawer.GIF")

    def test_a_link_to_a_page_that_stays_in_the_repository_points_at_the_repository(self):
        self.assertEqual(W.target("style.md", "", SOME), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/style.md")
        self.assertEqual(W.target("testing.md#x", "", SOME), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/testing.md#x")
        self.assertEqual(W.target("../README.md", "", SOME), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/README.md")

    def test_a_link_out_or_within_the_page_is_left_as_it_is(self):
        for link in ("https://example.org/a.md", "mailto:someone@example.org", "#three-places-to-keep-state"):
            self.assertEqual(W.target(link, "", SOME), link)

    def test_a_page_is_converted_whole(self):
        text = "# T\r\n\r\nSee [`library.md`](library.md#x), [style](style.md) and [here](#t).\r\n\r\n"
        out = W.convert(text, "t.md", SOME)
        self.assertEqual(W.convert("[x](../library.md)", "getting-started/t.md", SOME), "[x](The-library)\n\n" + W.MARK + "\n")
        self.assertEqual(out, "See [`library.md`](The-library#x), [style](https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/style.md)"
                              " and [here](#t).\n\n" + W.MARK + "\n")


class PictureTests(unittest.TestCase):
    PAGE = "# T\n\n![a drawer](../images/drawer.png)\n\nText with ![inline](../images/inline.png) in it.\n\n![out](https://example.org/x.png)\n"

    def test_a_picture_that_is_there_is_shown_as_the_repository_serves_it(self):
        out = W.convert(self.PAGE, "surfaces/t.md", SOME, lambda picture: True)
        self.assertIn("![a drawer](https://raw.githubusercontent.com/dreasgrech/ACEUIAppLoader/main/docs/images/drawer.png)", out)

    def test_a_picture_not_taken_yet_is_left_out_with_its_blank_line_and_nothing_else_is(self):
        asked = []
        out = W.convert(self.PAGE, "surfaces/t.md", SOME, lambda picture: asked.append(picture) or False)
        self.assertEqual(asked, ["images/drawer.png"], "only a line that is a picture and nothing else, and one of ours")
        self.assertEqual(out, "Text with ![inline](https://raw.githubusercontent.com/dreasgrech/ACEUIAppLoader/main/docs/images/inline.png) in it.\n\n"
                              "![out](https://example.org/x.png)\n\n" + W.MARK + "\n")

    def test_the_pictures_still_to_take_are_listed_and_none_of_them_is_in_the_wiki(self):
        waiting = W.missing_pictures()
        for picture, source in waiting:
            self.assertFalse(os.path.isfile(os.path.join(ROOT, "docs", picture)), picture)
            self.assertTrue(picture.startswith("images/"), picture + ": pictures live in docs/images")
        text = "\n".join(W.wanted().values())
        for picture, _ in waiting:
            self.assertNotIn(picture, text)
        for shown in re.findall(r"raw\.githubusercontent\.com/dreasgrech/ACEUIAppLoader/main/(docs/[^)\s]+)", text):
            self.assertTrue(os.path.isfile(os.path.join(ROOT, shown)), shown + " is shown in the wiki and is not in the repository")


class RealPagesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = W.wanted()

    def test_every_page_named_exists_in_docs_and_is_written(self):
        self.assertEqual(sorted(self.files), sorted([W.HOME, W.SIDEBAR] + [W.page_name(title) + ".md" for _, title in W.PAGES]))
        for source, _ in W.PAGES:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "docs", source)), source)

    def test_a_pages_title_is_its_first_heading(self):
        """The sidebar and the links name a page by its title: it is the one the page itself has."""
        for source, title in W.PAGES:
            with open(os.path.join(ROOT, "docs", source), encoding="utf-8") as handle:
                self.assertEqual(handle.readline().strip(), "# " + title, source)

    def test_no_link_in_the_wiki_leads_nowhere(self):
        names = {name[:-3] for name in self.files}
        for name, text in self.files.items():
            for link in re.findall(r"\]\(([^)\s]+)\)", text):
                if link.startswith("#") or re.match(r"[a-z][a-z0-9+.-]*:", link):
                    if link.startswith(W.REPO_URL + "/blob/" + W.BRANCH + "/"):
                        path = link[len(W.REPO_URL + "/blob/" + W.BRANCH + "/"):].split("#")[0]
                        self.assertTrue(os.path.exists(os.path.join(ROOT, path)), name + ": " + link)
                    continue
                self.assertIn(link.split("#")[0], names, name + ": " + link + " is neither a wiki page nor an address")
                self.assertFalse(link.split("#")[0].endswith(".md"), name + ": " + link)

    def test_the_sidebar_lists_every_page_and_home_every_section_with_where_to_start(self):
        """Home once listed every page too: a second copy of the sidebar, 650 words of links. It now says what
        each section holds and links its first page (2026-12-24)."""
        for group, pages in W.GROUPS:
            for page in pages:
                self.assertIn("[" + page[-1] + "](" + W.page_name(page[1]) + ")", self.files[W.SIDEBAR])
            self.assertIn(group, W.ABOUT, "say on Home what the section \"" + group + "\" holds: ABOUT in tools/publish_wiki.py")
            self.assertLessEqual(len(W.ABOUT[group].split()), 22, group)
            self.assertIn("| **" + group + "** | " + W.ABOUT[group] + " | [" + pages[0][-1] + "](" + W.page_name(pages[0][1]) + ") |", self.files[W.HOME])
        self.assertEqual(sorted(W.ABOUT), sorted(group for group, _ in W.GROUPS), "ABOUT names a section the wiki does not have")
        self.assertLessEqual(len(self.files[W.HOME].split()), 450, "Home is a landing page, not a list of every page")

    def test_a_reference_page_is_listed_by_its_short_name_and_keeps_its_title(self):
        """Seventeen links each ending in "reference", under the heading "Reference", read badly: the lists say "dom"."""
        self.assertIn("- [dom](dom-reference)", self.files[W.SIDEBAR])
        self.assertIn("- [settings](settings-reference)", self.files[W.SIDEBAR])
        self.assertNotIn(" reference](", self.files[W.SIDEBAR])
        self.assertIn("dom-reference.md", self.files, "the page itself keeps its own name")
        self.assertIn(("reference/dom-reference.md", "dom reference"), W.PAGES)
        for group, _ in W.GROUPS:
            self.assertIn("**" + group + "**", self.files[W.SIDEBAR])

    def test_titles_are_unique_since_a_wiki_has_no_folders(self):
        titles = [title for _, title in W.PAGES]
        self.assertEqual(len(titles), len(set(titles)))

    def test_a_page_that_has_been_split_is_short(self):
        """Nobody reads a wall of text: a page, a paragraph and a table cell each have a length they stay under."""
        for group, pages in W.GROUPS:
            for source in (page[0] for page in pages):
                with open(os.path.join(ROOT, "docs", source), encoding="utf-8") as handle:
                    text = handle.read()
                # The wall is prose: 650 words of it. Code is read differently (looked up, copied), and a reference
                # page carries two samples, so code is counted apart and only held to a page that is still one page.
                prose = []
                fenced = False
                for line in text.splitlines():
                    if line.lstrip().startswith("```"):
                        fenced = not fenced
                    elif not fenced:
                        prose.append(line)
                self.assertLessEqual(len(" ".join(prose).split()), 650, source + " is too long: split it")
                self.assertLessEqual(len(text.split()), 1200, source + " is too long with its code: split it")
                fenced = False
                for line in text.splitlines():
                    if line.lstrip().startswith("```"):
                        fenced = not fenced
                    elif fenced:
                        continue
                    elif line.startswith("|"):
                        self.assertLessEqual(max(len(cell.split()) for cell in line.split("|")), 22, source + ": a table cell is a wall: " + line[:80])
                    else:
                        # a paragraph or a list item is one line in these files
                        self.assertLessEqual(len(line.split()), 45, source + ": a paragraph of " + str(len(line.split())) + " words: " + line[:80])

    def test_what_is_marked_as_not_released_names_a_loader_that_is_not_out(self):
        """A page may describe the next loader before it is out, marked as such. Each mark names that loader's version, and
        none names a version that is out: the release that carries a thing takes its marks off, and cannot be made before."""
        with open(os.path.join(ROOT, "VERSION"), encoding="utf-8") as handle:
            current = tuple(int(part) for part in handle.read().strip().split("."))
        marks = W.unreleased()
        for source, number, version, line in marks:
            where = "docs/" + source + ":" + str(number)
            self.assertIsNotNone(version, where + " says \"not released yet\" without naming the loader it comes with: " + line[:90])
            self.assertGreater(version, current, where + " still says loader " + ".".join(str(part) for part in version)
                               + " is not released, and VERSION is " + ".".join(str(part) for part in current)
                               + ": take the mark off (python tools/publish_wiki.py --unreleased lists them all)")

    def test_the_marks_are_found_by_line_with_the_newest_version_the_line_names(self):
        with tempfile.TemporaryDirectory() as docs:
            with open(os.path.join(docs, "a.md"), "w", encoding="utf-8", newline="\n") as handle:
                handle.write("# A\n\nFrom loader 0.31.0 (not released yet), new. Before 0.30.0 it was not.\n\n> **Not released yet.** No number here.\n\nReleased in 0.29.0.\n")
            marks = W.unreleased(docs, (("G", (("a.md", "A"),)),))
        self.assertEqual([(mark[0], mark[1], mark[2]) for mark in marks], [("a.md", 3, (0, 31, 0)), ("a.md", 5, None)])

    def test_no_page_repeats_its_name_as_a_heading(self):
        """A wiki shows the page's name above it: a first heading saying the same would stand there twice."""
        for name, text in self.files.items():
            self.assertFalse(text.startswith("#"), name + " starts with a heading: " + text[:40])
        self.assertEqual(W.convert("# Title\n\nBody.\n", "t.md", SOME), "Body.\n\n" + W.MARK + "\n")
        self.assertEqual(W.convert("Body.\n\n# Not first\n", "t.md", SOME), "Body.\n\n# Not first\n\n" + W.MARK + "\n")

    def test_every_file_says_where_it_comes_from_and_has_unix_line_ends(self):
        for name, text in self.files.items():
            self.assertTrue(text.endswith(W.MARK + "\n"), name)
            self.assertNotIn("\r", text, name)


class PublishTests(unittest.TestCase):
    FILES = {"Home.md": "home\n" + W.MARK + "\n", "A-page.md": "a\n" + W.MARK + "\n"}

    def wiki(self):
        folder = tempfile.mkdtemp()
        os.mkdir(os.path.join(folder, ".git"))
        self.addCleanup(lambda: __import__("shutil").rmtree(folder, ignore_errors=True))
        return folder

    def read(self, folder, name):
        with open(os.path.join(folder, name), "rb") as handle:
            return handle.read()

    def test_it_writes_what_is_missing_or_different_and_then_has_nothing_to_do(self):
        folder = self.wiki()
        with open(os.path.join(folder, "Home.md"), "wb") as handle:
            handle.write(b"Welcome to the wiki!\n")
        self.assertEqual(W.publish(folder, self.FILES), (["A-page.md", "Home.md"], []))
        self.assertEqual(self.read(folder, "Home.md"), self.FILES["Home.md"].encode())
        self.assertEqual(self.read(folder, "A-page.md"), self.FILES["A-page.md"].encode())
        self.assertEqual(W.publish(folder, self.FILES), ([], []))

    def test_a_page_it_wrote_and_no_longer_names_is_removed_and_one_written_by_hand_is_left(self):
        folder = self.wiki()
        with open(os.path.join(folder, "Old-page.md"), "wb") as handle:
            handle.write(("old\n" + W.MARK + "\n").encode())
        with open(os.path.join(folder, "By-hand.md"), "wb") as handle:
            handle.write(b"written in the wiki\n")
        with open(os.path.join(folder, "notes.txt"), "wb") as handle:
            handle.write(W.MARK.encode())
        write, remove = W.publish(folder, self.FILES)
        self.assertEqual(remove, ["Old-page.md"])
        self.assertFalse(os.path.exists(os.path.join(folder, "Old-page.md")))
        self.assertEqual(self.read(folder, "By-hand.md"), b"written in the wiki\n")
        self.assertTrue(os.path.exists(os.path.join(folder, "notes.txt")), "only pages are its to remove")

    def test_check_changes_nothing_and_says_what_is_behind(self):
        folder = self.wiki()
        with open(os.path.join(folder, "Old-page.md"), "wb") as handle:
            handle.write(("old\n" + W.MARK + "\n").encode())
        self.assertEqual(W.publish(folder, self.FILES, check=True), (["A-page.md", "Home.md"], ["Old-page.md"]))
        self.assertEqual(sorted(os.listdir(folder)), [".git", "Old-page.md"])

    def test_main_refuses_a_folder_that_is_not_a_clone_and_check_exits_1_when_behind(self):
        plain = tempfile.mkdtemp()
        self.addCleanup(lambda: __import__("shutil").rmtree(plain, ignore_errors=True))
        self.assertEqual(W.main([plain]), 2)
        self.assertEqual(os.listdir(plain), [])
        folder = self.wiki()
        self.assertEqual(W.main([folder, "--check"]), 1)
        self.assertEqual(os.listdir(folder), [".git"])
        self.assertEqual(W.main([folder]), 0)
        self.assertEqual(W.main([folder, "--check"]), 0)


if __name__ == "__main__":
    unittest.main()
