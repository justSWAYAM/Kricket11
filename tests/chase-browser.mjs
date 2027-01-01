// With Playwright installed, run `node tests/chase-browser.mjs` against local Compose.
import { createRequire } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { options } from "./chase-live.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const dir = join(tmpdir(), "opencode", "chase-shots");
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
const url = "http://localhost:3011";
const sizes = {
  desktop: [1360, 860],
  tablet: [768, 1024],
  phone: [390, 844],
  touch: [390, 844],
  compact: [320, 568],
};
async function play(device) {
  const [width, height] = sizes[device],
    desktop = device === "desktop",
    phone = ["phone", "touch", "compact"].includes(device),
    animated = desktop || device === "touch";
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: animated ? "no-preference" : "reduce",
    isMobile: phone,
    hasTouch: !desktop,
  });
  page.setDefaultTimeout(45000);
  const shot = (name) => page.screenshot({ path: join(dir, `${device}-${name}.png`) });
  const errors = [],
    username = "chase_" + randomUUID().replaceAll("-", "").slice(0, 26);
  let posts = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/chase")) posts++;
  });
  let registered = false;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") console.error(e.text().slice(0, 120));
  });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  if (phone)
    await page.addInitScript(() => localStorage.setItem("profile:guest", JSON.stringify({ avatar: "fox" })));
  await page.addInitScript(() => {
    window.audioEvents = [];
    window.labels = {};
    const text = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
      if (this.canvas.matches(".cmField canvas:nth-child(2)")) {
        const m = this.getTransform();
        window.labels[value] = {
          x: m.e / this.canvas.width,
          y: m.f / this.canvas.height,
          fill: this.fillStyle,
        };
      }
      return text.call(this, value, ...args);
    };
    window.contexts = [];
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.contexts.push(this);
      }
    };
    window.levels = [];
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...args) {
      if (dest === this.context.destination) {
        const ctx = this.context;
        if (!ctx.monitor) {
          const meter = (ctx.monitor = ctx.createAnalyser());
          const data = new Float32Array(meter.fftSize);
          const timer = setInterval(() => {
            if (ctx.state === "closed") {
              clearInterval(timer);
              return;
            }
            if (ctx.state !== "running") return;
            meter.getFloatTimeDomainData(data);
            const power = data.reduce((s, x) => s + x * x, 0) / data.length;
            window.levels.push({ at: performance.now(), rms: Math.sqrt(power) });
          }, 20);
        }
        connect.call(this, ctx.monitor);
      }
      return connect.call(this, dest, ...args);
    };
    window.framesPlayed = [];
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.matches("[data-phase=shot] .cmField canvas:last-child"))
        window.framesPlayed.push(performance.now());
      return clear.apply(this, args);
    };
    for (const proto of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
      const start = proto.start;
      proto.start = function (...args) {
        window.audioEvents.push({
          type: this.constructor.name,
          offset: args[1],
          loop: !!this.loop,
          at: performance.now(),
          hz: this.frequency?.value,
        });
        return start.apply(this, args);
      };
    }
  });
  const state = async (value) => page.waitForFunction((v) => window.contexts.at(-1)?.state === v, value);
  async function board(m) {
    const hud = page.locator(".cmBoard");
    assert.equal(await hud.locator(".cmTotal strong").innerText(), String(m.score));
    assert.equal(await hud.locator(".cmTarget strong").innerText(), String(m.target));
    assert.equal(
      await hud.locator(".cmRate strong").innerText(),
      m.left ? ((6 * Math.max(0, m.target - m.score)) / m.left).toFixed(2) : m.won ? "0.00" : "—",
    );
    assert.match(
      await hud.locator(".cmUser small").innerText(),
      new RegExp(`^${m.history.length} of 15 played$`, "i"),
    );
    const need = await hud.locator(".cmNeed").textContent();
    assert.ok(need.includes(m.won ? "Chase won" : String(m.target - m.score)));
    assert.ok(need.includes(String(m.left)));
    assert.equal(await hud.getAttribute("data-urgent"), String(!m.won && m.left > 0 && m.left <= 3));
    if (m.history.length)
      assert.equal(
        await hud.locator(".cmRecent span").last().innerText(),
        String(m.history.at(-1).runs || "DOT"),
      );
    assert.ok(await hud.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  }
  try {
    if (device === "tablet") {
      const registration = await page.request.post(url + "/api/auth/register", {
        data: { username, password: randomUUID(), avatar: "koala" },
      });
      assert.ok(registration.ok());
      registered = true;
    }
    await page.goto(url + "/#Chase%20Master");
    await btn("Start Game").waitFor();
    await page.locator(".cmWelcome img").evaluate((img) => img.decode());
    await shot("intro");
    assert.equal(posts, 0);
    assert.equal(await page.locator(".cmLevels,.cmBoard").count(), 0);
    assert.equal(await page.evaluate(() => window.audioEvents.length), 0);
    await btn("Start Game").click();
    assert.equal(posts, 0);
    await btn("Start match").waitFor();
    const timerSwitch = page.getByRole("switch",{name:"30-second timer"});
    assert.equal(await timerSwitch.getAttribute("aria-checked"),"false");
    await timerSwitch.click();
    await page.waitForTimeout(850);
    await shot("start");
    assert.ok(
      (await page.locator(".cmUser img").getAttribute("src")).includes(
        phone ? "fox" : registered ? "koala" : "tiger",
      ),
    );
    await btn("How to Play").click();
    await btn("Close").click();
    if (desktop) {
      await btn("Fullscreen").click();
      await btn("Fullscreen").click();
    }
    await btn("Mute").click();
    await btn("Unmute").click();
    const response = () =>
      page.waitForResponse((r) => r.url().endsWith("/api/chase") && r.status() === 200).then((r) => r.json());
    await btn("Start match").click();
    await page.getByRole("timer").waitFor();
    await btn("Pause").click();
    await timerSwitch.click();
    await state("suspended");
    await btn("Resume").click();
    assert.equal(await page.getByRole("timer").count(),0);
    await state("running");
    await btn("Mute").click();
    await state("suspended");
    await btn("Unmute").click();
    await state("running");
    await btn("Restart").click();
    await state("closed");
    await page.locator(".cmLevels button").first().click();
    let [m] = await Promise.all([response(), btn("Start match").click()]);
    await page.locator(".cmQuestion").waitFor();
    await board(m);
    const players = (await (await page.request.get(url + "/api/games")).json()).players;
    players.push(...m.extra.map(([id,name])=>({id,name})));
    const search = page.getByRole("combobox");
    await search.waitFor();
    await shot("question");
    await search.fill("koHli");
    await page.getByRole("option").first().waitFor();
    await search.press("ArrowDown");
    await search.press("ArrowUp");
    await search.press("Enter");
    await btn("Change").click();
    await search.fill("Kohlli");
    await page.getByRole("option").filter({ hasText: /kohli/i }).first().waitFor();
    let ball = 0;
    const wanted = [6, 4, 3, 2, 1, 0];
    const measured = [];
    while (m.question) {
      ball++;
      const values = options(m.question);
      const available = wanted.findIndex((r) => values.some((v) => v.reward === r));
      const want = animated
        ? wanted.length
          ? available < 0
            ? 0
            : wanted.splice(available, 1)[0]
          : 6
        : phone
          ? 0
          : ball < 12
            ? 0
            : 6;
      const p = values.find((v) => v.reward === want);
      const eventIndex = await page.evaluate(() => window.audioEvents.length);
      const name = players.find((v) => v.id === p.id).name;
      await search.fill(name);
      await page.getByRole("option", { name, exact: true }).first().click();
      if (ball === 1) {
        await page.route(
          "**/api/chase",
          async (route) => {
            await route.fetch();
            await route.abort();
          },
          { times: 1 },
        );
        await btn("Submit Answer").click();
        await btn("Retry answer").waitFor();
      }
      const [answer] = await Promise.all([
        response(),
        btn(ball === 1 ? "Retry answer" : "Submit Answer").dblclick(),
      ]);
      m = answer;
      assert.equal(m.history.length, ball);
      assert.equal(m.history.at(-1).runs, p.reward);
      if (animated) {
        if (ball === 1) {
          await btn("Pause").click();
          await page.waitForTimeout(2200);
          assert.equal(await page.locator(".cm").getAttribute("data-phase"), "shot");
          await btn("Resume").click();
        }
        await page.waitForTimeout(1180);
        await shot(`strike-${ball}`);
        await page.waitForTimeout(280);
        await shot(`flight-${ball}`);
      }
      await page.locator(".cmFeedback").waitFor();
      await board(m);
      if (ball === 14) await shot("final-ball");
      if (animated) {
        const labels = await page.evaluate(() => window.labels);
        assert.deepEqual(Object.keys(labels).sort(), ["1", "2", "3", "4", "6", "DOT"]);
        const lit = String(p.reward || "DOT");
        assert.deepEqual(
          Object.keys(labels).filter((k) => labels[k].fill === "#071310"),
          [lit],
        );
        const rect = await page.locator(".cmPlay").boundingBox();
        const card = await page.locator(".cmFeedback").boundingBox();
        const x = rect.x + labels[lit].x * rect.width,
          y = rect.y + labels[lit].y * rect.height;
        assert.ok(
          x < card.x || x > card.x + card.width || y < card.y || y > card.y + card.height,
          `Feedback covered ${lit}`,
        );
        await shot(`impact-${p.reward}`);
        await page.waitForTimeout(p.reward === 6 ? 2700 : p.reward === 4 ? 1480 : 980);
        const { events, peak, energy } = await page.evaluate((from) => {
          const events = window.audioEvents.slice(from);
          const impact = (events.find((e) => e.type === "OscillatorNode")?.at ?? Infinity) + 850;
          const rms = window.levels.filter((l) => l.at >= impact).map((l) => l.rms);
          return { events, peak: Math.max(0, ...rms), energy: rms.reduce((sum, n) => sum + n * n, 0) * 0.02 };
        }, eventIndex);
        const reactions = events.filter((e) => e.offset !== undefined);
        assert.equal(reactions.length, p.reward >= 4 ? 2 : p.reward ? 1 : 0);
        const bat = events.filter((e) => e.type === "OscillatorNode" && e.hz !== 115);
        assert.equal(bat.length, p.reward ? 1 : 0);
        assert.equal(events.length, p.reward ? 2 + reactions.length : 0);
        if (reactions.length) assert.ok(Math.abs(reactions[0].at - bat[0].at - 850) < 110);
        measured.push([p.reward, +peak.toFixed(4), +energy.toFixed(6)]);
      }
      if (ball === 1) await shot("feedback");
      if (ball !== 2 && !(animated && p.reward === 6)) await page.locator(".cmFeedback button").click();
    }
    await page.locator(".cmResults").waitFor();
    await state("closed");
    await board(m);
    if (animated) {
      assert.equal(wanted.length, 0);
      console.log("[reward, crowd peak RMS, approximate energy]", measured);
      const energy = (runs) => measured.find(([r]) => r === runs)[2];
      assert.ok(
        energy(6) > energy(4) &&
          energy(4) > energy(3) &&
          energy(3) > energy(2) &&
          energy(2) > energy(1) &&
          energy(1) > energy(0),
      );
    }
    await shot("result");
    await page.locator("summary").last().click();
    assert.equal(await page.locator(".cmResults li").count(), ball);
    assert.equal(m.won, animated || registered);
    if (registered) {
      assert.equal(ball, 15);
      await page.waitForFunction(async () =>
        (await (await fetch("/api/me")).json()).results.some(
          (r) => r.game === "Chase Master" && r.score === 1,
        ),
      );
    }
    const events = await page.evaluate(() => window.audioEvents.length);
    assert.equal(events, m.history.reduce((n,b)=>n+(b.runs>=4?4:b.runs?3:0),0));
    const timing = await page.evaluate(() => {
      const times = window.framesPlayed;
      const gaps = times
        .slice(1)
        .map((t, i) => t - times[i])
        .filter((n) => n < 300)
        .sort((a, b) => a - b);
      return {
        frames: times.length,
        median: gaps[Math.floor(gaps.length * 0.5)],
        p95: gaps[Math.floor(gaps.length * 0.95)],
      };
    });
    console.log(device, ball, m.score, events, timing, errors);
    assert.deepEqual(errors, []);
    await btn("Play Again").click();
    await btn("Start match").waitFor();
    await btn("Start match").click();
    await state("running");
    await btn("Exit").click();
    await state("closed");
    assert.ok(await page.evaluate(() => window.contexts.every((c) => c.state === "closed")));
    await page.locator("#games").waitFor();
    await page.getByRole("button", { name: "Finisher" }).click();
    await page.locator(".cabinet canvas.lit").waitFor();
    await page.locator(".cabinet").scrollIntoViewIfNeeded();
    await shot("cabinet");
    if (m.won) await page.getByText("Unlocked", { exact: false }).first().waitFor();
    await page.locator("#games").scrollIntoViewIfNeeded();
    await shot("games");
    await page.locator("#games").getByRole("button", { name: "Grid", exact: true }).click();
    await page.locator("#gridGame").waitFor();
  } catch (e) {
    await shot("failed");
    console.error(errors);
    throw e;
  } finally {
    await page.close();
    if (registered)
      execFileSync(
        "docker",
        ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "cricket", "-v", "ON_ERROR_STOP=1"],
        { input: `DELETE FROM app."Account" WHERE username='${username}';` },
      );
  }
}
try {
  for (const device of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(sizes))
    await play(device);
} finally {
  await browser.close();
}
