"""Check the answer boundary, delayed timers, and same-tab deadline restoration."""
import os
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
    page.clock.fast_forward(remaining()-1)
    answer()
    expect(page.locator(".streakBar b").first).to_have_text("1")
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
    expect(page.locator(".answers")).to_contain_text("Time’s up. Streak ended at 1.")
    page.get_by_role("button",name="Play again").evaluate("el=>el.click()")
    expect(choices).to_be_visible()
    assert remaining()==6000
    # Simulate a delayed timeout callback: the click itself must reject a late answer.
    page.clock.set_system_time(page.evaluate("Date.now()+6000")/1000)
    answer()
    expect(page.locator(".answers")).to_contain_text("Time’s up. Streak ended at 0.")
    assert page.evaluate("JSON.parse(localStorage.getItem('history:guest')).length")==3
    browser.close()
    print("Six-second boundary, reveal, reload, timeout and late-click checks passed.")
