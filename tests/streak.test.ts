import {test} from "node:test";
import assert from "node:assert/strict";
import {buildStreakDeck,comparisonDifficulty,drawComparison,streakWeights,type Comparison} from "@cricket/game-engine";

function generator(seed:number){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
const random=generator(156);
const career=Array.from({length:220},(_,i)=>({
  id:String(i),name:`Player ${i}`,matches:30+i,weight:i%6?1:5,season:null,team:null,
  balls:300+i*11,legal:400+i*9,runs:400+i*24,sixes:20+i,fours:40+i*2,
  catches:15+Math.floor(i/2),wickets:20+i,outs:0,centuries:0,hauls:0,conceded:0
}));
const deck=buildStreakDeck(career,random);

test("close totals and misleading workloads increase difficulty independently of fame",()=>{
  const a={...career[0],runs:2000,balls:1400};
  const b={...career[1],runs:1700,balls:1000};
  const score=comparisonDifficulty(a,b,"runs");
  assert.equal(score,comparisonDifficulty(b,{...a,weight:100},"runs"));
  assert.ok(score>comparisonDifficulty(a,{...b,runs:900},"runs"));
  assert.ok(score<comparisonDifficulty(a,{...b,balls:1800},"runs"));
});

test("mixed difficulty increases in expectation, remains bounded and never becomes forced",()=>{
  let previous=0;
  for(const score of [0,1,5,10,20,50,1000,100000]){
    const weights=streakWeights(score);
    assert.ok(Math.abs(weights.reduce((n,p)=>n+p,0)-1)<1e-10);
    assert.ok(weights.every(w=>w>0));
    const hard=weights[2]+weights[3];
    assert.ok(hard>=previous&&hard<=.741);
    previous=hard;
  }
});

test("long runs outlive the deck, with balanced answers and no recent rematches",()=>{
  const recent:Comparison[]=[];
  let higher=0;
  const counts=[0,0,0,0];
  for(let i=0;i<5000;i++){
    const q=drawComparison(deck,i,recent,random);
    assert.notEqual(q.first,q.second);
    assert.notEqual(q.metric,recent.at(-1)?.metric);
    assert.ok(!recent.slice(-8).some(p=>[p.a,p.b].some(id=>id===q.a||id===q.b)));
    assert.ok(!recent.some(p=>[p.a,p.b].includes(q.a)&&[p.a,p.b].includes(q.b)));
    higher+=Number(q.second>q.first);
    counts[q.tier]++;
    recent.push(q);
    if(recent.length>128)recent.shift();
  }
  assert.ok(higher>2300&&higher<2700);
  assert.ok(counts.every(n=>n>100));
  assert.ok(counts[2]+counts[3]>3500);
});
