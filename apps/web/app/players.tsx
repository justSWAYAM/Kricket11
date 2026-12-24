"use client";

import Fuse from "fuse.js";
import {Search,CornerDownLeft} from "lucide-react";
import {useState,useId,useRef,useLayoutEffect,useEffect,useMemo} from "react";
import type {GridPlayer} from "@cricket/game-engine";

const normalize=(s:string)=>s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");

export function playerIndex(players:GridPlayer[]){
  const byId=new Map(players.map(p=>[p.id,p.name]));
  const entries=players.map(p=>({id:p.id,keys:[p.name,...p.aliases].map(normalize)}));
  const fuse=new Fuse(entries,{keys:["keys"],threshold:.32,ignoreLocation:true,minMatchCharLength:2});
  return {
    name:(id:string)=>byId.get(id)??id,
    search:(value:string,used:string[])=>{
      const q=normalize(value);
      if(q.length<2)return [];
      const ids=new Set<string>();
      for(const test of [(k:string)=>k===q,(k:string)=>k.startsWith(q),(k:string)=>k.includes(q)]){
        for(const p of entries)if(!used.includes(p.id)&&p.keys.some(test)){
          ids.add(p.id);
          if(ids.size===8)return [...ids];
        }
      }
      if(q.length>=4)for(const {item} of fuse.search(q,{limit:8+used.length})){
        if(!used.includes(item.id))ids.add(item.id);
      }
      return [...ids].slice(0,8);
    }
  };
}
export type Index=ReturnType<typeof playerIndex>;

export function Picker({index,used,select,disabled=false,delay=0}:{index:Index;used:string[];select:(id:string)=>void;disabled?:boolean;delay?:number}){
  const [text,setText]=useState("");
  const [cursor,setCursor]=useState(0);
  const input=useRef<HTMLInputElement>(null);
  const options=useRef<HTMLDivElement>(null);
  const list=useId();
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  useEffect(()=>{
    if(!delay)return;
    const timer=setTimeout(()=>setQuery(text),delay);
    return ()=>clearTimeout(timer);
  },[delay,text]);
  const pending=!!delay&&query!==text;
  const results=useMemo(()=>pending?[]:index.search(text,used),[pending,index,text,used]);
  const active=Math.min(cursor,Math.max(0,results.length-1));
  const visible=open&&results.length>0;
  useLayoutEffect(()=>{
    if(!visible)return;
    const menu=options.current!,field=input.current!,viewport=window.visualViewport;
    function position(){
      const rect=field.getBoundingClientRect();
      const top=viewport?.offsetTop??0;
      const bounds=field.closest("[data-picker-bounds]")?.getBoundingClientRect();
      const above=rect.top-Math.max(top,bounds?.top??top)-12;
      const below=Math.min(top+(viewport?.height??innerHeight),bounds?.bottom??Infinity)-rect.bottom-12;
      const up=below<225&&above>below;
      menu.dataset.side=up?"above":"below";
      menu.style.maxHeight=`${Math.max(60,Math.min(225,up?above:below))}px`;
    }
    position();
    viewport?.addEventListener("resize",position);
    viewport?.addEventListener("scrollend",position);
    return ()=>{
      viewport?.removeEventListener("resize",position);
      viewport?.removeEventListener("scrollend",position);
    };
  },[visible]);
  useLayoutEffect(()=>{
    if(!visible)return;
    const option=document.getElementById(`${list}-${active}`);
    const menu=option?.parentElement;
    if(!menu||!option)return;
    const top=option.offsetTop,bottom=top+option.offsetHeight;
    if(top<menu.scrollTop)menu.scrollTop=top;
    else if(bottom>menu.scrollTop+menu.clientHeight)menu.scrollTop=bottom-menu.clientHeight;
  },[active,visible,list]);
  function choose(id:string){setText("");setCursor(0);input.current?.focus();select(id)}
  return <div className="picker" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <Search size={19}/>
    <input ref={input} disabled={disabled} role="combobox" aria-autocomplete="list" aria-expanded={visible}
      aria-controls={visible?list:undefined} aria-activedescendant={visible?`${list}-${active}`:undefined}
      aria-label="Game player search" placeholder="Search for a player" maxLength={60} autoComplete="off"
      enterKeyHint="go" spellCheck={false} onFocus={()=>setOpen(true)}
      value={text} onChange={e=>{setText(e.target.value);setCursor(0);setOpen(true)}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        if(e.key==="Escape"){setText("");setCursor(0)}
        if(e.key==="Enter"&&visible){e.preventDefault();choose(results[active])}
        if(results.length&&["ArrowUp","ArrowDown"].includes(e.key)){
          e.preventDefault();setOpen(true);setCursor((active+(e.key==="ArrowDown"?1:-1)+results.length)%results.length);
        }
      }}/>
    <button className="submitGuess" aria-label="Submit player" disabled={disabled||!results.length}
      onMouseDown={e=>e.preventDefault()} onClick={()=>choose(results[active])}><CornerDownLeft size={17}/></button>
    {visible&&<div className="options" ref={options} id={list} role="listbox" aria-label="Players">
      {results.map((id,i)=><button key={id} role="option" id={`${list}-${i}`} tabIndex={-1}
        aria-selected={i===active} className={i===active?"active":""} onMouseDown={e=>e.preventDefault()}
        onMouseMove={()=>setCursor(i)} onClick={()=>choose(id)}>{index.name(id)}{i===active&&<CornerDownLeft size={15}/>}</button>)}</div>}
    {open&&!pending&&normalize(text).length>=2&&!results.length&&<small role="status">No available players found.</small>}
  </div>;
}
