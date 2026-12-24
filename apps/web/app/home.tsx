"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowDown,ArrowRight,ArrowUpRight,CalendarDays,ChevronDown,ChevronsLeftRight,CircleUserRound,Menu,X} from "lucide-react";
import type {ScrollDriver} from "./scroll";
import {GlassButton} from "./liquid-glass/glass-button";
import {Pavilion} from "./pavilion";

type Go=(tab:string)=>void;
const games=[
  {title:"Cricket Grid",tab:"Grid",caption:"Fill nine squares",art:"grid"},
  {title:"Top 10",tab:"Top 10",caption:"Name the leaders",art:"ten"},
  {title:"Higher or Lower",tab:"Higher or Lower",caption:"Compare IPL careers",art:"compare"},
  {title:"Chase Master",tab:"Chase Master",caption:"Chase in 15 balls",art:"red-ball"}
];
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
        <GlassButton asChild material="tinted" pull={false} tempo="quick">
          <button ref={trigger} className="toggle" aria-expanded={open} aria-label="Games menu" onClick={()=>setOpen(!open)}>
            <span className="wide">Games <ChevronDown size={15}/></span><span className="narrow">{open?<X/>:<Menu/>}</span>
          </button>
        </GlassButton>
        {open&&<div className="popover">
          {games.map(g=><button key={g.tab} aria-label={g.tab} onClick={()=>nav(g.tab)}>{g.title}<ArrowUpRight size={15}/></button>)}
          <button onClick={()=>nav("Daily/Mystery Player")}>Mystery Player<ArrowUpRight size={15}/></button>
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
  const motion=useRef({yaw:0,tilt:0,power:0});
  const drag=useRef({x:0,y:0,moved:false});
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let live=true,dispose:(()=>void)|undefined;
    const el=canvas.current!;
    import("./ball").then(async({mountBall})=>{
      if(!live)return;
      const off=await mountBall(el,motion.current);
      if(!live){off?.();return}
      dispose=off;
      if(off)requestAnimationFrame(()=>requestAnimationFrame(()=>{if(live)setReady(true)}));
    }).catch(()=>setReady(false));
    return ()=>{live=false;dispose?.()};
  },[]);
  function spin(amount:number){
    const m=motion.current;
    m.yaw+=amount;
    canvas.current?.dispatchEvent(new Event("spin"));
    if(!ready)canvas.current?.parentElement?.style.setProperty("--spin",`${m.yaw}rad`);
  }
  function drive(){
    motion.current.power=1;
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
      <canvas ref={canvas} className={ready?"rendered":""}/>
    </button>
    <span className="drag"><ChevronsLeftRight size={18}/> Drag to spin · Tap to hit</span>
  </div>;
}

function Stadium({scroll}:{scroll:ScrollDriver}){
  const view=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=view.current!;
    const landing=el.parentElement!;
    const veil=landing.querySelector<HTMLElement>(".veil")!;
    const stage=landing.querySelector<HTMLElement>(".stage")!;
    const room=landing.querySelector<HTMLElement>(".pavilionInner")!;
    const pan=landing.querySelector<HTMLElement>(".roomPan")!;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let live=true,ground:ReturnType<typeof import("./stadium").enterGround>|undefined;
    let height=1,threshold=0,last=-1,inside=-1;
    function paint(y:number){
      const p=Math.max(0,Math.min(1,y/height));
      if(last!==p){
        last=p;
        const travel=p*p*(3-2*p);
        veil.style.opacity=String(travel);
        stage.style.setProperty("--travel",String(reduce.matches?0:travel));
        ground?.travel(travel);
      }
      const amount=Math.max(0,Math.min(1,(y+height-threshold)/(height*.65)));
      if(inside===amount)return;
      if(inside<0||(inside>.3)!==(amount>.3)){
        stage.inert=amount>.3;
        stage.querySelector("canvas")?.dispatchEvent(new Event("spin"));
      }
      inside=amount;
      room.style.setProperty("--inside",String(amount*amount*(3-2*amount)));
    }
    function measure(){
      height=el.clientHeight||1;
      // offsetTop excludes the animated perspective transform.
      threshold=0;
      for(let node:HTMLElement|null=pan;node;node=node.offsetParent as HTMLElement|null)threshold+=node.offsetTop;
      last=-1;paint(window.scrollY);
    }
    const size=new ResizeObserver(measure);
    size.observe(landing);size.observe(el);size.observe(pan);
    measure();scroll.paint=paint;reduce.addEventListener("change",measure);
    import("./stadium").then(({enterGround})=>{
      if(!live)return;
      ground=enterGround(el,()=>el.classList.add("arrived"));
      ground.travel(last*last*(3-2*last));
    }).catch(()=>el.classList.add("fallback"));
    return ()=>{
      live=false;ground?.dispose();size.disconnect();delete scroll.paint;
      reduce.removeEventListener("change",measure);
    };
  },[scroll]);
  return <><canvas ref={view} className="stadium" aria-hidden="true"/><div className="veil" aria-hidden="true"/></>;
}
export function Landing({go,scroll}:{go:Go;scroll:ScrollDriver}){
  function explore(){
    if(scroll.engine)scroll.engine.scrollTo("#games",{offset:-28});
    else document.getElementById("games")?.scrollIntoView();
  }
  return <>
    <Stadium scroll={scroll}/>
    <div className="hero">
      <div className="shell field">
        <div className="copy">
          <div className="kicker">Cricket trivia &amp; games</div>
          <h1>Cricket<em>11</em></h1>
          <div className="cta">
            <button className="primary" onClick={explore}>Play games <ArrowDown size={20}/></button>
            <GlassButton className="dailyGlass" pull={false} tempo="quick" iconPosition="start" icon={<CalendarDays size={19}/>}
              onClick={()=>go("Daily")}>Daily challenge</GlassButton>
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
      <div className="cards">{games.map(g=><button className={`poster ${g.art}Art`} aria-label={g.tab} key={g.tab}
        onClick={()=>go(g.tab)}>
        <img alt="" src={`/${g.art}.webp`}/>
        <span>{g.title}</span><small>{g.caption}</small><ArrowRight size={20}/>
      </button>)}</div>
    </section>
    <Pavilion go={go}/>
  </>;
}
