import { test } from "node:test";
import assert from "node:assert/strict";
import { matchDay, choosePair } from "@cricket/game-engine";

test("everyone changes puzzle at midnight India time", () => {
  assert.equal(matchDay(new Date("2026-12-31T18:29:59Z")), "2026-12-31");
  assert.equal(matchDay(new Date("2026-12-31T18:30:00Z")), "2027-01-01");
});

test("ties and ambiguous names cannot produce a comparison", () => {
  const pool = [
    {id:"a",name:"A",value:10,weight:5},
    {id:"b",name:"B",value:10,weight:2},
    {id:"c",name:"A",value:12,weight:1},
  ];
  assert.throws(() => choosePair(pool, () => 0), /distinct/);
  const extra = {id:"d",name:"D",value:9,weight:1};
  assert.equal(choosePair([...pool,extra], () => 0).second.id,"d");
});
