from playwright.sync_api import sync_playwright
from PIL import Image
import io
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    a=b.new_page()
    a.on('pageerror',lambda e:print(e))
    a.goto('http://localhost:3000')
    a.wait_for_selector('.arrived',timeout=12000)
    a.wait_for_timeout(900)
    def capture(name):
        img=Image.open(io.BytesIO(a.screenshot()))
        img.thumbnail((880,600))
        img.save('data/'+name+'.png')
    capture('latest')
    a.set_viewport_size({'width':390,'height':844})
    a.reload()
    a.wait_for_selector('.arrived')
    a.wait_for_timeout(850)
    capture('mobile')
    a.goto('http://localhost:3000/#Grid')
    a.wait_for_selector('.grid')
    a.wait_for_timeout(500)
    capture('board')
    b.close()
