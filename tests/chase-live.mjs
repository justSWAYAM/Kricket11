// Run locally with `node tests/chase-live.mjs` against the Compose stack.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const sql = `SELECT player_id,count(*),sum(runs),sum(fours),sum(sixes),sum(wickets),
 sum(catches),count(*) filter(where wickets>=3)
 FROM ipl.player_match GROUP BY player_id`;
export const careers = execFileSync(
  "docker",
  ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "cricket", "-Atc", sql],
  { encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/)
  .map((line) => {
    const [id, ...fields] = line.split("|"),
      [matches, runs, fours, sixes, wickets, catches, threeWicketGames] = fields.map(Number);
    return { id, matches, runs, fours, sixes, wickets, catches, threeWicketGames };
  });
export function options({ threshold: t, metric: k }) {
  const sorted = careers.filter((p) => p[k] > t).sort((a, b) => a[k] - b[k]);
  const ranked = sorted[0][k] > t * 1.1;
  return careers.map((p) => {
    const v = p[k],
      rank = sorted.findIndex((x) => x[k] === v);
    const runs =
      v <= t
        ? 0
        : ranked
          ? [6, 4, 3, 2, 1][[10, 25, 45, 70].filter((x) => rank * 100 >= x * sorted.length).length]
          : v * 10 <= t * 11
            ? 6
            : v * 4 <= t * 5
              ? 4
              : v * 2 <= t * 3
                ? 3
                : v <= t * 2
                  ? 2
                  : 1;
    return { ...p, reward: runs };
  });
}
async function live() {
  const post = (body) =>
    fetch("http://localhost:4011/chase", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const seen = new Set(),
    categories = new Set();
  for (const [level, target] of Object.entries({
    Easy: 20,
    Medium: 26,
    Hard: 36,
    Expert: 45,
    Legendary: 60,
  })) {
    let m = await (await post({ level })).json(),
      score = 0;
    assert.equal(m.target, target);
    const deck = new Set();
    for (let ball = 1; m.question; ball++) {
      const { metric, threshold } = m.question;
      categories.add(metric);
      deck.add(metric + threshold);
      assert.equal(deck.size, ball);
      const values = options(m.question);
      const wanted = level === "Easy" ? ([0, 1, 2, 3, 4, 6][ball - 1] ?? 6) : level === "Medium" ? 0 : 6;
      const p = values.find((p) => p.reward === wanted) ?? values.find((p) => p.reward === 6);
      const input = { id: m.id, player: p.id, ball };
      if (ball === 1) {
        assert.equal((await post({ ...input, player: "unknown" })).status, 409);
        const replies = await Promise.all([post(input), post(input)]);
        m = await replies[0].json();
        assert.deepEqual(await replies[1].json(), m);
        assert.equal((await post({ ...input, player: values.find((v) => v.id !== p.id).id })).status, 409);
      } else m = await (await post(input)).json();
      const answer = m.history.at(-1);
      assert.equal(answer.actual, p[metric]);
      assert.equal(answer.runs, p.reward);
      seen.add(answer.runs);
      score += p.reward;
      assert.equal(m.score, score);
      assert.equal(m.left, 15 - ball);
      assert.equal(m.won, score >= target);
    }
    console.log({ level, target, score, played: m.history.length });
    assert.equal(m.won, level !== "Medium");
  }
  console.log({ seen, categories });
  assert.equal(categories.size, 7);
  const start = await (await post({ level: "Easy" })).json();
  const timeout = { id: start.id, ball: 1, player: null };
  const missed = await (await post(timeout)).json();
  assert.equal(missed.left, 14);
  assert.equal(missed.score, 0);
  assert.equal(missed.history[0].actual, null);
  assert.deepEqual(await (await post(timeout)).json(), missed);
  assert.equal((await post({ ...timeout, player: careers[0].id })).status, 409);
}
if (process.argv[1]?.endsWith("chase-live.mjs")) await live();
