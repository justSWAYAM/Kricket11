"""Exercise WebGL, gesture fallback, navigation and the Pavilion."""
import os
from playwright.sync_api import sync_playwright, expect

url=os.getenv("WEB_URL","http://localhost:3011")
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":1366,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url,wait_until="domcontentloaded")
    page.wait_for_selector(".stadium.opening")
    expect(page.locator(".groundPlate")).to_have_count(0)
    expect(page.locator(".copy")).to_have_css("opacity","1")
    page.wait_for_selector(".ball .rendered")
    page.wait_for_selector(".stadium.arrived")
    expect(page.locator(".groundPlate")).to_be_hidden()
    button=lambda text:page.get_by_role("button",name=text,exact=True)
    expect(button("Sound")).to_have_count(0)
    page.locator(".ball").click()
    page.locator(".ball").press("Enter")
    box=page.locator(".ball").bounding_box()
    x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+150,y+20,steps=12);page.mouse.up()
    button("Play games").click()
    page.wait_for_function("() => scrollY>350")
    page.wait_for_function("() => document.querySelector('.ball').getBoundingClientRect().top<450")
    button("The Pavilion").click()
    page.wait_for_selector(".cabinet canvas.lit")
    expect(page.locator(".honours")).to_contain_text("0/5")
    button("Golden ball").click()
    button("Play Grid").click()
    expect(page.locator(".grid td")).to_have_count(9)
    expect(button("Choose team")).to_have_count(0)
    search=page.get_by_role("combobox")
    box=search.bounding_box()
    for offset in [26,box["width"]/2,box["width"]-26]:
        search.blur()
        page.mouse.click(box["x"]+offset,box["y"]+box["height"]/2)
        expect(search).to_be_focused()
    button("Kricket11 home").click()
    button("Daily challenge").click()
    expect(page.locator("#daily .dailyCard")).to_have_count(4)
    assert not errors,errors
    print("Ball, drag, scroll, Pavilion, Grid search and Daily passed")
    browser.close()

    browser=pw.chromium.launch(channel="chrome",args=["--disable-webgl"])
    page=browser.new_page(viewport={"width":360,"height":780},has_touch=True,reduced_motion="reduce")
    # Chrome can still expose worker WebGL with --disable-webgl.
    page.add_init_script("""HTMLCanvasElement.prototype.transferControlToOffscreen=undefined;
      localStorage.setItem('history:guest',JSON.stringify([
        {game:'Hard Grid',score:9,total:9,key:'grid'},
        {game:'Top 10',score:8,total:10,key:'top'},
        {game:'Higher or Lower',score:7,total:10,key:'calls'}
      ].map(row=>({...row,playedAt:new Date().toISOString(),day:'2026-01-01'}))))""")
    page.goto(url)
    expect(page.locator(".groundPlate")).to_be_visible()
    assert page.locator(".groundPlate img").evaluate("async img=>{await img.decode();return img.currentSrc.endsWith('/stadium-tall.webp')}")
    assert page.locator(".tunnelDoors").evaluate("el=>el.getAnimations({subtree:true}).length===0")
    expect(page.locator(".copy")).to_have_css("opacity","1")
    expect(page.locator(".cards button")).to_have_count(6)
    assert page.locator(".cards").evaluate("el=>el.getBoundingClientRect().bottom<document.querySelector('.bar').getBoundingClientRect().top")
    button("Pavilion").tap()
    expect(button("Pavilion")).to_have_attribute("aria-current","location")
    button("Games").tap()
    expect(button("Games")).to_have_attribute("aria-current","location")
    button("More · Games menu").tap()
    page.locator(".popover").get_by_role("button",name="Top 10").tap()
    expect(page.locator(".leaders")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    button("Kricket11 home").tap()
    expect(page.locator(".ball")).to_be_hidden()
    expect(page.locator(".honours")).to_contain_text("1/5")
    expect(page.locator(".honours")).to_contain_text("70%")
    for trophy,game in [("Finisher","Chase Master"),("Crossed bats","Higher or Lower"),("Mystery Player","Mystery Player"),("The ten cup","Top 10"),("Golden ball","Grid")]:
        page.locator(".cabinet").get_by_role("button",name=trophy,exact=True).tap()
        expect(page.locator(".pavilionPlay")).to_have_text("Play "+game)
        expect(page.locator(".pavilionPlay")).to_have_accessible_name("Play "+game)
    expect(page.locator(".award")).to_contain_text("Unlocked · 9/9")
    assert page.locator(".roomPan").evaluate("el=>el.scrollWidth>el.clientWidth && el.scrollLeft>0")
    button("My history").tap()
    expect(page.locator(".playerResults h3")).to_contain_text("3 results")
    expect(page.locator(".portrait img")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print("Reduced motion, touch menu, no-WebGL fallback and narrow mobile layout passed")
    browser.close()
