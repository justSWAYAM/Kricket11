"""Compare three cold starts on the same Chrome/GPU setup, in milliseconds."""
import os
from statistics import median
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    samples = []
    for _ in range(3):
        page = browser.new_page(viewport={"width":1280, "height":800})
        cdp = page.context.new_cdp_session(page)
        cdp.send("Network.setCacheDisabled", {"cacheDisabled":True})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate":4})
        page.add_init_script("""{
          const s=window.startup={blocking:0,worst:0};
          new PerformanceObserver(list=>{
            for(const task of list.getEntries()){
              if(task.startTime<6000)s.blocking+=Math.max(0,task.duration-50);
            }
          }).observe({type:'longtask',buffered:true});
          let last;
          function sample(t){
            const copy=document.querySelector('.copy');
            if(copy&&+getComputedStyle(copy).opacity>.9)s.title??=Math.round(t);
            if(document.querySelector('.stadium.opening'))s.live??=Math.round(t);
            if(document.querySelector('.stadium.arrived'))s.arrived??=Math.round(t);
            if(last)s.worst=Math.max(s.worst,Math.round(t-last));
            last=t;
            if(t<6000)requestAnimationFrame(sample);
            else s.done=true;
          }
          requestAnimationFrame(sample);
        }""")
        page.goto(os.getenv("WEB_URL","http://localhost:3011"), wait_until="domcontentloaded")
        page.wait_for_function("startup.done")
        sample = page.evaluate("startup")
        samples.append(sample)
        print(sample)
        page.close()
    print("Median (ms):", {key:median(row[key] for row in samples)
          for key in ("title","live","arrived","blocking","worst") if all(key in row for row in samples)})
    browser.close()
