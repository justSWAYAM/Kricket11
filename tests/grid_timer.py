"""Exercise board clocks, editing, compact layout and local multiplayer timeouts."""
import os
from playwright.sync_api import sync_playwright, expect

url=os.getenv("WEB_URL","http://localhost:3011")
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    page=browser.new_page()
    page.clock.install()
    page.goto(url+"/#Grid")
    page.get_by_role("switch").click()
    field=page.get_by_label("Seconds",exact=True)
    timer=page.get_by_role("timer")
    def button(name):
        return page.get_by_role("button",name=name,exact=True)
    def layout():
        for width in [320,390,768,980,1440]:
            page.set_viewport_size({"width":width,"height":820})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),width
            board=page.locator(".surface").bounding_box()
            assert abs(board["x"]+board["width"]/2-width/2)<1
            if width>970:
                clock=timer.bounding_box()
                assert clock["x"]+clock["width"]<board["x"]
                assert button("Restart").bounding_box()["x"]>board["x"]+board["width"]
            if page.get_by_role("combobox").count():
                search=page.get_by_role("combobox").bounding_box()
                first=page.locator(".grid td").first.bounding_box()
                assert abs(search["x"]-first["x"])<1 and search["y"]>=board["y"]+board["height"]
                assert abs(search["x"]+search["width"]-board["x"]-board["width"])<1
            for action in ["Restart","New game"]:
                height=button(action).bounding_box()["height"]
                assert 40<=height<=50,(width,action,height)
    layout()
    field.fill("1")
    field.press("Backspace")
    expect(field).to_have_value("")
    expect(button("Start")).to_be_disabled()
    for value in ["0","241","1.5"]:
        field.fill(value)
        expect(button("Start")).to_be_disabled()
    field.fill("")
    field.press_sequentially("30")
    expect(timer).to_have_text("00:30")
    field.press("Enter")
    expect(page.locator(".settings .countIn b")).to_have_text("3")
    page.clock.fast_forward(1000)
    expect(page.locator(".countIn b")).to_have_text("2")
    page.clock.fast_forward(1000)
    expect(page.locator(".countIn b")).to_have_text("1")
    page.clock.fast_forward(1000)
    expect(page.get_by_role("combobox")).to_be_visible()
    expect(timer).to_have_text("00:30")
    page.clock.fast_forward(25000)
    expect(timer).to_have_text("00:05")
    page.clock.fast_forward(5000)
    expect(timer).to_have_text("00:00")
    expect(page.locator(".scorebar")).to_contain_text("Time up")
    expect(page.locator(".endRound")).to_contain_text("9 empty")
    expect(page.get_by_role("combobox")).to_have_count(0)
    layout()
    button("Restart").click()
    page.get_by_role("radio",name="120s").click()
    expect(timer).to_have_text("02:00")
    page.get_by_role("radio",name="Local multiplayer").click()
    page.get_by_label("X name").fill("Asha")
    page.get_by_label("O name").fill("Ravi")
    layout()
    field.fill("7")
    button("Start").click()
    button("Restart").click()
    page.clock.fast_forward(4000)
    expect(timer).to_have_text("00:07")
    # Keep browser rendering time out of the exact second-boundary assertions.
    page.clock.pause_at(page.evaluate("Date.now()+1000"))
    button("Start").click()
    page.clock.fast_forward(3000)
    expect(page.locator(".scorebar")).to_contain_text("Turn: X · Asha")
    page.clock.fast_forward(7000)
    expect(page.locator(".scorebar")).to_contain_text("Turn: O · Ravi")
    expect(timer).to_have_text("00:07")
    page.clock.resume()
    button("New game").click()
    expect(button("Start")).to_be_enabled()
    expect(field).to_have_value("7")
    browser.close()
    print("Grid editing, layout, count-in, expiry, restart and turn clocks passed.")
