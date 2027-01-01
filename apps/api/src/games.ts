import {readFileSync} from "node:fs";
import {targets,balls} from "./chase-engine.js";
import {chaseSplits,chaseStats,type Split} from "./chase-stats.js";
import {createHash} from "node:crypto";
import type {PrismaClient} from "@prisma/client";
import {buildStreakDeck,makeGrid,metricTags,NATIONALITIES,TEAMS,shuffled,matchDay,
  type Pack,type Totals,type GridPlayer} from "@cricket/game-engine";

const nations:Record<string,string>=JSON.parse(readFileSync(
  new URL("../../../database/editorial/grid-nations.json",import.meta.url),"utf8"));
type Person={id:string;name:string;aliases:string[];countries:string[];weight:number};

async function build(db:PrismaClient,day:string){
  const [people,stats,settings]=await db.$transaction([
    db.$queryRaw<Person[]>`
      SELECT p.id,coalesce(e.label,b.name,p.display_name) AS name,coalesce(e.weight,1) AS weight,
        array_remove(array_agg(DISTINCT a.name ORDER BY a.name)||ARRAY[p.display_name,b.name],NULL) AS aliases,
        coalesce(i.countries,ARRAY[]::text[]) AS countries
      FROM ipl.players p JOIN (SELECT DISTINCT player_id FROM ipl.player_match) t ON t.player_id=p.id
      LEFT JOIN ipl.aliases a ON a.player_id=p.id
      LEFT JOIN ipl.profiles b ON b.player_id=p.id
      LEFT JOIN editorial.picks e ON e.kind='player' AND e.entity_key=p.id
      LEFT JOIN (SELECT player_id,array_agg(DISTINCT team) countries FROM international.appearances GROUP BY player_id) i ON i.player_id=p.id
      GROUP BY p.id,b.name,e.label,e.weight,i.countries ORDER BY p.id`,
    db.$queryRaw<(Totals & {threeWicketGames:number})[]>`
      SELECT player_id AS id,franchise AS team,season,count(*)::int AS matches,
        sum(runs)::int AS runs,sum(fours)::int AS fours,sum(sixes)::int AS sixes,
        sum(wickets)::int AS wickets,sum(catches)::int AS catches,
        sum(balls_faced)::int AS balls,sum(dismissals)::int AS outs,
        sum(legal_balls)::int AS legal,sum(conceded)::int AS conceded,
        count(*) FILTER(WHERE runs>=100)::int AS centuries,
        count(*) FILTER(WHERE wickets=4)::int AS hauls,
        count(*) FILTER(WHERE wickets>=3)::int AS "threeWicketGames"
      FROM ipl.player_match GROUP BY GROUPING SETS ((player_id),(player_id,franchise),(player_id,season))
      ORDER BY player_id,franchise,season`,
    db.setting.findMany(),
  ],{isolationLevel:"RepeatableRead"});

  const config=new Map(settings.map(s=>[s.key,s.value]));
  for(const p of people){
    const alias=config.get("alias:"+p.id);
    if(alias)p.aliases.push(alias);
  }
  const byId=new Map(people.map(p=>[p.id,p]));
  const roster=new Map<string,GridPlayer>();
  for(const p of people){
    const country=nations[p.id]??NATIONALITIES.find(n=>p.countries.includes(n.name))?.code;
    roster.set(p.id,{id:p.id,name:p.name,aliases:[...new Set(p.aliases)].filter(a=>a!==p.name),
      tags:country?[country]:[]});
  }
  for(const t of stats)if(t.team){
    const p=roster.get(t.id)!;
    const code=t.team==="DCH"?"DQ":t.team==="RPS"?"RPSG":t.team;
    p.tags=[...new Set([...p.tags,code,...metricTags(t)])];
  }
  const players=[...roster.values()];
  const names=new Set(),duplicates=new Set();
  for(const p of players){
    if(names.has(p.name))duplicates.add(p.name);
    names.add(p.name);
  }
  for(const p of players)if(duplicates.has(p.name)){
    p.name+=` (${p.tags.filter(code=>TEAMS.some(t=>t.code===code)).join("/")} · ${p.id})`;
  }

  // Stable order and seed keep all API replicas on the same IST edition.
  let seed=Number(day.replaceAll("-",""));
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const hard:Pack["hard"]=[];
  const seen=new Set<string>();
  for(let i=0;i<100&&hard.length<5;i++){
    const board=makeGrid(players,true,random);
    const key=[...board.cols,...board.rows].sort().join("/");
    if(!seen.has(key)){hard.push(board);seen.add(key)}
  }
  if(hard.length!==5)throw Error("Insufficient hard grids");
  const career=stats.filter(t=>!t.team&&!t.season);
  const metrics=["runs","wickets","sixes","catches","fours"] as const;
  const seasons=shuffled([...new Set(stats.map(t=>t.season).filter(s=>s!==null))],random);
  const top=[null,seasons[0]].map((season,i)=>{
    const generated=shuffled(metrics,random)[0];
    const override=config.get(i?"top:hard":"top:easy");
    const metric=metrics.find(x=>x===override)??generated;
    const all=stats.filter(t=>!t.team&&t.season===season).map(t=>({id:t.id,value:t[metric]}))
      .sort((a,b)=>b.value-a.value);
    return {title:`IPL ${season??"all time"} · Most ${metric}`,answers:all.filter(x=>x.value>=all[9].value)};
  });
  const streak=buildStreakDeck(career.map(t=>({
    ...t,name:roster.get(t.id)!.name,weight:byId.get(t.id)!.weight
  })),random);
  const disabled=settings.filter(s=>s.key.startsWith("pause:")).map(s=>s.key.slice(6));
  const pack:Pack={day,players,hard,top,streak,disabled,chase:{targets,balls}};
  let pendingChase:Promise<ReturnType<typeof chaseStats>>|undefined;
  const chase=()=>pendingChase??=db.$queryRaw<Split[]>(chaseSplits)
    .then(splits=>chaseStats(career,splits,roster))
    .catch(err=>{pendingChase=undefined;throw err});
  const body=JSON.stringify(pack);
  // Keep statistical search server-side, separate from the browser name index.
  const directory=career.map(({id,matches,runs,wickets,sixes})=>{
    const {name,aliases}=roster.get(id)!;
    return {key:[name,...aliases].join(" ").toLowerCase(),row:{id,name,matches,runs,wickets,sixes}};
  }).sort((a,b)=>b.row.matches-a.row.matches||a.row.id.localeCompare(b.row.id));
  const search=(term:string)=>directory.filter(p=>p.key.includes(term)).slice(0,12).map(p=>p.row);
  return {career,search,chase,pack,body,etag:`"${createHash("sha256").update(body).digest("hex")}"`};
}

export function gameCache(db:PrismaClient){
  let date="",pending:ReturnType<typeof build>|undefined;
  return (refresh=false)=>{
    const day=matchDay(new Date());
    if(refresh||!pending||day!==date){
      date=day;
      pending=build(db,day).catch(e=>{if(date===day)pending=undefined;throw e});
    }
    return pending;
  };
}
