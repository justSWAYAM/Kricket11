"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowDown,ArrowRight,ArrowUpRight,CalendarDays,ChevronDown,ChevronsLeftRight,CircleUserRound,Menu,X} from "lucide-react";
import type {ScrollDriver} from "./scroll";
import {Pavilion} from "./pavilion";
import {MysteryMark} from "./mystery-mark";
import {PlayerSlot} from "./marks";
import {GlassLayer} from "./liquid-glass/glass-layer";
import type {GroundView} from "./stadium";

type Go=(tab:string)=>void;
const games=[
  {title:"Cricket Grid",tab:"Grid",caption:"Match each player to a row and a column.",art:"grid"},
  {title:"Top 10",tab:"Top 10",caption:"Name the ten leaders for an IPL stat.",art:"ten"},
  {title:"Higher or Lower",tab:"Higher or Lower",caption:"Compare two players. Who has the higher stat?",art:"compare"},
  {title:"Mystery Player",tab:"Daily/Mystery Player",caption:"Use clues from each guess to find today’s player.",art:"mystery"},
  {title:"Chase Master",tab:"Chase Master",caption:"Pick IPL players to chase a target in 15 balls.",art:"chase"}
] as const;

function Preview({art}:{art:typeof games[number]["art"]}){
  if(art==="chase")return <img className="gamePreview" src="/chase-play.webp" alt="" loading="lazy"/>;
  if(art==="mystery")return <div className="kitPreview" aria-hidden="true">
    <MysteryMark/><div><i>India</i><i>MI</i><i>Pacer</i></div>
  </div>;
  return <svg aria-hidden="true" className="gamePreview" viewBox="0 0 220 178" textAnchor="middle">
    {art==="grid"?<>
      {["MI","RCB","CSK","IND","AUS","WI"].map((code,i)=>
        <image key={code} href={`/badges/${code}.webp`} x={i<3?65+i*45:23} y={i<3?6:46+(i-3)*43} width="32" height="32"/>)}
      {["Rohit","","MSD","","Maxi","","Pollard","",""].map((name,i)=>
        <g key={i} transform={`translate(${60+i%3*45} ${42+Math.floor(i/3)*43})`}>
          <rect width="41" height="39" rx="8" fill={name?"currentColor":"#132626"} stroke="#b4ffeb50"/>
          {name?<text x="20.5" y="24" fill="#102820" fontSize="10">{name}</text>:
            <g transform="translate(10 9)" color="#94b4ad"><PlayerSlot size={21}/></g>}
        </g>)}
    </>:art==="ten"?<>
      <text x="19" y="26" textAnchor="start" fontSize="12" letterSpacing="2" fill="currentColor">MOST RUNS</text>
      {["V. Kohli","R. Sharma","",""].map((name,i)=>
        <g key={i} transform={`translate(15 ${36+i*34})`}>
          <rect width="190" height="29" rx="7" fill={name?"#423721":"#231f1a"} stroke="#ffda8344"/>
          <text x="19" y="20" fill="currentColor" fontSize="13">{i+1}</text>
          {name?<text x="43" y="20" textAnchor="start" fill="#fff8e7" fontSize="14">{name}</text>:
            <rect x="43" y="13" width="76" height="4" rx="2" fill="#ffe6ae42"/>}
          {name&&<text x="178" y="20" textAnchor="end" fill="currentColor" fontSize="13">{i?"7,329":"9,336"}</text>}
        </g>)}
    </>:<>
      <text x="110" y="25" fontSize="12" letterSpacing="2" fill="currentColor">IPL SIXES</text>
      {["Kohli","Dhoni"].map((name,i)=><g key={name} transform={`translate(${7+i*108} 37)`}>
        <rect width="96" height="110" rx="14" fill="#172336" stroke="#a9cfff66"/>
        <text x="48" y="29" fontSize="15" fill="#e6f0ff">{name}</text>
        {i?<g stroke="#adceff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" fill="none">
          <path d="m38 56 10-10 10 10M48 46v20M38 85l10 10 10-10M48 95V75"/>
        </g>:<text x="48" y="83" fill="currentColor" fontSize="34">316</text>}
      </g>)}
      <circle cx="109" cy="91" r="17" fill="currentColor"/><text x="109" y="96" fontSize="13" fill="#142336">VS</text>
    </>}
  </svg>;
}
export function Header({go,tab,user,admin,avatar}:{go:Go;tab:string;user?:string;admin?:boolean;avatar?:string}){
  const [open,setOpen]=useState(false);
  const menu=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    function dismiss(e:PointerEvent){
      if(!menu.current?.contains(e.target as Node))setOpen(false);
    }
    function key(e:KeyboardEvent){
      if(e.key==="Escape"&&open){setOpen(false);trigger.current?.focus()}
    }
    document.addEventListener("pointerdown",dismiss);document.addEventListener("keydown",key);
    return ()=>{document.removeEventListener("pointerdown",dismiss);document.removeEventListener("keydown",key)};
  },[open]);
  function nav(to:string){
    setOpen(false);go(to);
  }
  return <header><div className="shell bar">
    <button className="brand" aria-label="Cricket11 home" onClick={()=>nav("Home")}>
      <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
        <circle fill="currentColor" cx="20" cy="20" r="18"/>
        <g stroke="#060809" fill="none" transform="rotate(34 20 20)">
          <path strokeWidth="2.5" d="M20 0V40"/><path strokeWidth="2" strokeDasharray="3 2" d="M15.5 2V38M24.5 2V38"/>
        </g>
      </svg><span>Cricket<em>11</em></span>
    </button>
    <nav>
      <button className="wide" aria-current={tab==="Home"?"page":undefined} onClick={()=>nav("Home")}>Home</button>
      <div ref={menu} className="menu" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
        <button ref={trigger} className="toggle" aria-expanded={open} aria-label="Games menu" onClick={()=>setOpen(!open)}>
          <span className="wide">Games <ChevronDown size={15}/></span><span className="narrow">{open?<X/>:<Menu/>}</span>
        </button>
        {open&&<div className="popover">
          {games.map(g=><button key={g.tab} aria-label={g.art==="grid"?"Grid":g.title} onClick={()=>nav(g.tab)}>{g.title}<ArrowUpRight size={15}/></button>)}
          {["Daily","Player stats","Feedback"].map(t=><button key={t} onClick={()=>nav(t)}>{t}</button>)}
        </div>}
      </div>
      <button className="wide" aria-current={tab==="Daily"?"page":undefined} onClick={()=>nav("Daily")}>Daily</button>
      <button className="wide" aria-current={tab==="Player stats"?"page":undefined} onClick={()=>nav("Player stats")}>Player stats</button>
      {admin&&<button onClick={()=>nav("Admin")}>Admin</button>}
    </nav>
    <div className="utilities">
      <button className="profile" aria-label="Profile" onClick={()=>nav("Profile")}>{avatar?<img alt="" src={`/avatars/${avatar}.webp`}/>:<CircleUserRound size={20}/>}<span>{user||"Profile"}</span></button>
    </div>
  </div></header>;
}

