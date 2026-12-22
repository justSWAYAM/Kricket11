import os,sys
from playwright.sync_api import sync_playwright
from PIL import Image
with sync_playwright() as p:
    browser=p.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
    page=browser.new_page()
    page.on("pageerror",lambda e:print(str(e)[:450]))
    page.on("console",lambda m:print(m.text[:500]) if m.type=="error" else None)
    page.set_default_timeout(12000)
    for width,height in [(1440,950),(390,844)]:
        page.set_viewport_size({"width":width,"height":height})
        page.goto(os.getenv("WEB_URL","http://localhost:3000")+(sys.argv[1] if len(sys.argv)>1 else ""),wait_until="domcontentloaded")
        if len(sys.argv)==1:
            try:page.wait_for_selector(".stadium.arrived, .stadium.fallback")
            except Exception:print("no webgl")
        else: page.wait_for_selector(".workspace")
        page.evaluate("document.fonts.ready")
        page.evaluate("new Promise(r=>setTimeout(r,450))")
        print(page.evaluate("[innerWidth,document.documentElement.scrollWidth]"))
        path=f"data/page{width}.png"
        page.screenshot(path=path,full_page=True)
        im=Image.open(path)
        im.thumbnail((1080,1850))
        im.save(path)
    browser.close()
