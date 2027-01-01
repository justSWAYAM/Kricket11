import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dailyWins,mysteryClues,mysteryRole,mysteryScore,type MysteryProfile} from "@cricket/game-engine";

test("Mystery compares nationality, team including N/A, broad role and match count",()=>{
  const target:MysteryProfile={id:"a",team:"MI",country:"India",role:"Pacer",matches:120};
  const guess={...target,id:"b",birth:1950,teams:["CSK"],debut:1995};
  const score=(changes:Partial<MysteryProfile>)=>mysteryScore(target,{...guess,...changes});
  assert.equal(mysteryScore(target,target),100);
  assert.equal(score({}),99);
  assert.equal(score({country:"Australia",team:"CSK",role:"Batsman",matches:10}),-52);
  assert.ok(score({team:"CSK"})<score({}));
  assert.ok(score({country:"Australia"})<score({}));
  assert.ok(score({matches:119})>score({matches:60}));
  assert.equal(score({}),score({role:"Spinner"}));
  assert.equal(mysteryClues(target,{...guess,role:"Spinner"}).role,"match");
  assert.equal(mysteryClues(target,guess).team,"match");
  assert.equal(mysteryClues(target,{...guess,team:"CSK"}).team,"miss");
  assert.ok(score({role:"Spinner"})>score({role:"Batsman"}));
  const retired:MysteryProfile={...target,team:null,role:"Bowling all-rounder"};
  const batting:MysteryProfile={...guess,role:"Batting all-rounder"};
  const unassigned={...batting,team:null};
  assert.equal(mysteryClues(retired,unassigned).team,"match");
  assert.equal(mysteryClues(retired,batting).team,"miss");
  assert.equal(mysteryClues(batting,retired).team,"miss");
  assert.equal(mysteryScore(retired,unassigned),99);
  assert.equal(mysteryScore(retired,batting),score({team:"CSK"}));
  assert.equal(mysteryClues(retired,batting).role,"match");
  assert.equal(mysteryClues(retired,guess).role,"miss");
  assert.ok(mysteryScore(retired,batting)>mysteryScore(retired,guess));
  assert.equal(mysteryScore(retired,batting),mysteryScore(retired,{...batting,role:retired.role}));
  assert.equal(mysteryRole("Batsman"),"Batsman");
  assert.equal(mysteryRole(target.role),"Bowler");
  assert.equal(mysteryRole(retired.role),"All-rounder");
});

test("current and legacy player catalog uses five subroles and no retired team",()=>{
  const catalog=JSON.parse(readFileSync(new URL("../database/editorial/mystery-players.json",import.meta.url),"utf8"));
  for(const p of Object.values(catalog) as MysteryProfile[]){
    assert.ok(p.country);
    assert.ok(["Batsman","Spinner","Pacer","Batting all-rounder","Bowling all-rounder"].includes(p.role));
  }
  assert.equal(catalog.ba607b88.team,"RCB");
  assert.equal(catalog["4a8a2e3b"].role,"Batsman");
  assert.equal(catalog.bb18be76.role,"Spinner");
  assert.equal(catalog.bb18be76.team,null);
  assert.equal(catalog["91a4a398"].role,"Pacer");
  assert.equal(catalog["8abdf100"].country,"USA");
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
