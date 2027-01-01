"use client";
import {useEffect,useMemo,useState} from "react";
import {Database,Eye,XCircle} from "lucide-react";
import {SuccessMark} from "./marks";
import {matchDay,type Pack,type Ranking} from "@cricket/game-engine";
import {Grid} from "./grid";
import {useFinish,useProgress} from "./progress";
import {Picker,playerIndex,type Index} from "./players";
import {Difficulty} from "./segments";
import {HigherLower} from "./higher-lower";
import dynamic from "next/dynamic";
import {Victory} from "./victory";
import {Daily,DailyGoal,Mystery,dailyGames} from "./daily";

const Chase=dynamic(()=>import("./chase/game"),{ssr:false,loading:()=><p>Opening the stadium…</p>});
const gameTabs=new Set(["Daily","Chase Master",...dailyGames.map(g=>g.name)]);

function TopTen({day,game,index,limit}:{day:string;game:Ranking;index:Index;limit:number}){
  const [guesses,setGuesses]=useState<string[]>([]);
  const [reveal,setReveal]=useState(false);
  const hits=game.answers.filter(a=>guesses.includes(a.id));
  const over=hits.length===10||guesses.length===limit||reveal;
  useFinish(over,day,limit===16?"Top 10":"Hard Top 10",hits.length,10,reveal?"Revealed":`${guesses.length} turns`);
  const last=guesses.at(-1);
  const lastHit=hits.find(a=>a.id===last);
  const rank=(value:number)=>game.answers.findIndex(a=>a.value===value)+1;
  const misses=guesses.filter(id=>!hits.some(a=>a.id===id));
  // Keep accepted ties on the board even when they fall outside the first ten IDs.
  const visible=over?game.answers:[...hits,...game.answers.filter(a=>!guesses.includes(a.id))]
    .slice(0,10).sort((a,b)=>b.value-a.value);
  const split=game.title.indexOf(" · ");
  const scope=split<0?"IPL":game.title.slice(0,split);
  const metric=game.title.slice(split<0?0:split+3);
  const left=limit-guesses.length;
  return <div className="topTen">
    <span className="eyebrow">{scope}</span>
    <h2>{metric}</h2>
    {!over&&<p>Name the top 10 players in any order. Each guess uses one turn.</p>}
    <div className="tenStats">
      <span><b>{hits.length}/10</b> found</span>
      <span>{over?(hits.length===10?"Complete!":reveal?"Answers revealed":"Out of guesses"):<><b>{left}</b> {left===1?"guess":"guesses"} left</>}</span>
    </div>
    <div className="dailyTrack" aria-hidden="true">{Array.from({length:10},(_,i)=><i key={i} data-won={i<hits.length}/>)}</div>
    {!over&&<Picker index={index} used={guesses} select={id=>setGuesses([...guesses,id])}/>}
    <div className="lastGuess" aria-live="polite" data-miss={!over&&!!last&&!lastHit}>
      {over?hits.length<10&&"Green rows are your correct guesses.":last&&
        (lastHit?<><SuccessMark size={19}/>{index.name(last)} is ranked #{rank(lastHit.value)}.</>:
        <><XCircle size={16}/>{index.name(last)} isn’t in the top 10.</>)}
    </div>
    <div className="rankingBoard"><ol className="leaders" aria-label="Player rankings">{visible.map(a=>{
      const found=guesses.includes(a.id);
      const shown=found||over;
      return <li key={a.id} className={found?"found":""}>
        <span className="rankNumber">#{rank(a.value)}</span>
        {shown?<><span>{index.name(a.id)}</span><b>{a.value.toLocaleString("en-IN")}</b>{found&&<SuccessMark size={18} label="Found"/>}</>:
          <span className="emptyRank" aria-label="Unfilled"/>}
      </li>;
    })}</ol>{hits.length===10&&<Victory score={10}/>}</div>
    {!!misses.length&&<p className="tenMisses"><b>Misses ({misses.length})</b> {misses.map(id=>index.name(id)).join(" · ")}</p>}
    {game.answers.length>10&&<p>Anyone tied for the last spot counts.</p>}
    {!over?<div className="tenActions"><span>Revealing ends this round.</span>
      <button onClick={()=>setReveal(true)}><Eye size={16}/>Reveal answers</button></div>:
      hits.length<10&&<button onClick={()=>{setGuesses([]);setReveal(false)}}>Try again</button>}
  </div>;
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
    {error&&<p>{error}</p>}
    {expired&&<button onClick={()=>location.reload()}>Reload for today’s games</button>}
    {ready&&pack&&tab==="Daily"&&!pack.disabled.includes("Daily")&&<Daily pack={pack} go={go}/>}
    {ready&&pack&&daily&&!pack.disabled.includes("Daily")&&<DailyGoal tab={tab} day={pack.day} go={go}/>}
    {pack?.disabled?.some(g=>g===tab||daily&&g==="Daily")?<p>This game is paused.</p>:pack&&index&&(!daily||ready)?<div className="gamePanel" id={tab==="Grid"?"gridGame":undefined} key={`${pack.day}:${daily}`}>
      {tab==="Mystery Player"&&<Mystery day={pack.day} index={index} key={user?.id??"guest"}/>}
      {tab==="Grid"&&<Grid pack={pack} index={index} daily={daily}/>}
      {tab==="Top 10"&&<>
        <Difficulty hard={level===1} change={hard=>setLevel(Number(hard))}/>
        <TopTen key={level} day={pack.day} game={pack.top[level]} limit={level?24:16} index={index}/>
      </>}
      {tab==="Higher or Lower"&&ready&&<HigherLower key={user?.id??"guest"} pack={pack} index={index} daily={daily}/>}
      {tab==="Chase Master"&&ready&&(pack.chase?<Chase key={user?.id??"guest"} config={pack.chase} players={pack.players} index={index} day={pack.day} go={go}/>:<p>Reconnect to load Chase Master.</p>)}
    </div>:!error&&gameTabs.has(tab)&&<p>Loading games…</p>}
    {gameTabs.has(tab)&&<aside className="dataNote">
      <Database size={16} aria-hidden="true"/>
      <span><strong>Player data</strong> We update our database regularly to keep IPL records current. Sorry if a player is missing or their stats are out of date.</span>
    </aside>}
  </>;
}
