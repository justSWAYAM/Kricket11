import {test} from "node:test";
import assert from "node:assert/strict";
import {dailyWins,mysteryOverlap,mysteryScore} from "@cricket/game-engine";

test("only the hidden player earns 100; shared squad, role and country make close guesses",()=>{
  const target={id:"a",team:"MI",teams:["MI"],squads:["MI:2024"],country:"India",role:"Batter",birth:1996,debut:2019,last:2024,matches:85};
  const close={...target,id:"b"};
  const distant={id:"c",team:"CSK",teams:["CSK"],squads:["CSK:2008"],country:"Australia",role:"Bowler",birth:1975,debut:2008,last:2008,matches:5};
  assert.equal(mysteryScore(mysteryOverlap(target,target)),100);
  assert.equal(mysteryScore(mysteryOverlap(target,close)),99);
  assert.equal(mysteryScore(mysteryOverlap(target,distant)),-52);
  const teammate={...close,role:"Bowler",birth:1998};
  assert.ok(mysteryScore(mysteryOverlap(target,teammate))>=80);
  assert.ok(mysteryOverlap(target,teammate)>mysteryOverlap(target,{...teammate,squads:["MI:2023"]}));
  assert.equal(mysteryOverlap(target,teammate),mysteryOverlap(teammate,target));
});

test("daily progress requires distinct wins on the same edition",()=>{
  const day="2026-12-22";
  const row=(game:string,score:number,total:number,detail="")=>({game,score,total,detail,day});
  const failed=[row("Grid",8,9),row("Multiplayer",1,1),row("Higher or Lower",4,5,"Streak"),
    row("Top 10",7,10,"Revealed"),row("Daily",1,1),{...row("Mystery Player",1,1),day:"2026-12-21"}];
  assert.equal(dailyWins(failed,day).size,0);
  const wins=[row("Grid",9,9),row("Hard Grid",9,9),row("Hard Top 10",10,10),row("Higher or Lower",5,5,"Daily five")];
  assert.equal(dailyWins([...wins,...failed],day).size,3);
  assert.equal(dailyWins([...wins,row("Mystery Player",1,1)],day).size,4);
});
