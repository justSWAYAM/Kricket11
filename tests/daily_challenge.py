"""Play all four daily games in a fresh guest context against local Compose."""
import subprocess
from playwright.sync_api import sync_playwright, expect

origin = "http://localhost:3011"
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(reduced_motion="reduce", viewport={"width": 390, "height": 850})
    page.goto(origin + "/#Daily")
    pack = page.request.get(origin + "/api/games").json()
    players = {p["id"]: p for p in pack["players"]}

    def enter(game):
        page.locator(".dailyCard").filter(has_text=game).click()

    def pick(pid):
        page.get_by_role("combobox").fill(players[pid]["name"])
        page.get_by_role("option", name=players[pid]["name"], exact=True).click()

    def back(count):
        page.locator(".dailyGoal button").click()
        expect(page.locator(".dailySummary strong")).to_have_text(f"{count}/4")

    expect(page.locator(".dailyCard")).to_have_count(4)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    enter("Mystery Player")
    page.get_by_role("radio", name="10", exact=True).click()
    # Read the answer out of band to exercise a full losing round.
    target = subprocess.check_output(["docker","compose","exec","-T","db","psql","-U","postgres","-d","cricket","-Atc",
        f"""SELECT key FROM app."MysteryDay",jsonb_each_text(scores) WHERE day='{pack["day"]}' AND value='100'"""],text=True).strip()
    assert target in players
    other = [pid for pid in players if pid != target]
    pick(other[0])
    expect(page.locator(".guessList li")).to_have_count(1)
    assert "answer" not in page.request.get(origin+"/api/mystery").json()
    expect(page.locator(".guessList [data-clue]")).to_have_count(4)
    page.reload()
    expect(page.locator(".guessList li")).to_have_count(1)
    for n, pid in enumerate(other[1:10], 2):
        pick(pid)
        expect(page.locator(".guessList li")).to_have_count(n)
    expect(page.locator(".mysteryAnswer h2")).to_have_text(players[target]["name"])
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.reload()
    expect(page.locator(".mysteryAnswer h2")).to_have_text(players[target]["name"])
    daily = page.request.get(origin+"/api/mystery").json()
    # Force the shuffle to keep its source order for two known practice wins.
    page.evaluate("window.savedRandom=Math.random; Math.random=()=>0.999999")
    with page.expect_response(origin+"/api/mystery/practice") as response:
        page.get_by_role("button",name="Play more").click()
    profiles = response.value.json()
    assert all("score" not in p and "clues" not in p for p in profiles)
    pool = [p["id"] for p in profiles if p["matches"]>=50 and p["id"]!=target]
    for i in range(2):
        if i:
            page.get_by_role("button",name="Play more").click()
        pick(pool.pop())
        expect(page.locator(".guessList b")).to_have_text("100")
        expect(page.locator(".dailyGoal button")).to_contain_text("0/4")
    page.evaluate("Math.random=window.savedRandom")
    assert page.request.get(origin+"/api/mystery").json()==daily
    page.get_by_role("button",name="Back to daily").click()
    expect(page.locator(".mysteryAnswer h2")).to_have_text(players[target]["name"])
    page.get_by_role("button", name="Try again").click()
    expect(page.locator(".mysteryAnswer")).to_have_count(0)
    page.get_by_role("radio", name="100", exact=True).click()
    pick(target)
    expect(page.locator(".guessList b")).to_have_text("100")
    expect(page.locator(".mysteryAnswer h2")).to_have_text(players[target]["name"])
    back(1)
    enter("Cricket Grid")
    labels = page.locator(".grid td button").evaluate_all("buttons=>buttons.map(b=>b.ariaLabel.split(' × '))")
    cells = [[pid for pid,p in players.items() if set(pair)<=set(p["tags"])] for pair in labels]
    def solve(used):
        if len(used)==9:
            return used
        for pid in cells[len(used)]:
            if pid not in used:
                result=solve(used+[pid])
                if result:
                    return result
    for i,pid in enumerate(solve([])):
        page.locator(".grid td").nth(i).locator("button").click()
        pick(pid)
    back(2)
    enter("Top 10")
    for entry in pack["top"][0]["answers"][:10]:
        pick(entry["id"])
    back(3)
    enter("Higher or Lower")
    for _ in range(5):
        expect(page.locator(".candidateChoices")).to_be_visible()
        choice=page.evaluate("""()=>{
          const q=JSON.parse(sessionStorage.getItem('higher-lower:v1:guest:daily')).recent.at(-1);
          return q.second>q.first?'Higher':'Lower'
        }""")
        page.get_by_role("button",name=choice,exact=True).click()
    back(4)
    page.reload()
    expect(page.locator("#daily h2")).to_have_text("Daily challenge complete!")
    print("Four wins, guess limits, retries, reload and mobile daily checklist passed")
    browser.close()
