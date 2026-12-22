"""Run after export: uv run --no-project --with playwright python test_explorer.py"""
import os
from pathlib import Path
import unittest

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class ExplorerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        webkit = os.environ.get("WEBKIT_BIN")
        cls.browser = (cls.pw.webkit.launch(executable_path=webkit) if webkit
                       else cls.pw.chromium.launch(channel="chrome"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 390, "height": 844})
        self.page.set_default_timeout(4000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors, [])

    def test_search_and_filters(self):
        p = self.page
        p.goto((ROOT / "explorer.html").as_uri())
        search = p.locator("#search")
        search.fill("sharma")
        self.assertGreater(p.locator("#results button").count(), 1)
        search.fill("suryakumar yadav")
        search.press("ArrowDown")
        search.press("Enter")
        expect(p.locator("h1")).to_have_text("Suryakumar Yadav")
        p.select_option("#team", "MI")
        search.fill("253802")
        p.locator("#results button").first.click()
        expect(p.locator("h1")).to_have_text("Virat Kohli")
        expect(p.locator("#team")).to_have_value("")
        p.select_option("#year", "2016")
        expect(p.locator("tr").filter(has_text="Selected total")).to_contain_text("973")
        p.get_by_text("Head to head", exact=True).click()
        expect(p.locator("main")).to_contain_text("As batter")
        search.fill("no-such-player-9999")
        expect(p.locator("#results")).to_contain_text("No matching player")
        search.fill("M.S. Dhoni")
        search.press("Enter")
        expect(p.locator("h1")).to_have_text("MS Dhoni")
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 390)

    def test_international(self):
        p = self.page
        p.goto((ROOT / "IPL Explorer.html").as_uri())
        p.locator("#nav").get_by_text("International").click()
        p.select_option('[aria-label="International format"]', "ODI")
        p.select_option('[aria-label="Player pool"]', "IPL players only")
        expect(p.locator("h2")).to_contain_text("players · ODI")
        search = p.locator("#search")
        search.fill("Babar Azam")
        search.press("Enter")
        expect(p.locator("main")).to_contain_text("Pakistan")
        expect(p.locator("#filters")).to_be_hidden()
        search.fill("253802")
        search.press("Enter")
        expect(p.locator("main")).to_contain_text("International · Recorded matches")
        expect(p.locator("tr").filter(has_text="Test").filter(has_text="9230").first).to_be_visible()
        expect(p.locator("#filters")).to_be_visible()
        if p.evaluate("reports.has('ba607b88')"):
            expect(p.locator("main")).to_contain_text("Reported career figures")
            expect(p.locator('a[href*="oldid="]').first).to_be_visible()

    def test_international_combined_filters_and_scorecard(self):
        p = self.page
        p.goto((ROOT / "IPL Explorer.html").as_uri())
        p.fill("#search","253802")
        p.press("#search","Enter")
        splits = p.locator(".splits")
        splits.get_by_label("Filter international formats").select_option("Test")
        splits.get_by_label("Filter international opponents").select_option("Australia")
        splits.get_by_label("Filter international venues").select_option(label="Adelaide Oval")
        summary = splits.locator("tbody").first.locator("tr").first
        self.assertEqual(summary.locator("td").all_text_contents()[:4], ["Test","5","527","0"])
        splits.get_by_text("Batter vs bowler",exact=True).click()
        expect(splits.get_by_text("As batter",exact=True)).to_be_visible()
        runs = splits.locator("table").nth(1).locator("tbody tr td:nth-child(2)").all_text_contents()
        self.assertEqual(sum(map(int,runs)),527)
        splits.get_by_text("Matches",exact=True).click()
        splits.get_by_text("2014-12-09",exact=True).click()
        expect(splits).to_contain_text("Adelaide Oval")
        expect(splits.locator("tr").filter(has_text="Virat Kohli").filter(has_text="141")).to_have_count(1)
        splits.get_by_text("← Back to matches").click()
        expect(splits).to_contain_text("5 international matches")
        p.locator("#nav").get_by_text("International").click()
        p.get_by_label("Filter international opponents").select_option("Australia")
        p.get_by_label("Filter international venues").select_option(label="Adelaide Oval")
        p.get_by_label("Filter international teams represented").select_option("India")
        expect(p.locator("tr").filter(has_text="Virat Kohli")).to_contain_text("527")

    def test_games_and_match_navigation(self):
        p = self.page
        p.goto((ROOT / "IPL Explorer.html").as_uri())
        p.locator("#nav").get_by_text("Matches").click()
        p.locator("table button").first.click()
        expect(p.locator("table")).to_have_count(2)
        for name in ["Cricket Grid", "Hard Grid", "Top 10", "Higher or Lower"]:
            p.locator("#nav").get_by_text("Games").click()
            p.get_by_text("Play " + name, exact=True).click()
            if "Grid" in name:
                p.get_by_text("Show solution").click()
                answers = p.locator(".board button:disabled").all_inner_texts()
                self.assertEqual(len(set(answers)), 9)
            elif name == "Top 10":
                p.get_by_text("Reveal answers").click()
                self.assertGreaterEqual(p.locator("tbody tr").count(), 10)
            else:
                p.get_by_text("Higher", exact=True).click()
                p.get_by_text("Next round").click()
                expect(p.locator("main")).to_contain_text("Round 2/10")

    def test_catalog_and_legacy(self):
        p = self.page
        p.goto((ROOT / "IPL Explorer.html").as_uri())
        p.locator("#nav").get_by_text("Catalog").click()
        p.get_by_text("★ Wankhede Stadium", exact=True).click()
        expect(p.locator("main")).to_contain_text("Recorded matches")
        p.locator("#nav").get_by_text("Quality").click()
        expect(p.locator("main")).to_contain_text("Held out of games")
        self.assertTrue(p.evaluate("""() => {
          const original=rankings(data.lines,'r').slice(0,10).map(x=>x.player.id);
          const chosen=promptOrder('player',data.players,p=>p.id);
          return new Set(chosen).size===players.size &&
            rankings(data.lines,'r').slice(0,10).every((r,i)=>r.player.id===original[i]) &&
            !players.get('30a45b23').teams.has('RCB');
        }"""))


if __name__ == "__main__":
    unittest.main()
