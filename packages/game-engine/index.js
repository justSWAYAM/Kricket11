/** @param {Date} now */
export function matchDay(now) {return calendar.format(now)}
const calendar=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"});

/** @param {{id:string,name:string,value:number,weight:number}[]} pool */
export function choosePair(pool, random = Math.random) {
  const draw = (items) => {
    let n = random() * items.reduce((sum, item) => sum + item.weight, 0);
    return items.find(item => (n -= item.weight) < 0);
  };
  const first = draw(pool);
  if (!first) throw new Error("Empty player pool");
  const second = draw(pool.filter(p => p.id !== first.id && p.value !== first.value && p.name !== first.name));
  if (!second) throw new Error("No distinct comparison");
  return { first, second };
}
import {TEAMS,NATIONALITIES,HARD_TEAMS,HARD_METRICS} from "./criteria.js";
export {TEAMS,NATIONALITIES,HARD_METRICS};
export {mysteryClues,mysteryRole,mysteryScore,dailyWins} from "./mystery.js";
export {buildStreakDeck,comparisonDifficulty,drawComparison,streakWeights} from "./streak.js";

export function metricTags(t) {
  if (!HARD_TEAMS.some(team=>team.code===t.team)) return [];
  const ratio=(n,d)=>d?n/d:NaN;
  const batting={Runs:t.runs,"4s":t.fours,"6s":t.sixes,Centuries:t.centuries,
    SR:ratio(100*t.runs,t.balls),Ave:ratio(t.runs,t.outs)};
  const bowling={Wkts:t.wickets,"4w":t.hauls,Ave:ratio(t.conceded,t.wickets),
    SR:ratio(t.legal,t.wickets),Econ:ratio(6*t.conceded,t.legal)};
  return HARD_METRICS.filter(m=>{
    const v=(m.statType==="Most Runs"?batting:bowling)[m.field];
    return m.operator==="gt"?v>m.value:m.operator==="lt"?v<m.value:v>=m.value;
  }).map(m=>m.code);
}

export function shuffled(items,random=Math.random){
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

export function cellsFor(board,players){
  return board.rows.flatMap(r=>board.cols.map(c=>players
    .filter(p=>p.tags.includes(r)&&p.tags.includes(c)).map(p=>p.id)));
}

// Bipartite matching: nonempty cells alone don't guarantee nine distinct players.
export function solution(cells,used=[]){
  const owner=new Map(), result=[];
  function place(i,seen){
    for(const id of cells[i]){
      if(seen.has(id)) continue;
      seen.add(id);
      if(!owner.has(id)||place(owner.get(id),seen)){
        owner.set(id,i);result[i]=id;return true;
      }
    }
    return false;
  }
  return cells.every((_,i)=>place(i,new Set(used)))?result:null;
}

const EASY_TEAMS=TEAMS.filter(t=>!["DQ","KTK","PWI"].includes(t.code));
export function makeGrid(players,hard=false,random=Math.random,team=""){
  const pick=(pool,n)=>shuffled(pool,random).slice(0,n).map(x=>x.code);
  if(team&&!hard){
    if(!EASY_TEAMS.some(t=>t.code===team))throw Error("Team unavailable in Easy Grid");
    const others=EASY_TEAMS.filter(t=>t.code!==team);
    const eligible=others.filter(t=>players.filter(p=>p.tags.includes(team)&&p.tags.includes(t.code)).length>=2);
    for(let i=0;i<200;i++){
      const rows=pick(eligible,3);
      const cols=[team,...pick(others.filter(t=>!rows.includes(t.code)),2)];
      const cells=cellsFor({rows,cols},players);
      if(rows.length===3&&cells.every(c=>c.length>=2)&&solution(cells))return {rows,cols};
    }
    throw Error("No solvable team grid");
  }
  for(let attempt=0;attempt<500;attempt++){
    const nations=hard?[]:pick(NATIONALITIES,Math.floor(random()*4));
    const teams=pick(hard?HARD_TEAMS:EASY_TEAMS,hard?3:6-nations.length);
    const rows=teams.slice(0,3);
    const cols=hard?pick(HARD_METRICS,3):shuffled([...teams.slice(3),...nations],random);
    if(hard&&new Set(cols.map(code=>{
      const metric=HARD_METRICS.find(m=>m.code===code);
      return metric.statType+metric.field;
    })).size<3)continue;
    const board=random()<.5?{rows,cols}:{rows:cols,cols:rows};
    const cells=cellsFor(board,players);
    if(cells.every(c=>c.length>=2)&&solution(cells))return board;
  }
  throw Error("No solvable grid");
}

export function winner(marks){
  for(const [a,b,c] of [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]){
    if(marks[a]&&marks[a]===marks[b]&&marks[a]===marks[c])return marks[a];
  }
  return marks.every(Boolean)?"Draw":null;
}

