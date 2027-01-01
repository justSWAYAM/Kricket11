"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,ChartNoAxesColumn,ChevronDown,ChevronsDown,ChevronsUp,Flame,Globe2,Grid2X2,ListOrdered,Shield,Shirt,Shuffle,Trophy,UserRoundSearch} from "lucide-react";
import {SuccessMark} from "./marks";
import {dailyWins,mysteryClues,mysteryRole,mysteryScore,shuffled,type MysteryProfile,type Pack} from "@cricket/game-engine";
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
        <strong>{done?<><SuccessMark size={20}/>Won</>:paused?"Paused":<>Play<ArrowRight size={16}/></>}</strong>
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

type Guess=MysteryProfile&{score:number;clues:ReturnType<typeof mysteryClues>};
type Run={day:string;accountId:string|null;round:number;budget:number|null;guesses:Guess[];answer?:MysteryProfile};
const columns=["country","team","role","matches"] as const;
const labels={country:"Nation",team:"IPL team",role:"Role",matches:"Matches"};
const columnIcons={country:Globe2,team:Shield,role:Shirt,matches:ChartNoAxesColumn};
const hints={match:"Match",miss:"Different",higher:"More",lower:"Fewer"};
export function Mystery({index,day}:{index:Index;day:string}){
  const {record,session:{user}}=useProgress();
  const accountId=user?.id??null;
  const [run,setRun]=useState<Run>();
  const [budget,setBudget]=useState(20);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(false);
  const [practice,setPractice]=useState<{target:MysteryProfile;guesses:Guess[]}>();
  const catalog=useRef<Map<string,MysteryProfile>>(new Map());
  const deck=useRef<MysteryProfile[]>([]);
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
  const guesses=practice?.guesses??(retry?[]:run?.guesses??[]);
  const last=guesses.at(-1);
  const won=last?.score===100;
  const exhausted=!won&&guesses.length>=budget;
  const answer=practice?(won||exhausted?practice.target:undefined):retry?undefined:run?.answer;
  async function playMore(){
    if(busy||!run?.answer)return;
    setBusy(true);setError("");
    try{
      if(!catalog.current.size){
        const profiles=await request<MysteryProfile[]>("mystery/practice");
        catalog.current=new Map(profiles.map(p=>[p.id,p]));
      }
      if(!deck.current.length){
        const pool=[...catalog.current.values()].filter(p=>p.matches>=50&&p.id!==run.answer?.id);
        deck.current=shuffled(pool);
        if(practice&&deck.current.at(-1)?.id===practice.target.id)deck.current.unshift(deck.current.pop()!);
      }
      const target=deck.current.pop();
      if(!target)throw Error("No practice players available.");
      setPractice({target,guesses:[]});
    }catch{setError("Couldn’t load practice. Tap Play more to retry.")}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!run||!won||practice)return;
    record({key:"mystery:"+day,day,game:"Mystery Player",score:1,total:1,
      detail:`${run.guesses.length}/${run.budget} guesses · Round ${run.round}`,playedAt:new Date().toISOString()});
  },[run,won,practice,record,day]);
  async function select(player:string){
    if(!run||busy||won||exhausted)return;
    if(practice){
      const profile=catalog.current.get(player);
      if(!profile){setError("Choose a player with a complete profile.");return}
      const {target}=practice;
      const guess={...profile,score:mysteryScore(profile,target),clues:mysteryClues(profile,target)};
      setError("");setPractice({target,guesses:[...guesses,guess]});
      return;
    }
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
    <div className="dailySummary"><span className="eyebrow">{practice?"Practice":`Round ${run.round+Number(retry)}`}</span>
      <b>{guesses.length} / {budget} guesses</b></div>
    <div className="guessMeter"><i style={{width:`${100*guesses.length/budget}%`}}/></div>
    {practice&&<div className="practiceBar"><span>Practice won’t affect your daily result.</span>
      <button onClick={()=>{setPractice(undefined);setBudget(run.budget??20);setError("")}}>Back to daily</button></div>}
    {!answer&&<p>Guess any IPL player to get clues. The hidden player has played at least 50 matches.</p>}
    <details><summary>How scores work <ChevronDown size={15}/></summary>
      <p>Each tile compares your guess with the hidden player. Roles are Batsman, Bowler or All-rounder. N/A means no confirmed IPL team, including retired players. N/A matches only N/A.</p>
      <p>More or Fewer tells you whether the hidden player has played more or fewer IPL matches. Higher scores mean a closer guess. Only the right name scores 100.</p>
      <p>Wicketkeepers count as batsmen. Bowlers get extra credit for matching spin or pace, and all-rounders for matching batting or bowling. The closer the match counts, the better.</p>
      <p>Scores range from −52 to 100. Roles and contracts adapted from <a href="https://iplt20players.com/data">iplt20players.com</a> (16 Dec 2026, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</p>
    </details>
    {!guesses.length&&<div className="guessBudget" inert={busy}>
      <b>Guess limit</b>
      <Segments aria-label="Guess limit" value={String(budget)} onValueChange={v=>setBudget(Number(v))}
        options={[10,20,100].map(n=>({value:String(n),label:String(n)}))}/>
    </div>}
    {!won&&!exhausted&&<div ref={field}><Picker index={index} used={guesses.map(g=>g.id)} select={select} disabled={busy}/></div>}
    <div role="status">{error|| (busy?(answer?"Drawing a player…":"Scoring…"):answer?<div className="mysteryAnswer">
      <span className="eyebrow">{won?"You got it!":"Out of guesses"} · {practice?"Practice":"Today’s player"}</span>
      <h2>{index.name(answer.id)}</h2>
      <span>{[answer.country,answer.team??"N/A",mysteryRole(answer.role),`${answer.matches} IPL matches`].join(" · ")}</span>
    </div>:null)}</div>
    {answer&&<div className="mysteryActions">
      {exhausted&&!practice&&<button disabled={busy} onClick={()=>{setRetry(true);setError("")}}>Try again</button>}
      <button className="playMore" disabled={busy} onClick={playMore}><Shuffle size={16}/>Play more</button>
      <small>Unlimited practice · Random players</small>
    </div>}
    <div className="clueColumns">{columns.map(k=>{
      const Icon=columnIcons[k];
      return <span key={k}><Icon aria-hidden="true" size={17}/>{labels[k]}</span>;
    })}</div>
    {!last?<div className="clueBlank" aria-hidden="true">{columns.map(k=><span key={k}/>)}</div>:
      <ol className="guessList">{[...guesses].reverse().map((g,i)=><li key={g.id}>
        <div><small>#{guesses.length-i}</small>{index.name(g.id)}<b aria-label={`Score ${g.score}`}>{g.score}</b></div>
        {columns.map(k=>{
          const clue=g.clues[k];
          return <span key={k} data-clue={clue}>
            {k==="role"?mysteryRole(g.role):g[k]??"N/A"}<small>
              {clue==="higher"&&<ChevronsUp size={15} aria-hidden="true"/>}
              {clue==="lower"&&<ChevronsDown size={15} aria-hidden="true"/>}
              {hints[clue]}
            </small>
          </span>;
        })}
      </li>)}</ol>}
  </div>;
}
