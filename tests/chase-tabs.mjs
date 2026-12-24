// Run against Compose with Node 22+. Use native tab visibility (automation
// frameworks can force every tab to report itself as visible).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const profile = mkdtempSync(join(tmpdir(), "chase-tabs-"));
const chrome = spawn(process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", [
  `--user-data-dir=${profile}`,
  "--remote-debugging-port=0",
  "--no-first-run",
  "--no-default-browser-check",
  "--headless=new",
  "--enable-unsafe-swiftshader",
  "--window-size=1360,860",
  "about:blank",
]);
const exit = once(chrome, "exit");
let socket;
try {
  const endpoint = await new Promise((resolve, reject) => {
    chrome.stderr.on("data", (chunk) => {
      const url = chunk.toString().match(/DevTools listening on (ws:\S+)/);
      if (url) resolve(url[1]);
    });
    chrome.on("error", reject);
    chrome.on("exit", () => reject(Error("Chrome exited before startup")));
  });
  socket = new WebSocket(endpoint);
  await once(socket, "open");
  let id = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  };
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(Error(m.error.message)) : resolve(m.result)));
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  async function tab() {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const evaluate = async (expression) => {
      const v = await send("Runtime.evaluate", { expression, returnByValue: true, userGesture: expression.includes("clickButton(") }, sessionId);
      if (v.exceptionDetails) throw Error(v.exceptionDetails.exception?.description);
      return v.result.value;
    };
    async function until(expr) {
      for (let i = 0; i < 150; i++) {
        if (await evaluate(`Boolean(${expr})`)) return;
        await wait(100);
      }
      throw Error(`Timeout: ${expr}`);
    }
    await send("Page.enable", {}, sessionId);
    await send(
      "Page.addScriptToEvaluateOnNewDocument",
      {
        source: `(()=>{
      window.frameCount=0;
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>raf(t=>{window.frameCount++;fn(t)});
      window.gls=[];
      window.AudioContext=class extends AudioContext {
        constructor(...args){super(...args);window.matchSound=this}
      };
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(...args){
        const gl=get.apply(this,args);
        if(gl && args[0]==='webgl2' && this.closest('.cmField') && !gls.includes(gl)) gls.push(gl);
        return gl;
      };
      window.stats=()=>({hidden:document.hidden,frames:frameCount,contexts:gls.filter(g=>!g.isContextLost()).length,
        pixels:[...document.querySelectorAll('.cmField canvas')].reduce((s,c)=>s+c.width*c.height,0)});
      window.clickButton=name=>[...document.querySelectorAll('.cm button')].find(b=>b.innerText.trim().toLowerCase()===name).click();
    })()`,
      },
      sessionId,
    );
    await send("Page.navigate", { url: "http://localhost:3011/#Chase%20Master" }, sessionId);
    await until(`document.querySelector('.cmWelcome') && gls.length`);
    async function fieldHash() {
      const clip = await evaluate(`(()=>{
        const {x,y,width,height}=document.querySelector('.cmPlay').getBoundingClientRect();
        return {x:x+scrollX,y:y+scrollY,width,height,scale:1};
      })()`);
      const { data } = await send("Page.captureScreenshot", { clip, captureBeyondViewport: true }, sessionId);
      return createHash("sha256").update(data, "base64").digest("hex");
    }
    return { evaluate, until, fieldHash, focus: () => send("Target.activateTarget", { targetId }) };
  }
  const first = await tab();
  await wait(1500);
  const intro = await first.evaluate("stats()");
  await first.evaluate(`clickButton('start game')`);
  await first.until(`document.querySelector('.cmLevels') && gls.length>=2`);
  await wait(1200);
  const setup = await first.evaluate("stats()");
  await wait(2000);
  const idle = (await first.evaluate("frameCount")) - setup.frames;
  console.log({ intro, setup, idleCallbacksIn2s: idle });
  await first.evaluate(`clickButton('start match')`);
  await first.until(`document.querySelector('.cmQuestion')`);
  const question = await first.evaluate(`document.querySelector('.cmQuestion').textContent`);
  await first.evaluate(
    `window.testStyle=document.head.appendChild(document.createElement('style'));testStyle.textContent='.cmLayer,.cmOverlay{opacity:0!important;transition:none!important}'`,
  );
  await wait(600);
  const before = await first.fieldHash();
  console.log("Field before", before);
  const tabs = [first];
  for (let i = 0; i < 3; i++) tabs.push(await tab());
  await first.until("document.hidden");
  await wait(6000);
  const stats = await Promise.all(tabs.map((t) => t.evaluate("stats()")));
  console.log("Four tabs", stats);
  await first.focus();
  await first.until(`!document.hidden && document.querySelector('.cmOverlay') && stats().contexts===2`);
  await wait(1500);
  const restored = await first.fieldHash();
  console.log("Field restored", restored);
  assert.equal(restored, before);
  await first.evaluate(`clickButton('resume')`);
  assert.equal(await first.evaluate(`document.querySelector('.cmQuestion').textContent`), question);
  if (!process.argv.includes("--baseline")) {
    assert.equal(intro.contexts, 1);
    assert.equal(idle, 0);
    for (const t of stats.slice(0, 3)) assert.ok(t.hidden && !t.contexts && !t.pixels);
    await first.until(`matchSound.state==='running'`);
    const warm = await first.evaluate("gls.length");
    await tabs[3].focus();
    await first.until(`document.hidden && matchSound.state==='suspended'`);
    await first.focus();
    await first.until(`!document.hidden && document.querySelector('.cmOverlay')`);
    assert.equal(await first.evaluate("gls.length"), warm);
    await first.evaluate(`clickButton('resume')`);
    await first.evaluate(`(()=>{
      const input=document.querySelector('.cmQuestion input');
      input.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Kohli');
      input.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await first.until(`document.querySelector('.cmQuestion [role=option]')`);
    await first.evaluate(`document.querySelector('.cmQuestion [role=option]').click()`);
    await first.until(`document.querySelector('.cmChoice')`);
    await first.evaluate(`clickButton('submit answer')`);
    await first.until(`document.querySelector('.cm').dataset.phase==='shot'`);
    await wait(850);
    await first.evaluate(`document.querySelector('.cm button[aria-label=Pause]').click()`);
    await first.until(`matchSound.state==='suspended'`);
    const paused = await first.fieldHash();
    assert.notEqual(paused,before);
    await tabs[3].focus();
    await first.until("document.hidden && !stats().contexts");
    await first.focus();
    await first.until(`!document.hidden && stats().contexts===2`);
    await wait(1500);
    assert.equal(await first.fieldHash(),paused);
    await first.evaluate(`testStyle.remove();clickButton('resume')`);
    await first.until(`document.querySelector('.cmFeedback')`);
    await first.until(`document.querySelector('.cmQuestion small')?.textContent.includes('02')`);
    console.log("Quick switch, suspended audio and pixel-identical mid-shot restore passed");
  }
} finally {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ id: 999999, method: "Browser.close" }));
  else chrome.kill();
  await exit;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
