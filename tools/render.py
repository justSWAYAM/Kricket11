"""Render the static art with local Three modules and Chromium; no network."""
import base64,io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
    page=b.new_page()
    page.on("pageerror",lambda e:print(e))
    def serve(route):
        name=route.request.url.split("assets.local/")[1]
        if name:
            route.fulfill(path=name,content_type="text/javascript")
        else:
            route.fulfill(content_type="text/html",body="""<script type="importmap">{"imports":{
              "three":"/node_modules/three/build/three.module.js",
              "three/addons/":"/node_modules/three/examples/jsm/"}}</script>
              <script type="module" src="/tools/collectibles.mjs"></script>""")
    page.route("http://assets.local/**",serve)
    page.goto("http://assets.local/")
    page.wait_for_function("window.done")
    for name in ["grid","ten","compare"]:
        image=Image.open(io.BytesIO(base64.b64decode(page.evaluate(f"window.{name}").split(",")[1])))
        print(name,image.getbbox())
        image.resize((650,650),Image.Resampling.LANCZOS).save(Path("apps/web/public")/(name+".webp"),quality=94)
    b.close()
