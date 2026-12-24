"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowUpRight,LockKeyhole} from "lucide-react";
import {SuccessMark} from "./marks";
import {bestRun,currentStreak,useProgress} from "./progress";
import type {CabinetFrame} from "./cabinet";

const prizes=[
  {name:"Golden ball",game:"Grid",goal:9,rule:"Fill all nine squares without hints."},
  {name:"The ten cup",game:"Top 10",goal:10,rule:"Name all ten leaders in one round."},
  {name:"Crossed bats",game:"Higher or Lower",goal:10,rule:"Finish a run with at least 10 correct calls in a row."},
  {name:"Mystery Player",game:"Mystery Player",goal:1,rule:"Identify the hidden player in a daily challenge."},
  {name:"Finisher",game:"Chase Master",goal:1,rule:"Complete a Chase Master target on any difficulty."}
];

export function Pavilion({go}:{go:(tab:string)=>void}){
  const {history}=useProgress();
  const best=prizes.map(({game})=>game==="Higher or Lower"?bestRun(history):Math.max(0,...history.filter(e=>e.game===game||e.game===`Hard ${game}`).map(e=>e.score)));
  const earned=prizes.map((p,i)=>best[i]>=p.goal);
  const calls=history.filter(e=>e.game==="Daily"||e.game==="Higher or Lower");
  const total=calls.reduce((sum,e)=>sum+e.total,0);
  const points=calls.reduce((sum,e)=>sum+e.score,0);
  const [selected,setSelected]=useState(1);
  const prize=prizes[selected];
  const canvas=useRef<HTMLCanvasElement>(null);
  const view=useRef<CabinetFrame>({selected,earned,width:0,height:0,visible:false,reduced:false,turn:0});
  const worker=useRef<Worker|null>(null);
  useEffect(()=>{
    view.current.selected=selected;view.current.earned=earned;
    worker.current?.postMessage(view.current);
  },[selected,history]);
  useEffect(()=>{
    const el=canvas.current!;
    const pane=el.closest<HTMLElement>(".roomPan")!;
    const centerCabinet=()=>{pane.scrollLeft=(pane.scrollWidth-pane.clientWidth)/2};
    centerCabinet();
    const center=new ResizeObserver(centerCabinet);
    center.observe(pane);
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let inView=false;
    const update=()=>{
      view.current.visible=inView&&!document.hidden;
      view.current.reduced=reduce.matches;
      worker.current?.postMessage(view.current);
    };
    function stop(){worker.current?.terminate();worker.current=null;el.classList.remove("lit")}
    const size=new ResizeObserver(([entry])=>{
      const ratio=Math.min(devicePixelRatio,1.5);
      view.current.width=Math.round(entry.contentRect.width*ratio);
      view.current.height=Math.round(entry.contentRect.height*ratio);
      update();
    });
    const observer=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;update()});
    const preload=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return;
      preload.disconnect();
      if(!el.transferControlToOffscreen||!window.Worker)return;
      try{
        const w=new Worker(new URL("./cabinet.worker.ts",import.meta.url));
        worker.current=w;
        w.onerror=stop;
        w.onmessage=e=>{if(e.data==="ready")el.classList.add("lit");else stop()};
        const surface=el.transferControlToOffscreen();
        w.postMessage({...view.current,canvas:surface},[surface]);
      }catch{stop()}
    },{rootMargin:"600px"});
    size.observe(el);observer.observe(el);preload.observe(el);
    document.addEventListener("visibilitychange",update);reduce.addEventListener("change",update);
    return ()=>{
      center.disconnect();size.disconnect();observer.disconnect();preload.disconnect();stop();
      document.removeEventListener("visibilitychange",update);reduce.removeEventListener("change",update);
    };
  },[]);
  return <section id="pavilion" aria-label="The Pavilion">
    <div className="pavilionInner">
      <div className="sectiontitle"><h2>The Pavilion</h2>
        <button onClick={()=>go("Results")}>My history <ArrowUpRight size={16}/></button>
      </div>
      <div className="honours">
        <div><strong>{history.length}</strong>Games played</div>
        <div><strong>{currentStreak(history)}</strong>Day streak</div>
        <div title="Correct predictions in Higher or Lower and Daily"><strong>{total?`${Math.round(points/total*100)}%`:"—"}</strong>Call accuracy</div>
        <div><strong>{earned.filter(Boolean).length}/{prizes.length}</strong>Trophies</div>
      </div>
      <div className="roomPan"><div className="cabinet">
        <canvas ref={canvas} aria-hidden="true"/>
        <button className="locker" onClick={()=>go("Daily")}>Daily <ArrowUpRight size={14}/></button>
        {prizes.map((p,i)=><button key={p.game} className="prize" aria-label={p.name}
          aria-pressed={selected===i} onClick={()=>{
            view.current.turn++;view.current.selected=i;setSelected(i);worker.current?.postMessage(view.current)
          }}>
          <span>{earned[i]?<SuccessMark size={18}/>:<LockKeyhole size={13}/>}{p.name}</span>
        </button>)}
      </div></div>
      <div className="award">
        <div aria-live="polite"><strong>{prize.game==="Mystery Player"?
          (earned[selected]?"Unlocked · Mystery jersey":"Unlock the mystery jersey"):
          `${earned[selected]?"Unlocked":"Personal best"} · ${best[selected]}${prize.game==="Higher or Lower"?" in a row":`/${prize.goal}`}`}</strong>
          <p>{prize.rule}</p></div>
        <button className="pavilionPlay" onClick={()=>go(prize.game==="Mystery Player"?"Daily/Mystery Player":prize.game)}>
          {`Play ${prize.game}`}<ArrowUpRight aria-hidden="true" size={17}/>
        </button>
      </div>
      <small><span className="panHint">Swipe right for the Daily challenge. </span>Call accuracy includes Daily and Higher or Lower. Based on your last 500 results.</small>
    </div>
  </section>;
}
