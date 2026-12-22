"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,CheckCircle2,Flame,Grid2X2,ListOrdered,Trophy,UserRoundSearch} from "lucide-react";
import {dailyWins,type Pack} from "@cricket/game-engine";
import {Picker,type Index} from "./players";
import {request,useProgress} from "./progress";
import {Segments} from "./segments";

export const dailyGames=[
  {name:"Mystery Player",goal:"Find today’s hidden IPL player.",icon:UserRoundSearch},
  {name:"Grid",goal:"Fill all nine squares solo without hints.",icon:Grid2X2},
  {name:"Top 10",goal:"Name all ten leaders before you run out of turns.",icon:ListOrdered},
  {name:"Higher or Lower",goal:"Make five correct calls in a row.",icon:Flame}
];
type Go=(name:string)=>void;

export function Daily({pack,go}:{pack:Pack;go:Go}){
  const {history}=useProgress();
  const wins=dailyWins(history,pack.day);
  const complete=wins.size===dailyGames.length;
  return <section id="daily">
    <div className="dailySummary">
      <div><span className="eyebrow">{pack.day} · Resets at midnight IST</span>
        <h2>{complete?"Daily challenge complete!":"Win all four games"}</h2></div>
      <strong>{complete&&<Trophy size={24}/>}{wins.size}/{dailyGames.length}</strong>
    </div>
    <div className="dailyTrack" aria-hidden="true">{dailyGames.map(g=><i key={g.name} data-won={wins.has(g.name)}/>)}</div>
    <p>{complete?"You won every game today. Come back tomorrow for a new challenge.":"Play in any order. Each win counts once, and you can retry any game."}</p>
    {dailyGames.map(({name,goal,icon:Icon})=>{
      const done=wins.has(name),paused=pack.disabled.includes(name);
      return <button className="dailyCard" key={name} data-won={done} disabled={paused} onClick={()=>go("Daily/"+name)}>
        <Icon size={23}/><span><b>{name==="Grid"?"Cricket Grid":name}</b><small>{goal}</small></span>
        <strong>{done?<><CheckCircle2 size={18}/>Won</>:paused?"Paused":<>Play<ArrowRight size={16}/></>}</strong>
      </button>;
    })}
  </section>;
}

export function DailyGoal({tab,day,go}:{tab:string;day:string;go:Go}){
  const {history}=useProgress();
  const wins=dailyWins(history,day);
  const done=wins.has(tab);
  return <div className="dailyGoal">
    <span aria-live="polite">{done?(wins.size===dailyGames.length?"Daily challenge complete!":"Daily goal complete"):dailyGames.find(g=>g.name===tab)?.goal}</span>
    <button onClick={()=>go("Daily")}>{wins.size}/{dailyGames.length} won <ArrowRight size={15}/></button>
  </div>;
}

type Run={day:string;accountId:string|null;round:number;budget:number|null;guesses:{id:string;score:number}[]};
export function Mystery({index,day}:{index:Index;day:string}){
  const {record,session:{user}}=useProgress();
  const accountId=user?.id??null;
  const [run,setRun]=useState<Run>();
  const [budget,setBudget]=useState(20);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(false);
  const field=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let live=true;
    request<Run>("mystery").then(data=>{
      if(!live)return;
      if(data.day!==day||data.accountId!==accountId)throw Error("Reload to get today’s game.");
      setRun(data);
      if(data.budget)setBudget(data.budget);
    }).catch(()=>{if(live)setError("Couldn’t load your game. Reload to try again.")});
    return ()=>{live=false};
  },[accountId,day]);
  const guesses=retry?[]:run?.guesses??[];
  const last=guesses.at(-1);
  const won=last?.score===100;
  const exhausted=!won&&guesses.length>=budget;
  const ranked=guesses.map((g,i)=>({...g,turn:i+1})).sort((a,b)=>b.score-a.score);
  useEffect(()=>{
    if(!run||!won)return;
    record({key:"mystery:"+day,day,game:"Mystery Player",score:1,total:1,
      detail:`${run.guesses.length}/${run.budget} guesses · Round ${run.round}`,playedAt:new Date().toISOString()});
  },[run,won,record,day]);
  async function select(player:string){
    if(!run||busy||won||exhausted)return;
    setBusy(true);setError("");
    try{
      const next=await request<Run>("mystery",{day,player,budget,round:run.round+Number(retry),accountId});
      setRun(next);setRetry(false);setBudget(next.budget??budget);
    }catch(e){setError(e instanceof Error?e.message:"Couldn’t score that guess. Try again.")}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!busy&&last&&!won&&!exhausted&&matchMedia("(pointer:fine)").matches)field.current?.querySelector("input")?.focus();
  },[busy,last,won,exhausted]);
  if(!run)return <p role="status">{error||"Loading today’s player…"}</p>;
  return <div className="mystery">
    <div className="dailySummary"><span className="eyebrow">Round {run.round+Number(retry)}</span>
      <b>{guesses.length} / {budget} guesses</b></div>
    <p>Guess a player with at least 50 IPL matches. Higher scores mean a closer match. Only the right name scores 100.</p>
    <details><summary>How scores work</summary>
      <p>Any IPL player can be a guess. Compare their latest IPL franchise, past teams, shared squad seasons, national side, estimated role, birth year, playing era and experience. Roles are inferred from batting, bowling and keeping records.</p>
      <p>Scores range from −52 to 100. A negative score means little overlap. Try teammates of your closest guesses.</p>
    </details>
    {!guesses.length&&<div className="guessBudget" inert={busy}>
      <b>Guess limit</b>
      <Segments aria-label="Guess limit" value={String(budget)} onValueChange={v=>setBudget(Number(v))}
        options={[10,20,100].map(n=>({value:String(n),label:String(n)}))}/>
    </div>}
    {!won&&!exhausted&&<div ref={field}><Picker index={index} used={guesses.map(g=>g.id)} select={select} disabled={busy}/></div>}
    <div role="status">{error|| (busy?"Scoring…":won?`${index.name(last.id)} is today’s player!`:
      exhausted?"Out of guesses. Retry the same player with a fresh limit.":last?`Latest: ${index.name(last.id)} · ${last.score}`:"")}</div>
    {exhausted&&<button onClick={()=>{setRetry(true);setError("")}}>Try again</button>}
    {!!guesses.length&&<>
      <h3>Closest guesses</h3>
      <ol className="guessList">{ranked.map(g=><li key={g.id} data-latest={g.turn===guesses.length}>
        <small>#{g.turn}</small><span>{index.name(g.id)}</span>
        <i aria-hidden="true" style={{width:`${(g.score+52)/152*100}%`}}/>
        <b className={g.score<0?"cold":""}>{g.score}</b>
      </li>)}</ol>
    </>}
  </div>;
}
