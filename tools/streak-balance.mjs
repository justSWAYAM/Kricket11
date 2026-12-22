// Run with Node 24 against a deployed edition. Fixed seed for reproducibility.
import assert from "node:assert/strict";
import {drawComparison,streakWeights} from "@cricket/game-engine";

const response=await fetch(`${process.env.API_URL??"http://127.0.0.1:4011"}/games`);
assert.ok(response.ok);
const {day,streak}=await response.json();
let seed=271;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const gaps=[[],[],[],[]];
const samples=10000;
console.log("IPL comparison edition",day);
const summary=[];
for(const score of [0,10,20,50]){
  const counts=[0,0,0,0],recent=[];
  let higher=0,repeat=0,rematch=0;
  for(let n=0;n<samples;n++){
    const q=drawComparison(streak,score,recent,random);
    assert.notEqual(q.metric,recent.at(-1)?.metric);
    assert.notEqual(q.first,q.second);
    const includes=id=>q.a===id||q.b===id;
    if(recent.slice(-8).some(p=>includes(p.a)||includes(p.b)))repeat++;
    if(recent.some(p=>includes(p.a)&&includes(p.b)))rematch++;
    recent.push(q);
    if(recent.length>128)recent.shift();
    gaps[q.tier].push(Math.abs(q.first-q.second)/Math.max(q.first,q.second));
    higher+=Number(q.second>q.first);
    counts[q.tier]++;
  }
  const expected=streakWeights(score);
  assert.ok(counts.every((n,i)=>Math.abs(n/samples-expected[i])<.025));
  assert.ok(Math.abs(higher/samples-.5)<.025);
  assert.equal(rematch,0);
  assert.equal(repeat,0);
  const [easy,medium,hard,expert]=counts;
  summary.push({score,easy,medium,hard,expert,higher,repeat,rematch});
}
console.table(summary);
const median=gaps.map(g=>g.sort((a,b)=>a-b)[Math.floor(g.length/2)]);
assert.ok(median.every((value,i)=>!i||value<median[i-1]));
console.log("Median relative gaps by tier:",median.map(x=>`${(100*x).toFixed(1)}%`));
