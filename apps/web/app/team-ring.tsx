"use client";
import {useEffect,useRef,useState} from "react";
import {NATIONALITIES,TEAMS} from "@cricket/game-engine";
import {ChevronLeft,ChevronRight,Shield} from "lucide-react";

export const teams=[...TEAMS,...NATIONALITIES];
const entries=[{code:"",name:"No favourite"},...teams];
const count=entries.length;
const wrap=(n:number)=>((n%count)+count)%count;

export function TeamRing({team,choose}:{team:string;choose:(code:string)=>void}){
  const index=Math.max(0,entries.findIndex(t=>t.code===team));
  const [offset,setOffset]=useState(0);
  const rail=useRef<HTMLDivElement>(null);
  const wheel=useRef({distance:0,last:0,index});
  const drag=useRef<{x:number;step:number;id:number;delta:number}|null>(null);
  const select=(n:number)=>choose(entries[wrap(n)].code);
  useEffect(()=>{
    const el=rail.current!;
    function rotate(e:WheelEvent){
      if(e.ctrlKey||drag.current)return;
      const dx=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX;
      if(!dx||(!e.shiftKey&&Math.abs(dx)<=Math.abs(e.deltaY)))return;
      e.preventDefault();
      e.stopPropagation();
      const w=wheel.current;
      if(e.timeStamp-w.last>140||w.index!==index||w.distance*dx<0)w.distance=0;
      w.last=e.timeStamp;
      // Accumulate small trackpad deltas; one wheel notch moves one badge.
      w.distance+=dx*(e.deltaMode===1?24:e.deltaMode===2?72:1);
      const steps=Math.trunc(w.distance/72);
      if(!steps)return;
      w.distance-=steps*72;
      w.index=wrap(index+steps);
      choose(entries[w.index].code);
    }
    el.addEventListener("wheel",rotate,{passive:false});
    return ()=>el.removeEventListener("wheel",rotate);
  },[index,choose]);
  return <div className="teamRing" role="group" aria-label="Team ring">
    <label htmlFor="favouriteTeam">Favourite team</label>
    <div className="ringRail" ref={rail}>
      <button type="button" aria-label="Previous team" onClick={()=>select(index-1)}><ChevronLeft size={18}/></button>
      <div className="ringTrack" data-moving={offset!==0}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={x:e.clientX,step:e.currentTarget.clientWidth*.215,id:e.pointerId,delta:0};
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(!d||e.pointerId!==d.id)return;
          d.delta=(d.x-e.clientX)/d.step;
          if(Math.abs(d.delta)>.08||offset)setOffset(d.delta);
        }}
        onLostPointerCapture={()=>{drag.current=null;setOffset(0)}}
        onPointerUp={e=>{
          const d=drag.current;
          if(!d||e.pointerId!==d.id)return;
          const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-team]");
          if(Math.abs(d.delta)>.14)select(index+Math.round(d.delta));
          else if(hit?.dataset.team!==undefined)select(Number(hit.dataset.team));
          drag.current=null;setOffset(0);
        }}>
        {entries.map(({code,name},i)=>{
          const delta=wrap(i-index-offset+count/2)-count/2;
          const angle=delta*.39;
          return <span key={code} data-team={i} title={name} aria-hidden="true"
            style={{left:`${50+56*Math.sin(angle)}%`,opacity:Math.max(0,1-Math.abs(delta)*.13),
              visibility:Math.abs(delta)>2.65?"hidden":"visible",
              transform:`translate(-50%,${-50-25*(1-Math.cos(angle))}%) perspective(250px) rotateY(${-delta*17}deg) scale(${1.12-.17*Math.min(3,Math.abs(delta))})`}}>
            {code?<img alt="" draggable={false} src={`/badges/${code}.webp`} className={["ENG","NZ"].includes(code)&&Math.abs(delta)>.5?"lightBadge":""}/>:<Shield size={24}/>}
          </span>;
        })}
      </div>
      <button type="button" aria-label="Next team" onClick={()=>select(index+1)}><ChevronRight size={18}/></button>
    </div>
    <select id="favouriteTeam" value={team} onChange={e=>choose(e.target.value)}>
      <option value="">No favourite</option>
      {[TEAMS,NATIONALITIES].map((list,i)=><optgroup key={i} label={i?"International":"IPL"}>
        {list.map(t=><option key={t.code} value={t.code}>{t.name}</option>)}
      </optgroup>)}
    </select>
    <span className="ringAnnouncement" aria-live="polite">{entries[index].name}</span>
  </div>;
}
