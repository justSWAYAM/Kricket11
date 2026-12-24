"use client";
import {useEffect,useMemo,useState} from "react";
import {matchDay,TEAMS,NATIONALITIES,type Pack,type Ranking} from "@cricket/game-engine";
import {Grid} from "./grid";
import {useFinish,useProgress} from "./progress";
import {Picker,playerIndex,type Index} from "./players";
import {Difficulty} from "./segments";
import {HigherLower} from "./higher-lower";
import dynamic from "next/dynamic";
const Chase=dynamic(()=>import("./chase/game"),{ssr:false,loading:()=><p>Opening the stadium…</p>});
import {Victory} from "./victory";
import {Daily,DailyGoal,Mystery} from "./daily";

function TopTen({day,game,index,limit}:{day:string;game:Ranking;index:Index;limit:number}){
  const [guesses,setGuesses]=useState<string[]>([]);
  const [reveal,setReveal]=useState(false);
  const hits=game.answers.filter(a=>guesses.includes(a.id));
  const over=hits.length===10||guesses.length===limit||reveal;
  useFinish(over,day,limit===16?"Top 10":"Hard Top 10",hits.length,10,reveal?"Revealed":`${guesses.length} turns`);
  const last=guesses.at(-1);
  const visible=[...hits,...game.answers.filter(a=>!guesses.includes(a.id))]
    .slice(0,10).sort((a,b)=>b.value-a.value);
  return <>
    <h3>{game.title}</h3>
    <p>{hits.length}/10 · {limit-guesses.length} turns left · Cutoff ties accepted</p>
    <div className="rankingBoard"><ol className="leaders">{(over?game.answers:visible).map(a=><li key={a.id} className={guesses.includes(a.id)?"found":""}>
      {guesses.includes(a.id)?`✓ ${index.name(a.id)} · ${a.value}`:over?`${index.name(a.id)} · ${a.value}`:"—"}
    </li>)}</ol>{hits.length===10&&<Victory score={10}/>}</div>
    <div className="lastGuess" aria-live="polite">{last&&`${index.name(last)} · ${hits.some(a=>a.id===last)?"Correct":"Miss"}`}</div>
    {over?<p>{hits.length===10?"Complete!":<>Game over <button onClick={()=>{setGuesses([]);setReveal(false)}}>Try again</button></>}</p>:<>
      <Picker index={index} used={guesses} select={id=>setGuesses([...guesses,id])}/>
      <button onClick={()=>setReveal(true)}>Reveal answers</button></>}
  </>;
}

const cacheKey="games:v2";
let inFlight:Promise<Pack>|undefined;
function download(){
  if(!inFlight)inFlight=fetch("/api/games").then(async res=>{
    if(!res.ok)throw Error();
    const pack:Pack=await res.json();
    try{localStorage.setItem(cacheKey,JSON.stringify(pack))}catch{}
    return pack;
  }).finally(()=>{inFlight=undefined});
  return inFlight;
}

export function Games({tab,daily,go}:{tab:string;daily:boolean;go:(name:string)=>void}){
  const {ready,session:{user}}=useProgress();
  const [pack,setPack]=useState<Pack>();
  const [error,setError]=useState("");
  const [level,setLevel]=useState(0);
  const index=useMemo(()=>pack&&playerIndex(pack.players),[pack]);
  useEffect(()=>{
    let live=true;
    async function load(){
      try{
        const data=await download();
        if(live){setPack(data);setError("")}
      }catch{
        if(!live)return;
        try{
          const saved=JSON.parse(localStorage.getItem(cacheKey)||"null");
          if(saved?.players?.length){setPack(saved);setError("Using saved games.");return}
        }catch{}
        setError("Games unavailable. Reconnect to load.");
      }
    }
    void load();
    const check=()=>{if(live)void load()};
    window.addEventListener("online",check);
    return ()=>{live=false;window.removeEventListener("online",check)};
  },[]);
  const [expired,setExpired]=useState(false);
  useEffect(()=>{
    if(!pack)return;
    const check=()=>setExpired(pack.day!==matchDay(new Date()));
    check();
    const timer=setInterval(check,30000);
    document.addEventListener("visibilitychange",check);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",check)};
  },[pack]);
  if((daily||tab==="Daily")&&expired)return <button onClick={()=>location.reload()}>New daily challenge · Reload</button>;
  return <>
    <div hidden>{[...TEAMS,...NATIONALITIES].map(b=><img key={b.code} src={`/badges/${b.code}.webp`} alt=""/>)}</div>
    {error&&<p>{error}</p>}
    {expired&&<button onClick={()=>location.reload()}>Reload for today’s games</button>}
    {ready&&pack&&tab==="Daily"&&<Daily pack={pack} go={go}/>}
    {ready&&pack&&daily&&<DailyGoal tab={tab} day={pack.day} go={go}/>}
    {pack?.disabled?.includes(tab)?<p>This game is paused.</p>:pack&&index&&(!daily||ready)?<div className="gamePanel" id={tab==="Grid"?"gridGame":undefined} key={`${pack.day}:${daily}`}>
      {tab==="Mystery Player"&&<Mystery day={pack.day} index={index} key={user?.id??"guest"}/>}
      {tab==="Grid"&&<Grid pack={pack} index={index} daily={daily}/>}
      {tab==="Top 10"&&<>
        <Difficulty hard={level===1} change={hard=>setLevel(Number(hard))}/>
        <TopTen key={level} day={pack.day} game={pack.top[level]} limit={level?24:16} index={index}/>
      </>}
      {tab==="Higher or Lower"&&ready&&<HigherLower key={user?.id??"guest"} pack={pack} index={index} daily={daily}/>}
      {tab==="Chase Master"&&ready&&(pack.chase?<Chase key={user?.id??"guest"} config={pack.chase} index={index} day={pack.day} go={go}/>:<p>Reconnect to load Chase Master.</p>)}
    </div>:!error&&["Daily","Mystery Player","Grid","Top 10","Higher or Lower","Chase Master"].includes(tab)&&<p>Loading games…</p>}
  </>;
}
