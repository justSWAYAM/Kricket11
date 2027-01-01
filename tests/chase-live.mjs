// Run locally with `node tests/chase-live.mjs` against the Compose stack.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { tsImport } from "tsx/esm/api";
const {chaseStats,chaseSplits}=await tsImport("../apps/api/src/chase-stats.ts",import.meta.url);
function rows(sql) {
  const args=process.env.PGHOST ? ["psql"] : ["docker","compose","exec","-T","db","psql","-U","postgres","cricket"];
  return JSON.parse(execFileSync(args[0],[...args.slice(1),"-Atc",`select json_agg(t) from (${sql}) t`],
    {encoding:"utf8",maxBuffer:32*1024*1024}));
}
export const careers=rows(`SELECT player_id AS id,count(*) AS matches,
 sum(runs) AS runs,sum(fours) AS fours,sum(sixes) AS sixes,sum(wickets) AS wickets,
 sum(catches) AS catches,count(*) filter(where wickets>=3) AS "threeWicketGames"
 FROM ipl.player_match GROUP BY player_id`);
const {boards,pool}=chaseStats(careers,rows(chaseSplits.sql),new Map(careers.map(p=>[p.id,{name:p.id}])));
export function options({ threshold: t, metric: k, context }) {
  const board=boards.get(context);
  const players=[...board.values()];
  const sorted = players.filter((p) => p[k] > t).sort((a, b) => a[k] - b[k]);
  const ranked = sorted[0][k] > t * 1.1;
  return players.map((p) => {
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
  const ipl=pool.filter(q=>q.format==="IPL");
  assert.deepEqual(new Set(ipl.map(q=>q.scope)),new Set(["format","ground","team"]));
  for(const p of careers) {
    const total=boards.get("IPL matches").get(p.id);
    for(const k of ["runs","wickets","sixes","fours","matches","catches"]) assert.equal(total[k],p[k]);
    assert.ok(total.innings<=total.matches);
  }
  const iconic=rows(`SELECT kind,label FROM editorial.picks WHERE tier='iconic'`);
  assert.ok(pool.some(q=>q.scope==="ground"));
  assert.ok(pool.some(q=>q.scope==="team" && q.format!=="IPL"));
  const t20Players=rows(`SELECT DISTINCT player_id FROM international.appearances a
    JOIN international.matches m ON m.id=a.match_id WHERE m.format='T20I'`);
  assert.equal(boards.get("T20Is").size,t20Players.length);
  for(const q of pool) {
    if(q.scope!=="format") {
      const kind=q.scope==="ground"?"venue":q.format==="IPL"?"franchise":"team";
      const qualifier=kind==="venue"?" at ":" for ";
      const label=q.context.split(qualifier)[1]?.replace(/ since 2010$/,"");
      assert.ok(iconic.some(p=>p.kind===kind && p.label===label),q.context);
    }
    assert.ok(!("upper" in q));
    const valid=options(q).filter(p=>p.reward);
    assert.ok(new Set(valid.map(p=>p[q.metric])).size>=5);
    assert.ok(valid.some(p=>p.reward===6));
  }
  console.log({milestones:pool.length,ipl:ipl.length,contexts:new Set(pool.map(q=>q.context)).size});
  const post = (body) =>
    fetch(`${process.env.API_ORIGIN || "http://localhost:4011"}/chase`, {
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
      deck.add(m.question.context + metric + threshold);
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
  assert.ok(categories.size >= 5);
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
