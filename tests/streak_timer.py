"""Check the answer boundary, delayed timers, and same-tab deadline restoration."""
import os
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect

url=os.getenv("WEB_URL","http://localhost:3011")+"/#Higher%20or%20Lower"
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":390,"height":844})
    page.clock.install()
    page.add_init_script("""if(!localStorage.getItem('history:guest'))
      localStorage.setItem('history:guest',JSON.stringify([{
        key:'previous',game:'Higher or Lower',score:0,total:1,detail:'Streak',playedAt:'2026-12-21'
      }]))""")
    players=[dict(id=str(i),name=name,aliases=[],tags=[]) for i,name in enumerate(["Alex","Sam","Taylor","Lee"])]
    decks=[dict(metric=m,values=[86,87,87,86],tiers=[[0,1,2,3]]*4) for m in ["wickets","runs"]]
    day=datetime.now(timezone(timedelta(hours=5,minutes=30))).date().isoformat()
    page.route("**/api/games",lambda route:route.fulfill(json=dict(day=day,players=players,disabled=[],
        hard=[],top=[],streak=dict(ids=[p["id"] for p in players],decks=decks))))
    page.goto(url)
    choices=page.locator(".candidateChoices")
    expect(choices).to_be_visible()
    page.clock.pause_at(page.evaluate("Date.now()+250")/1000)
    def remaining():
        return page.evaluate("JSON.parse(sessionStorage.getItem('higher-lower:v1:guest')).deadline-Date.now()")
    def correct():
        return page.evaluate("""()=>{
          const q=JSON.parse(sessionStorage.getItem('higher-lower:v1:guest')).recent.at(-1);
          return q.second>q.first?'Higher':'Lower';
        }""")
    def answer():
        page.get_by_role("button",name=correct(),exact=True).evaluate("el=>el.click()")
    assert page.locator(".callClock").bounding_box()["height"]==3
    board=page.locator(".duel")
    expect(board).not_to_contain_text("86")
    expect(board).not_to_contain_text("87")
    page.clock.fast_forward(remaining()-1)
    answer()
    expect(page.locator(".streakBar b").first).to_have_text("1")
    expect(board).not_to_contain_text("86")
    expect(board).not_to_contain_text("87")
    expect(page.locator(".victory,.companion")).to_have_count(0)
    page.clock.fast_forward(850)
    expect(choices).to_be_visible()
    assert remaining()==6000
    page.clock.fast_forward(3200)
    page.reload()
    expect(choices).to_be_visible()
    assert remaining()==2800
    page.clock.fast_forward(2800)
    expect(choices).to_have_count(0)
    expect(board).to_contain_text("Time’s up")
    expect(board).to_contain_text("Streak ended at 1")
    page.get_by_role("button",name="Play again").evaluate("el=>el.click()")
    expect(choices).to_be_visible()
    assert remaining()==6000
    # Simulate a delayed timeout callback: the click itself must reject a late answer.
    page.clock.set_system_time(page.evaluate("Date.now()+6000")/1000)
    answer()
    expect(board).to_contain_text("Time’s up")
    expect(board).to_contain_text("Streak ended at 0")
    assert page.evaluate("JSON.parse(localStorage.getItem('history:guest')).length")==3
    def click(name):
        page.get_by_role("button",name=name,exact=True).evaluate("el=>el.click()")
    click("Play again")
    expect(choices).to_be_visible()
    click("Lower" if correct()=="Higher" else "Higher")
    expect(board).to_contain_text("Lost by")
    expect(board.locator(".callResult div")).to_have_text("1 "+board.locator("b").inner_text().lower()[:-1])
    game=page.locator(".streakGame")
    click("Reveal stats")
    expect(page.get_by_role("dialog")).to_contain_text("Are you sure you want to see the stat?")
    click("No")
    expect(game).not_to_contain_text("86")
    expect(game).not_to_contain_text("87")
    click("Reveal stats")
    click("Yes")
    expect(game).to_contain_text("86")
    expect(game).to_contain_text("87")
    click("Close")
    click("Play again")
    expect(choices).to_be_visible()
    expect(game).not_to_contain_text("86")
    expect(game).not_to_contain_text("87")
    assert page.evaluate("JSON.parse(localStorage.getItem('history:guest')).length")==4
    browser.close()
    print("Six-second boundary, reveal, reload, timeout and late-click checks passed.")
