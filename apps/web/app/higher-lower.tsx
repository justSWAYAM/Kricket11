"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {ArrowDown,ArrowUp,Flame,Trophy,X} from "lucide-react";
import {SuccessMark} from "./marks";
import {ShareRun} from "./share-run";
import {drawComparison,type Comparison,type Pack} from "@cricket/game-engine";
import {bestRun,useFinish,useProgress} from "./progress";
import type {Index} from "./players";

const limit=6000;
const singular={runs:"run",wickets:"wicket",sixes:"six",fours:"four",catches:"catch"};
type Run={score:number;recent:Comparison[];phase:"ask"|"correct"|"over"|"timeout";deadline:number};

function CheckStats({players,q}:{players:string[];q:Comparison}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [revealed,setRevealed]=useState(false);
  function close(){
    setRevealed(false);
    dialog.current?.close();
  }
  return <>
    <button className="checkStats" onClick={()=>dialog.current?.showModal()}>Reveal stats</button>
    <dialog className="statDialog" ref={dialog} aria-labelledby="statTitle" onCancel={()=>setRevealed(false)}>
      {revealed?<>
        <h2 id="statTitle">IPL career {q.metric}</h2>
        <dl>{[q.first,q.second].map((value,i)=><div key={i}>
          <dt>{players[i]}</dt><dd>{value.toLocaleString("en-IN")}</dd>
        </div>)}</dl>
        <button autoFocus onClick={close}>Close</button>
      </>:<>
        <h2 id="statTitle">Are you sure you want to see the stat?</h2>
        <p>These totals could spoil a future Chase Master game.</p>
        <div className="answers">
          <button onClick={close}>No</button>
          <button onClick={()=>setRevealed(true)}>Yes</button>
        </div>
      </>}
    </dialog>
  </>;
}

function next(pack:Pack,score:number,recent:Comparison[]):Run{
  const question=drawComparison(pack.streak,score,recent);
  return {score,recent:[...recent.slice(-127),question],phase:"ask",deadline:Date.now()+limit};
}

function resume(key:string,pack:Pack):Run{
  try{
    const saved=JSON.parse(sessionStorage.getItem(key)||"null");
    if(saved?.day===pack.day&&Number.isSafeInteger(saved.score)&&saved.score>=0&&
      ["ask","correct"].includes(saved.phase)&&Array.isArray(saved.recent)&&
      saved.recent.length>0&&saved.recent.length<=128&&saved.recent.every((q:Comparison)=>{
        const values=pack.streak.decks.find(d=>d.metric===q.metric)?.values;
        return values&&values[q.a]===q.first&&values[q.b]===q.second&&q.first!==q.second;
      })){
      if(saved.phase==="correct")return saved;
      const now=Date.now();
      // A pre-timer save gets one initial deadline. Reopening a timed question
      // never starts a fresh clock, even when the page was suspended.
      const deadline=saved.deadline??now+limit;
      if(!Number.isSafeInteger(deadline)||deadline<=now||deadline>now+limit)
        return {...saved,phase:"timeout"};
      return {...saved,deadline};
    }
  }catch{}
  return next(pack,0,[]);
}

