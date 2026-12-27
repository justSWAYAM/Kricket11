import {test} from "node:test";
import assert from "node:assert/strict";
import {solution,metricTags,winner,cellsFor,makeGrid,TEAMS,NATIONALITIES} from "@cricket/game-engine";

test("easy boards exclude DQ, KTK and PWI, including team selections",()=>{
  const tags=[...TEAMS,...NATIONALITIES].map(t=>t.code);
  const players=Array.from({length:9},(_,i)=>({id:String(i),name:String(i),tags,aliases:[]}));
  const excluded=["DQ","KTK","PWI"];
  for(const code of excluded)assert.throws(()=>makeGrid(players,false,Math.random,code),/unavailable/);
  let seed=41;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<100;i++){
    const {rows,cols}=makeGrid(players,false,random,i%2?"DC":"");
    assert.equal([...rows,...cols].some(code=>excluded.includes(code)),false);
    if(i%2)assert.ok(cols.includes("DC"));
  }
});

test("a hint can reserve a scarce player for a later square",()=>{
  assert.deepEqual(solution([["a","b"],["a"]]),["b","a"]);
  assert.equal(solution([["a","b"],["a"]],["b"]),null);
  assert.equal(solution([["a"],["a"]]),null);
});

test("hard tags use a single eligible franchise, avoid undefined rates and respect strict cutoffs",()=>{
  const row={team:"MI",runs:1500,balls:1000,outs:40,wickets:0,legal:0,conceded:0};
  assert.deepEqual(metricTags(row),["RUNS_1000","AVE_GT_35"]);
  assert.deepEqual(metricTags({...row,team:"GT"}),[]);
  const player={id:"a",tags:["MI","RR",...metricTags(row)]};
  assert.deepEqual(cellsFor({rows:["RR"],cols:["RUNS_1000","SR_GT_150"]},[player]),[["a"],[]]);
});

test("local multiplayer ends on a line or a full draw",()=>{
  assert.equal(winner(["X","","","","X","","","","X"]),"X");
  assert.equal(winner(["O","X","O","X","O","X","X","O","X"]),"Draw");
  assert.equal(winner(Array(9).fill("")),null);
});
