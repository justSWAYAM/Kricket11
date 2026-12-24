"use client";
import {useEffect,useState} from "react";
import type {Pack} from "@cricket/game-engine";
import {request} from "./progress";
import {GlassButton} from "./liquid-glass/glass-button";

const games=["Grid","Online Grid","Top 10","Higher or Lower","Mystery Player","Daily","Chase Master"];
const metrics=["runs","wickets","catches","sixes","fours"].map(m=><option key={m}>{m}</option>);
type Dashboard={
  users:number;settings:Record<string,string>;mysteryRuns:number;rooms:number;day:string;
  feedback:{id:string;game:string;message:string;resolved:boolean}[];
};

export function Feedback(){
  const [message,setMessage]=useState("");
  return <form onSubmit={async e=>{
    e.preventDefault();const form=e.currentTarget;
    try{await request("feedback",Object.fromEntries(new FormData(form)));form.reset();setMessage("Feedback sent.")}
    catch{setMessage("Unable to send feedback. Please retry.")}
  }}>
    <label>Topic<select name="game" aria-label="Topic">{[...games,"Player stats","Other"].map(g=><option key={g}>{g}</option>)}</select></label>
    <label>Feedback<textarea name="message" aria-label="Feedback" placeholder="What worked well, or what could we improve?" required maxLength={1000}/></label>
    <button>Send feedback</button><p role="status">{message}</p>
  </form>;
}

export function Admin(){
  const [data,setData]=useState<Dashboard>();
  const [pack,setPack]=useState<Pack>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    Promise.all([request<Dashboard>("admin"),request<Pack>("games")])
      .then(([dashboard,games])=>{setData(dashboard);setPack(games)})
      .catch(()=>setMessage("Cannot load admin data."));
  },[]);
  async function run(body:object){
    if(busy)return;
    setBusy(true);
    try{
      await request("admin",body);
      setData(await request<Dashboard>("admin"));
      setMessage("Saved. Reload to use the latest game pack.");
    }catch(e){setMessage((e as Error).message)}
    finally{setBusy(false)}
  }
  if(!data||!pack)return <p>{message||"Loading…"}</p>;
  const players=[...pack.players].sort((a,b)=>a.name.localeCompare(b.name))
    .map(p=><option key={p.id} value={p.id}>{p.name}</option>);
  return <section>
    <div className="honours">
      <div><strong>{data.users}</strong>Accounts</div>
      <div><strong>{pack.players.length}</strong>IPL players</div>
      <div><strong>{data.rooms}</strong>Open rooms</div>
      <div><strong>{data.mysteryRuns}</strong>Mystery runs</div>
    </div>
    <h3>Game controls</h3>
    <p>{data.day} · Daily covers the checklist and its four challenges; pausing Daily also pauses Mystery Player. Pausing Online Grid stops new admissions while existing matches can finish.</p>
    <p role="status">{message}</p>
    {games.map(game=>{
      const paused=!!data.settings["pause:"+game];
      return <GlassButton key={game} pull={false} disabled={busy} onClick={()=>run({type:"pause",game,paused:!paused})}>{`${paused?"Resume":"Pause"} ${game}`}</GlassButton>;
    })}
    <h3>Top 10 questions</h3>
    {["easy","hard"].map(level=><label key={level}>{level}
      <select value={data.settings["top:"+level]||""} onChange={e=>run({type:"top",level,metric:e.target.value})}>
        <option value="">Rotate daily</option>{metrics}
      </select></label>)}
    <h3>Player search aliases</h3>
    <form onSubmit={e=>{e.preventDefault();void run({type:"alias",...Object.fromEntries(new FormData(e.currentTarget))})}}>
      <select name="id" aria-label="Player">{players}</select>
      <input name="alias" aria-label="Search alias" maxLength={60} placeholder="Blank removes alias"/>
      <button disabled={busy}>Save alias</button>
    </form>
    {pack.players.filter(p=>data.settings["alias:"+p.id]).map(p=><p key={p.id}>{p.name}: {data.settings["alias:"+p.id]}</p>)}
    <h3>Feedback</h3>
    {data.feedback.map(f=><p key={f.id}>{f.game} · {f.message}
      <GlassButton pull={false} disabled={busy} onClick={()=>run({type:"feedback",id:f.id,resolved:!f.resolved})}>{f.resolved?"Reopen":"Resolve"}</GlassButton>
    </p>)}
  </section>;
}