export function HigherLower({pack,index,daily}:{pack:Pack;index:Index;daily:boolean}){
  const {history,session:{user}}=useProgress();
  const key=`higher-lower:v1:${user?.id??"guest"}${daily?":daily":""}`;
  const [run,setRun]=useState(()=>resume(key,pack));
  const {score,recent,phase,deadline}=run;
  const won=daily&&score>=5;
  const meter=useRef<HTMLDivElement>(null);
  const cutoff=useRef(0);
  useLayoutEffect(()=>{
    if(phase!=="ask")return;
    const remaining=Math.max(0,Math.min(limit,deadline-Date.now()));
    cutoff.current=performance.now()+remaining;
    const bar=meter.current!.animate([
      {transform:"scaleX(1)"},{transform:"scaleX(0)"}
    ],{duration:limit,fill:"both"});
    let timer:number;
    function check(){
      clearTimeout(timer);
      const left=Math.min(deadline-Date.now(),cutoff.current-performance.now());
      if(left<=0){
        setRun(prev=>prev===run?{...prev,phase:"timeout"}:prev);
        return;
      }
      bar.currentTime=limit-left;
      timer=window.setTimeout(check,Math.ceil(left));
    }
    check();
    document.addEventListener("visibilitychange",check);
    window.addEventListener("pageshow",check);
    return ()=>{
      clearTimeout(timer);bar.cancel();
      document.removeEventListener("visibilitychange",check);
      window.removeEventListener("pageshow",check);
    };
  },[phase,deadline,run]);
  const keyboard=useRef(false);
  const primary=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(phase==="correct"&&!won){
      const timer=setTimeout(()=>setRun(next(pack,score,recent)),850);
      return ()=>clearTimeout(timer);
    }
    if(keyboard.current&&document.activeElement===document.body)primary.current?.focus();
    keyboard.current=false;
  },[phase,pack,score,recent,won]);
  const q=recent[recent.length-1];
  const players=[q.a,q.b].map(i=>index.name(pack.streak.ids[i]));
  const answer=q.second>q.first?"Higher":"Lower";
  const gap=Math.abs(q.second-q.first);
  const over=phase==="over"||phase==="timeout";
  const best=Math.max(score,bestRun(history));
  useFinish(over||won,pack.day,"Higher or Lower",score,won?5:score+1,won?"Daily five":"Streak");
  useEffect(()=>{
    try{
      if(over||won)sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify({...run,day:pack.day}));
    }catch{}
  },[key,over,won,pack.day,run]);
  function call(choice:string){
    // Timer callbacks can be throttled or queued behind the click.
    const late=Date.now()>=deadline||performance.now()>=cutoff.current;
    const correct=choice===answer;
    setRun(prev=>prev!==run||prev.phase!=="ask"?prev:late?{...prev,phase:"timeout"}:{
      ...prev,score:prev.score+Number(correct),phase:correct?"correct":"over"
    });
  }
  return <div className="streakGame" data-phase={phase}>
    <div className="streakBar">
      <span aria-live="polite" aria-atomic="true"><Flame size={19}/>Streak <b>{score}</b></span>
      <span><Trophy size={17}/>Best <b>{best}</b></span>
    </div>
    <div className="callClock" aria-hidden="true"><div ref={meter}/></div>
    <div className="duel" key={`${q.a}-${q.b}`}>
      <article>
        <h2>{players[0]}</h2>
        <div className="callSlot">
          <small>IPL career</small>
          <b className="callMetric">{q.metric}</b>
        </div>
      </article>
      <article aria-labelledby="candidate">
        <h2 id="candidate">{players[1]}</h2>
        <div className="callSlot">
          {phase==="ask"?<div className="candidateChoices" role="group" aria-label={`Does ${players[1]} have more or fewer IPL ${q.metric} than ${players[0]}?`}>
            <button ref={primary} onClick={e=>{keyboard.current=e.detail===0;call("Higher")}}><ArrowUp size={20}/>Higher</button>
            <button onClick={e=>{keyboard.current=e.detail===0;call("Lower")}}><ArrowDown size={20}/>Lower</button>
          </div>:over?<div className="callResult" role="status">
            <small>{phase==="timeout"?"Time’s up · Gap":"Lost by"}</small>
            <div>{gap.toLocaleString("en-IN")} {gap===1?singular[q.metric]:q.metric}</div>
            <span>Streak ended at {score}</span>
          </div>:<div className="callMetric" role="status">Correct!</div>}
        </div>
      </article>
      <span className="versus" aria-hidden="true">{phase==="ask"?"VS":over?<X/>:<SuccessMark size={40}/>}</span>
    </div>
    {won&&<p role="status">Five in a row! Daily goal complete.</p>}
    {over&&<div className="answers runActions">
      <button ref={primary} onClick={e=>{keyboard.current=e.detail===0;setRun(next(pack,0,recent))}}>Play again</button>
      <CheckStats players={players} q={q}/>
    </div>}
    {score>0?<ShareRun key={score} score={score}/>:phase==="ask"&&<div className="note">One miss ends your streak. No round limit.</div>}
  </div>;
}
