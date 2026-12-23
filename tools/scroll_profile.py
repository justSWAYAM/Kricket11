"""Compare scroll frame intervals on the same Chrome/GPU configuration."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={"width":1280,"height":800})
    page.add_init_script("""window.stalls=[];new PerformanceObserver(list=>{
      for(const item of list.getEntries())window.stalls.push([Math.round(item.duration),Math.round(scrollY)])
    }).observe({type:'longtask'})""")
    page.goto(os.getenv("WEB_URL","http://localhost:3011"))
    page.wait_for_selector(".stadium.arrived")
    page.wait_for_timeout(950)
    for selector in [".primary",".gameShelf .sectiontitle button",".scrollcue"]:
        print(selector,page.evaluate("""selector=>new Promise(resolve=>{
          const intervals=[];window.stalls=[];
          const target=document.querySelector(selector);
          let last=performance.now(),start=last;
          if(selector==='.scrollcue')window.dispatchEvent(new WheelEvent('wheel',{deltaY:-2400,cancelable:true}));
          else target.click();
          function log(){
            const t=performance.now();
            intervals.push(t-last);last=t;
            if(t-start<1800)return requestAnimationFrame(log);
            intervals.sort((a,b)=>a-b);
            resolve({y:Math.round(scrollY),frames:intervals.length,
              median:Math.round(intervals[Math.floor(intervals.length*.5)]),
              p95:Math.round(intervals[Math.floor(intervals.length*.95)]),
              worst:Math.round(intervals.at(-1)),stalls:window.stalls.slice(0,6)})
          }
          requestAnimationFrame(log)
        })""",selector))
    # Scroll immediately after guest history replaces the empty Profile.
    profile=browser.new_page(viewport={"width":390,"height":780})
    profile.add_init_script("""localStorage.setItem('history:guest',JSON.stringify(
      Array.from({length:120},(_,key)=>({game:'Grid',score:7,total:9,key:String(key),
      day:'2026-01-01',playedAt:'2026-01-01T12:00:00Z'}))))""")
    profile.goto(os.getenv("WEB_URL","http://localhost:3011")+"/#Profile")
    profile.get_by_role("radio",name="Results",exact=True).click()
    profile.wait_for_selector("ol li")
    profile.mouse.wheel(0,760)
    profile.wait_for_function("scrollY>690",timeout=3000)
    profile.get_by_role("button",name="Feedback",exact=True).click()
    profile.wait_for_selector("textarea")
    profile.wait_for_function("scrollY===0",timeout=3000)
    print("First wheel gesture on long Profile and navigation reset passed")
    browser.close()
