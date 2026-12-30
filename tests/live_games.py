"""Run against the Compose app. Verify offline play after one game pack."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("WEB_URL", "http://localhost:3011")


def solve(cells, used=()):
    if not cells:
        return used
    for pid in cells[0]:
        if pid not in used:
            result = solve(cells[1:], used + (pid,))
            if result:
                return result


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 390, "height": 850})
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url) if "/api/" in r.url else None)
    with page.expect_response("**/api/games") as res:
        page.goto(url, wait_until="domcontentloaded")
    pack = res.value.json()
    players = {p["id"]: p for p in pack["players"]}
    assert len(players) >= 800 and len(pack["hard"]) == 5
    assert page.request.get(url+"/api/games", headers={"If-None-Match": res.value.headers["etag"]}).status == 304
    page.get_by_role("button",name="Grid",exact=True).click()
    picker = page.get_by_label("Game player search")
    expect(picker).to_be_visible()
    expect(page.locator(".victory,.companion")).to_have_count(0)
    page.wait_for_function("() => Array.from(document.images).every(x=>x.complete)")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.context.set_offline(True)

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    picker.fill("kohli")
    expect(page.get_by_role("option", name="Virat Kohli", exact=True)).to_be_visible()
    picker.fill("ra")
    y=page.evaluate("scrollY")
    picker.press("ArrowUp")
    expect(page.get_by_role("option").last).to_be_in_viewport()
    assert page.evaluate("scrollY")==y
    picker.press("ArrowDown")
    picker.press("ArrowDown")
    expect(page.get_by_role("option").nth(1)).to_have_attribute("aria-selected","true")
    picker.press("ArrowUp")
    expect(page.get_by_role("option").first).to_have_attribute("aria-selected","true")
    picker.press("Escape")
    page.locator(".grid td button").first.focus()
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(page.locator(".grid td button").nth(4)).to_have_attribute("aria-pressed","true")
    expect(picker).to_be_focused()
    picker.press("Escape")
    click("Give up one cell")
    expect(page.locator(".grid td b")).to_have_text("Hint")
    click("Undo")
    click("New game")
    page.get_by_role("radio",name="Easy").press("ArrowRight")
    expect(page.get_by_role("radio",name="Hard")).to_be_checked()
    for slot, board in enumerate(pack["hard"]):
        page.get_by_role("radio",name=str(slot+1),exact=True).click()
        labels = [(r,c) for r in board["rows"] for c in board["cols"]]
        ids = solve([[pid for pid,p in players.items() if r in p["tags"] and c in p["tags"]]
                     for r,c in labels])
        assert ids
        if slot:
            continue
        for i,pid in enumerate(ids):
            name = players[pid]["name"]
            picker.fill(name)
            picker.press("Enter")
            cell = page.locator(".grid td").nth(i)
            if cell.locator("button").count():
                expect(page.locator(".grid button:focus")).to_have_count(1)
                picker_target=cell.locator("button")
                picker_target.press("Enter")
            expect(cell).to_contain_text(name)
        expect(page.locator("main")).to_contain_text("9/9")
        expect(page.locator(".winScore")).to_have_text("Perfect! 9/9")
        expect(page.locator(".grid td").first).to_have_css("filter","blur(5px)")
        expect(page.locator(".grid th").last).to_have_css("filter","none")
        cells=page.locator(".grid td")
        first,last=cells.first.bounding_box(),cells.last.bounding_box()
        area=page.locator(".victory").bounding_box()
        assert abs(area["x"]-first["x"])<1 and abs(area["y"]-first["y"])<1
        assert abs(area["width"]-last["x"]-last["width"]+first["x"])<1
        page.keyboard.press("Escape")
        expect(page.locator(".victory")).to_have_count(0)
        expect(page.locator(".grid td").first).to_have_css("filter","none")
    page.get_by_role("radio",name="Local multiplayer").click()
    click("Start")
    expect(page.locator("main")).to_contain_text("Turn: X")
    click("Games menu")
    click("Top 10")
    for answer in pack["top"][0]["answers"][:10]:
        name = players[answer["id"]]["name"]
        picker.fill(name)
        page.get_by_role("option",name=name,exact=True).click()
    expect(page.locator("main")).to_contain_text("Complete!")
    expect(page.locator(".winScore")).to_have_text("Perfect! 10/10")
    expect(page.locator(".leaders")).to_have_css("filter","blur(5px)")
    expect(page.locator(".victory")).to_have_count(0,timeout=5000)
    expect(page.locator(".leaders li.found")).to_have_count(10)
    expect(page.locator(".leaders")).to_have_css("filter","none")
    click("Games menu")
    click("Higher or Lower")
    deck=pack["streak"]
    ids={players[pid]["name"]:i for i,pid in enumerate(deck["ids"])}
    stats={d["metric"]:d["values"] for d in deck["decks"]}
    page.evaluate("""()=>{
      Object.defineProperty(navigator,'canShare',{value:data=>data.files[0] instanceof File});
      Object.defineProperty(navigator,'share',{value:async data=>window.shared=data});
    }""")
    for i in range(24):
        expect(page.locator(".streakBar b").first).to_have_text(str(i))
        candidate=page.locator(".duel article").last
        expect(candidate.locator("strong")).to_have_count(0)
        expect(candidate.get_by_role("button")).to_have_count(2)
        names=page.locator(".duel h2").all_text_contents()
        metric=page.locator(".duel article").first.locator("b").text_content()
        first,second=[stats[metric][ids[n]] for n in names]
        assert first!=second
        click("Higher" if (second>first)==(i<23) else "Lower")
        expect(page.locator(".duel strong")).to_have_count(0)
        if i==10:
            click("Games menu")
            click("Grid")
            click("Games menu")
            click("Higher or Lower")
            expect(page.locator(".streakBar b").first).to_have_text("11")
        if i<23:
            expect(page.get_by_role("button",name="Next",exact=True)).to_have_count(0)
            expect(page.locator(".candidateChoices")).to_be_visible()
    expect(page.locator(".duel .callResult")).to_contain_text("Streak ended at 23")
    expect(page.locator(".callResult div")).to_contain_text(f"{abs(second-first):,} ")
    expect(page.locator(".victory,.companion")).to_have_count(0)
    expect(page.locator(".victoryBurst")).to_have_count(0)
    click("Share streak")
    preview=page.locator(".storyPreview img")
    expect(preview).to_be_visible()
    assert preview.evaluate("async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]}")==[1080,1920]
    click("Instagram Stories")
    assert page.evaluate("shared.files[0].type==='image/png' && shared.files[0].size>10000 && !shared.text")
    click("WhatsApp")
    assert "23 in a row" in page.evaluate("window.shared.text")
    assert page.evaluate("shared.files[0].name")=="kricket11-streak-23.png"
    page.keyboard.press("Escape")
    results=page.evaluate("JSON.parse(localStorage.getItem('history:guest')).filter(r=>r.game==='Higher or Lower')")
    assert len(results)==1 and (results[0]["score"],results[0]["total"])==(23,24)
    click("Play again")
    expect(page.locator(".streakBar b").first).to_have_text("0")
    expect(page.locator(".streakBar b").last).to_have_text("23")
    assert [r for r in requests if not r.endswith("/me")] == [url+"/api/games"], requests
    page.context.set_offline(False)
    click("Games menu")
    click("Player stats")
    page.locator("#player").fill("Kohli")
    expect(page.locator("#stats tbody")).to_contain_text("Virat Kohli")
    assert any("/api/players?" in x for x in requests)
    assert not errors, errors
    browser.close()
    print("Offline games and online stats passed.")
