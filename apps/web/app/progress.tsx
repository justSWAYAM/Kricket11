"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {matchDay} from "@cricket/game-engine";

export type Entry={key:string;game:string;score:number;total:number;day:string;detail:string;playedAt:string};
type User={id:string;name:string;admin:boolean;username:string|null;avatar:string;favoriteTeam:string|null;provider:"google"|"password"};
type Session={user:User|null;google:boolean;results:Entry[]};
const guest:Session={user:null,google:false,results:[]};
const Context=createContext({session:guest,history:[] as Entry[],status:"",ready:false,
  record:(_entry:Entry)=>{},sync:async(_importGuest=false)=>{}});
export const useProgress=()=>useContext(Context);

export async function request<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
  const r=await fetch("/api/"+path,body===undefined?{cache:"no-store"}:
    {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||"Request failed");
  return data;
}
const read=(key:string):Entry[]=>{
  try{
    const rows=JSON.parse(localStorage.getItem(key)||"[]");
    return Array.isArray(rows)?rows.filter(r=>r&&typeof r.key==="string"&&typeof r.playedAt==="string"):[];
  }catch{return []}
};
function save(key:string,rows:Entry[]){
  try{localStorage.setItem(key,JSON.stringify(rows));return true}catch{return false}
}
function merge(rows:Entry[]){
  return [...new Map(rows.map(r=>[r.key,r])).values()].sort((a,b)=>b.playedAt.localeCompare(a.playedAt)).slice(0,500);
}
const guestKey="history:guest";
const graded=(r:Entry)=>r.game==="Daily"||r.game==="Mystery Player";
export function Progress({children}:{children:ReactNode}){
  const [session,setSession]=useState(guest);
  const [ready,setReady]=useState(false);
  const [status,setStatus]=useState("");
  const [history,setHistory]=useState<Entry[]>([]);
  const pending=useRef<Entry[]>([]);
  const active=useRef<User|null>(null);
  const busy=useRef(false);

  const sync=useCallback(async(importGuest=false,uploadOnly=false)=>{
    if(busy.current)return;
    busy.current=true;
    try{
      const info=uploadOnly&&active.current?null:await request<Session>("me");
      const user=info?info.user:active.current;
      if(active.current&&active.current.id!==user?.id){
        location.reload();return;
      }
      active.current=user;
      if(info)setSession(info);
      if(!user){
        setHistory(read(guestKey));setStatus("Guest · saved on this device");return;
      }
      const key="pending:"+user.id;
      const imports=importGuest?read(guestKey).filter(r=>!graded(r)):[];
      pending.current=merge([...pending.current,...read(key),...imports]);
      if(info)setHistory(merge([...pending.current,...info.results]));
      while(pending.current.length){
        const batch=pending.current.slice(0,100);
        await request("sync",{accountId:user.id,rows:batch});
        pending.current=pending.current.filter(r=>!batch.some(b=>b.key===r.key));
        save(key,pending.current);
      }
      if(importGuest)save(guestKey,read(guestKey).filter(graded));
      setStatus("Synced");
    }catch{setStatus("Offline or sync failed. Retry when connected.")}
    finally{busy.current=false;setReady(true)}
  },[]);
  useEffect(()=>{
    setHistory(read(guestKey));void sync();
    const online=()=>void sync();
    window.addEventListener("online",online);
    return ()=>window.removeEventListener("online",online);
  },[sync]);
  const record=useCallback((entry:Entry)=>{
    setHistory(rows=>merge([...rows,entry]));
    const user=active.current;
    if(!user){
      if(!save(guestKey,merge([...read(guestKey),entry])))setStatus("Storage unavailable · session only");
    }else if(!graded(entry)){
      pending.current=merge([...pending.current,entry]);
      save("pending:"+user.id,pending.current);
      setStatus("Pending sync");
      if(navigator.onLine)void sync(false,true);
    }
  },[sync]);
  return <Context.Provider value={{session,ready,status,history,record,sync}}>{children}</Context.Provider>;
}

export function useFinish(done:boolean,day:string,game:string,score:number,total:number,detail:string){
  const {record}=useProgress();
  const recorded=useRef(false);
  useEffect(()=>{
    if(!done){recorded.current=false;return}
    if(recorded.current)return;
    recorded.current=true;
    record({key:crypto.randomUUID(),day,game,score,total,detail,playedAt:new Date().toISOString()});
  },[done,day,game,score,total,detail,record]);
}

// Old ten-question results only prove a consecutive run if all ten were correct.
export function bestRun(history:Entry[]){
  return Math.max(0,...history.filter(r=>r.game==="Higher or Lower"&&
    (r.detail==="Streak"||r.detail==="Daily five"||r.score===10&&r.total===10)).map(r=>r.score));
}
export function currentStreak(history:Entry[]){
  const days=new Set(history.map(r=>r.day));
  const today=Date.now();
  let streak=0,offset=days.has(matchDay(new Date(today)))?0:1;
  while(days.has(matchDay(new Date(today-offset*86400000)))){streak++;offset++}
  return streak;
}
export function Results(){
  const {history}=useProgress();
  const streak=currentStreak(history);
  return <section className="playerResults">
    <h3>{history.length} {history.length===1?"result":"results"} · {streak} day play streak</h3>
    <p>{history.length?"Last 500 results · IST":"Finish a game to see your scores here."}</p>
    {[...new Set(history.map(r=>r.game))].map(game=>{
      const list=history.filter(r=>r.game===game);
      if(game==="Chase Master")return <div className="summaryRow" key={game}><strong>{game}</strong><span>{list.length} played · {list.filter(r=>r.score===1).length} won</span></div>;
      if(game==="Higher or Lower")return <div className="summaryRow" key={game}><strong>{game}</strong><span>{list.length} played · Best streak {bestRun(list)}</span></div>;
      return <div className="summaryRow" key={game}><strong>{game}</strong><span>{list.length} played · {list.reduce((n,r)=>n+r.score,0)}/{list.reduce((n,r)=>n+r.total,0)} points</span></div>;
    })}
    <ol>{history.map(r=><li key={r.key}><div><strong>{r.game}</strong><small>{r.day} · {r.detail}</small></div><b>{r.detail==="Streak"?`${r.score} in a row`:`${r.score}/${r.total}`}</b></li>)}</ol>
  </section>;
}
