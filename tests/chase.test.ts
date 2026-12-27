import { test } from "node:test";
import assert from "node:assert/strict";
import { arc, contact, flight, layout, point, pose, zones } from "../apps/web/app/chase/physics.ts";
import {
  reward,
  distribution,
  draw,
  targets,
  thresholds,
  deliver,
  summary,
  type Match,
  type Question,
} from "../apps/api/src/chase-engine.ts";

test("exact boundaries, equality and monotonic rewards", () => {
  assert.deepEqual(
    [999, 1000, 1001, 1100, 1101, 1250, 1251, 1500, 1501, 2000, 2001].map((n) => reward(n, 1000)),
    [0, 0, 6, 6, 4, 4, 3, 3, 2, 2, 1],
  );
  assert.equal(reward(1000, 1000, null, true), 6);
  assert.equal(reward(63, 50), 3);
  for (const t of Object.values(thresholds).flat()) {
    for (let n = t + 1; n <= 2 * t; n++) assert.ok(reward(n, t) >= reward(n + 1, t));
  }
});
test("sparse pools and tied percentile cutoffs", () => {
  assert.equal(distribution([1, 2], 5), undefined);
  const pool = Array.from({ length: 100 }, (_, i) => 200 + i);
  const { cuts } = distribution(pool, 100)!;
  assert.deepEqual(cuts, [209, 224, 244, 269]);
  pool[10] = 209;
  const tied = distribution(pool, 100)!.cuts;
  assert.equal(reward(pool[10], 100, tied), 6);
  assert.equal(reward(pool[11], 100, tied), 4);
});
test("each shot meets the blade after the bounce, stays visible and reaches its destination", () => {
  for (const [w, h] of [
    [1360, 550],
    [768, 720],
    [375, 540],
  ]) {
    const { unit, base, crease } = layout(w, h);
    assert.equal(new Set(zones.map((z) => z.runs)).size, 6);
    const { bars, width } = arc(w, h);
    assert.deepEqual(
      bars.map((b) => b.runs),
      [6, 4, 3, 2, 1, 0],
    );
    for (const z of bars) {
      for (const p of z.points)
        assert.ok(
          p.x > width / 2 && p.x < w - width / 2 && p.y > width / 2 && p.y + width / 2 < base - 1.35 * unit,
        );
      const at = (ms: number) => point(ms, z.runs, w, h);
      if (!z.runs) {
        for (let ms = 1008; ms <= contact + flight; ms += 5) {
          assert.deepEqual(pose(ms, 0), pose(0, 0));
          assert.ok(at(ms).x <= at(ms - 1).x);
          assert.ok(at(ms).y > base - unit);
        }
        assert.ok(at(contact + flight).x - crease < 2 * unit);
        continue;
      }
      const p = pose(contact, z.runs);
      assert.ok(Math.abs(at(contact).x - crease - unit * (p.x + 1.5 * Math.sin(p.angle))) < 1e-6);
      assert.ok(Math.abs(at(contact).y - base + unit * (p.y - 1.5 * Math.cos(p.angle))) < 1e-6);
      assert.ok(at(1008).y > at(900).y && at(1008).y > at(1100).y);
      for (let ms = contact; ms <= contact + flight; ms += 5) {
        const { x, y } = at(ms);
        assert.ok(x > 0 && x < w && y > 0 && y < h);
      }
      const end = at(contact + flight);
      assert.ok(Math.hypot(end.x - z.x, end.y - z.y) < 1e-6);
    }
  }
});
const pool = Object.entries(thresholds).flatMap(([metric, levels]) =>
  levels.map((threshold) => {
    const values = Array.from({ length: 20 }, (_, i) => threshold + i + 1);
    return { metric, threshold, ...distribution(values, threshold)! } as Question;
  }),
);
test("the closest qualifying answer can hit six even at low wicket thresholds", () => {
  for (const q of pool) {
    assert.equal(reward(q.threshold, q.threshold, q.cuts), 0);
    assert.equal(reward(q.threshold + 1, q.threshold, q.cuts), 6);
  }
});
test("balanced unique decks and reachable targets", () => {
  for (const target of Object.values(targets)) {
    const deck = draw(pool, target);
    assert.equal(new Set(deck).size, 15);
    assert.equal(new Set(deck.slice(0,7).map(q=>q.metric)).size,7);
    for (const category in thresholds) assert.ok([2,3].includes(deck.filter((q) => q.metric === category).length));
    deck.forEach((q, i) => assert.notEqual(q.metric, deck[i - 1]?.metric));
  }
  assert.throws(() => draw(pool, 91));
});
test("missing data, duplicates, early and last-ball wins and loss", () => {
  for (const target of [6, 90, 91]) {
    const match: Match = { deck: draw(pool, 26), target, history: [] };
    const player = { id: "", runs: 0, wickets: 0, fours: 0, sixes: 0, matches: 0, catches: 0, threeWicketGames: 0 };
    const first = match.deck[0];
    player[first.metric] = NaN;
    assert.throws(() => deliver(match, 1, player, ""));
    assert.equal(match.history.length, 0);
    while (summary(match).question) {
      const i = match.history.length,
        q = match.deck[i];
      player[q.metric] = q.threshold + 1;
      deliver(match, i + 1, player, "");
      assert.throws(() => deliver(match, i + 1, player, ""));
    }
    assert.equal(summary(match).won, target <= 90);
    assert.equal(summary(match).left, target === 6 ? 14 : 0);
  }
});
