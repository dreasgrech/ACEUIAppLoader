"""tools/publish_wiki.py: the wiki's pages are written from docs/, with links that work from the wiki."""
import os
import re
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import publish_wiki as W  # noqa: E402


class LinkTests(unittest.TestCase):
    def test_a_link_to_a_published_page_becomes_a_wiki_link_and_keeps_its_anchor(self):
        self.assertEqual(W.target("library.md"), "The-library")
        self.assertEqual(W.target("library.md#asking-the-game"), "The-library#asking-the-game")
        self.assertEqual(W.target("pages.md"), "Changing-the-game's-menus")

    def test_a_link_to_a_page_that_stays_in_the_repository_points_at_the_repository(self):
        self.assertEqual(W.target("style.md"), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/style.md")
        self.assertEqual(W.target("testing.md#x"), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/testing.md#x")
        self.assertEqual(W.target("../README.md"), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/README.md")
        self.assertEqual(W.target("images/shot.png"), "https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/images/shot.png")

    def test_a_link_out_or_within_the_page_is_left_as_it_is(self):
        for link in ("https://example.org/a.md", "mailto:someone@example.org", "#three-places-to-keep-state"):
            self.assertEqual(W.target(link), link)

    def test_a_page_is_converted_whole(self):
        text = "# T\r\n\r\nSee [`library.md`](library.md#x), [style](style.md) and [here](#t).\r\n\r\n"
        out = W.convert(text, "t.md")
        self.assertEqual(out, "# T\n\nSee [`library.md`](The-library#x), [style](https://github.com/dreasgrech/ACEUIAppLoader/blob/main/docs/style.md)"
                              " and [here](#t).\n\n" + W.MARK + "\n")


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

    def test_home_and_the_sidebar_list_every_page(self):
        for _, title in W.PAGES:
            entry = "[" + title + "](" + W.page_name(title) + ")"
            self.assertIn(entry, self.files[W.HOME])
            self.assertIn(entry, self.files[W.SIDEBAR])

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
