"""Render the same Three.js studio used by the profile, including WebGL fallback portraits."""
import io
from pathlib import Path
import subprocess
import sys
from PIL import Image
from playwright.sync_api import sync_playwright

kinds=sys.argv[1:] or ["tiger","penguin","fox","panda","koala"]
bundle=subprocess.check_output(["node_modules/.bin/esbuild","apps/web/app/mascots.ts","--bundle","--global-name=avatars"]).decode()
folder=Path("apps/web/public/avatars")
folder.mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
    a=b.new_page()
    a.set_content('<canvas></canvas>')
    a.add_script_tag(content=bundle)
    a.evaluate("window.stage=avatars.studio(document.querySelector('canvas'));stage.size(800,800)")
    for name in kinds:
        a.evaluate("name=>stage.select(name)",name)
        sheet=Image.new("RGB",(960,320),"#29483e")
        for n,pose in enumerate([[.65,0,0,0],[1.7,.5,0,0],[2.6,0,.6,.6]]):
            data=a.evaluate("""pose=>{stage.draw(...pose);return document.querySelector('canvas').toDataURL().split(',')[1]}""",pose)
            import base64
            im=Image.open(io.BytesIO(base64.b64decode(data)))
            if n==0:im.save(folder/f"{name}.webp",quality=93)
            im=im.resize((320,320),Image.Resampling.LANCZOS)
            sheet.paste(im,(n*320,0),im)
        sheet.save(f"data/avatar-{name}.png")
    b.close()