function Ball(){
  const canvas=useRef<HTMLCanvasElement>(null);
  const motion=useRef({yaw:0,tilt:0,hits:0});
  const drag=useRef({x:0,y:0,moved:false});
  function spin(amount:number){
    const m=motion.current;
    m.yaw+=amount;
    canvas.current?.dispatchEvent(new CustomEvent("spin",{detail:m}));
    canvas.current?.parentElement?.style.setProperty("--spin",`${m.yaw}rad`);
  }
  function drive(){
    motion.current.hits++;
    spin(matchMedia("(prefers-reduced-motion: reduce)").matches?0:Math.PI*2);
  }
  return <div className="stage">
    <div className="halo" aria-hidden="true"><i/><i/><i/></div>
    <button className="ball" aria-label="Strike the cricket ball. Drag or use arrow keys to spin."
      onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={x:e.clientX,y:e.clientY,moved:false};
      }} onPointerMove={e=>{
        if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
        const d=drag.current,dx=e.clientX-d.x,dy=e.clientY-d.y;
        if(!d.moved&&Math.hypot(dx,dy)<5)return;
        d.moved=true;d.x=e.clientX;d.y=e.clientY;
        motion.current.tilt=Math.max(-1.2,Math.min(1.2,motion.current.tilt+dy*.009));
        spin(dx*.013);
      }} onKeyDown={e=>{
        if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();spin(e.key==="ArrowLeft"?-.43:.43)}
      }} onClick={e=>{if(!e.detail||!drag.current.moved)drive()}}>
      <canvas ref={canvas}/>
    </button>
    <span className="drag"><ChevronsLeftRight size={18}/> Drag to spin · Tap to hit</span>
  </div>;
}

type GroundPhase="loading"|"opening"|"arrived"|"fallback";
function Stadium({scroll,phase,onPhase}:{scroll:ScrollDriver;phase:GroundPhase;onPhase:(phase:GroundPhase)=>void}){
  const stadium=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=stadium.current!;
    const landing=el.parentElement!;
    const veil=landing.querySelector<HTMLElement>(".veil")!;
    const stage=landing.querySelector<HTMLElement>(".stage")!;
    const ball=stage.querySelector("canvas")!;
    const room=landing.querySelector<HTMLElement>(".pavilionInner")!;
    const pan=landing.querySelector<HTMLElement>(".roomPan")!;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let worker:Worker|undefined;
    let watchdog:number|undefined;
    const spin={yaw:0,tilt:0,hits:0,size:1,visible:true,reduced:reduce.matches};
    function updateBall(event?:Event){
      if(event instanceof CustomEvent)Object.assign(spin,event.detail);
      spin.visible=!document.hidden&&!stage.inert;
      spin.reduced=reduce.matches;
      worker?.postMessage({spin});
    }
    const view:GroundView={width:1,height:1,progress:0,pan:0,visible:true,reduced:reduce.matches,open:false};
    const ribbon=new URLSearchParams(location.search).get("stands")!=="off";
    const sky=new Image();
    sky.src="/dusk.webp";
    const skyReady=sky.decode().catch(()=>{});
    function update(){
      view.visible=!document.hidden;
      worker?.postMessage(view);
    }
    function visibility(){
      clearTimeout(watchdog);
      if(worker&&!view.open&&!document.hidden)watchdog=window.setTimeout(fallback,6000);
      update();updateBall();
    }
    function move(e:PointerEvent){
      if(view.progress>=1||view.reduced||e.pointerType!=="mouse")return;
      view.pan=3*(e.clientX/innerWidth-.5);update();
    }
    function stop(){
      clearTimeout(watchdog);
      worker?.terminate();worker=undefined;
      ball.classList.remove("rendered");
    }
    function fallback(){
      stop();onPhase("fallback");
    }
    function start(){
      if(!el.transferControlToOffscreen||!window.Worker){fallback();return}
      try{
        // A stalled worker or sky request must not leave the doors shut.
        worker=new Worker(new URL("./stadium.ts",import.meta.url));
        worker.onerror=fallback;
        worker.onmessage=({data})=>{
          if(data==="ball"){ball.classList.add("rendered");return}
          if(data==="still"){ball.classList.remove("rendered");return}
          if(data==="arrived"){onPhase("arrived");return}
          if(data!=="ready"){fallback();return}
          void skyReady.then(()=>{
            if(!worker)return;
            clearTimeout(watchdog);
            onPhase("opening");
            view.open=true;update();
          });
        };
        const canvas=el.transferControlToOffscreen();
        const leather=ball.transferControlToOffscreen();
        worker.postMessage({...view,canvas,ribbon,leather,spin},[canvas,leather]);
        if(!document.hidden)watchdog=window.setTimeout(fallback,6000);
      }catch{fallback()}
    }
    let height=1,threshold=0,last=-1,inside=-1;
    function paint(y:number){
      const p=Math.max(0,Math.min(1,y/height));
      if(last!==p){
        last=p;
        const travel=p*p*(3-2*p);
        veil.style.opacity=String(travel);
        stage.style.setProperty("--travel",String(reduce.matches?0:travel));
        if(!view.reduced){view.progress=travel;update()}
      }
      const amount=Math.max(0,Math.min(1,(y+height-threshold)/(height*.65)));
      if(inside===amount)return;
      if(inside<0||(inside>.3)!==(amount>.3)){
        stage.inert=amount>.3;
        updateBall();
      }
      inside=amount;
      room.style.setProperty("--inside",String(amount*amount*(3-2*amount)));
    }
    function measure(){
      height=el.clientHeight||1;
      const width=el.clientWidth||1;
      spin.size=Math.max(1,Math.round(ball.clientWidth*Math.min(devicePixelRatio,2)));
      updateBall();
      const ratio=Math.min(devicePixelRatio,1.55,Math.sqrt(2300000/(width*height)));
      view.width=Math.round(width*ratio);view.height=Math.round(height*ratio);
      view.reduced=reduce.matches;
      if(view.reduced){view.pan=0;view.progress=0;update()}
      // offsetTop excludes the animated perspective transform.
      threshold=0;
      for(let node:HTMLElement|null=pan;node;node=node.offsetParent as HTMLElement|null)threshold+=node.offsetTop;
      last=-1;paint(window.scrollY);
    }
    const size=new ResizeObserver(measure);
    size.observe(landing);size.observe(el);size.observe(pan);size.observe(ball);
    measure();scroll.paint=paint;reduce.addEventListener("change",measure);
    const frame=requestAnimationFrame(start);
    document.addEventListener("visibilitychange",visibility);
    ball.addEventListener("spin",updateBall);
    window.addEventListener("pointermove",move);
    return ()=>{
      cancelAnimationFrame(frame);stop();size.disconnect();delete scroll.paint;
      document.removeEventListener("visibilitychange",visibility);
      ball.removeEventListener("spin",updateBall);
      window.removeEventListener("pointermove",move);
      reduce.removeEventListener("change",measure);
    };
  },[scroll,onPhase]);
  return <>
    <canvas ref={stadium} className={`stadium ${phase}`} aria-hidden="true"/>
    {phase==="fallback"&&<picture className="groundPlate" aria-hidden="true">
      <source media="(max-aspect-ratio: 4/5)" srcSet="/stadium-tall.webp"/>
      <source media="(max-aspect-ratio: 13/10)" srcSet="/stadium-square.webp"/>
      <img src="/stadium-wide.webp" alt="" fetchPriority="high"/>
    </picture>}
    <div className="veil" aria-hidden="true"/>
  </>;
}
export function Landing({go,scroll}:{go:Go;scroll:ScrollDriver}){
  const [phase,setPhase]=useState<GroundPhase>("loading");
  function explore(){
    if(scroll.engine)scroll.engine.scrollTo("#games",{offset:-28});
    else document.getElementById("games")?.scrollIntoView();
  }
  return <>
    <Stadium scroll={scroll} phase={phase} onPhase={setPhase}/>
    <div className="hero">
      <div className="tunnelDoors" aria-hidden="true"/>
      <div className="shell field">
        <div className="copy">
          <div className="kicker">Cricket trivia &amp; games</div>
          <h1>Cricket<em>11</em></h1>
          <div className="cta">
            <button className="primary" onClick={explore}>Play games <ArrowDown size={20}/></button>
            <button className="dailyGlass" data-glass-host="" data-glass-tempo="quick" onClick={()=>go("Daily")}>
              {(phase==="arrived"||phase==="fallback")&&<GlassLayer pull={false}/>}
              <CalendarDays size={19}/>Daily challenge
            </button>
          </div>
        </div>
      </div>
      <button className="scrollcue" onClick={explore}>Scroll to the pitch <ArrowDown size={16}/></button>
    </div>
    <Ball/>
    <section className="shell gameShelf" id="games">
      <div className="sectiontitle"><h2>Choose your game</h2><button onClick={()=>{
        if(scroll.engine)scroll.engine.scrollTo("#pavilion");else document.getElementById("pavilion")?.scrollIntoView();
      }}>The Pavilion <ArrowDown size={16}/></button></div>
      <div className="cards">{games.map(g=><button className={`poster ${g.art}Art`} aria-label={g.art==="grid"?"Grid":g.title} key={g.tab}
        onClick={()=>go(g.tab)}>
        <Preview art={g.art}/>
        <span>{g.title}</span><small>{g.caption}</small><ArrowRight className="posterArrow" size={20}/>
      </button>)}</div>
    </section>
    <Pavilion go={go}/>
  </>;
}
