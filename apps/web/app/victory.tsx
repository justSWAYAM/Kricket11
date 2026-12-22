"use client";
import {useLayoutEffect,useRef,useState} from "react";
import {useAvatar} from "./profile";

export function Victory({score}:{score:9|10}){
  const avatar=useAvatar();
  const overlay=useRef<HTMLDivElement>(null);
  const [done,setDone]=useState(false);
  useLayoutEffect(()=>{
    if(done)return;
    const el=overlay.current!,board=el.parentElement!;
    const runner=el.querySelector<HTMLElement>(".winRunner")!;
    const canvas=runner.querySelector("canvas")!;
    const image=runner.querySelector("img")!;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    let view:ReturnType<typeof import("./mascots").studio>|undefined;
    let disposed=false,frame=0;
    function fit(){
      // Grid's row and column labels stay sharp, even after a resize.
      if(score===9){
        const cells=board.querySelectorAll("td");
        const first=cells[0].getBoundingClientRect(),last=cells[8].getBoundingClientRect();
        const parent=board.getBoundingClientRect();
        el.style.inset=`${first.top-parent.top}px ${parent.right-last.right}px ${parent.bottom-last.bottom}px ${first.left-parent.left}px`;
      }
      const size=Math.min(800,Math.ceil(runner.clientWidth*Math.min(devicePixelRatio,2)));
      if(size)view?.size(size,size);
    }
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(board);
    const skip=(e:KeyboardEvent)=>{if(e.key==="Escape")setDone(true)};
    window.addEventListener("keydown",skip);
    const timeout=window.setTimeout(()=>setDone(true),reduced?1700:3200);
    if(!reduced){
      const start=performance.now();
      import("./mascots").then(({studio})=>{
        if(disposed)return;
        view=studio(canvas);
        view.select(avatar);fit();
        image.hidden=true;
      }).catch(()=>{view?.dispose();view=undefined});
      function draw(now:number){
        const elapsed=Math.max(0,now-start);
        const run=Math.min(1,elapsed/800);
        const action=Math.min(1,Math.max(0,(elapsed-800)/1700));
        const distance=(el.clientWidth+runner.clientWidth)/2;
        const bounce=view?0:-Math.abs(Math.sin(run*Math.PI*6))*12-Math.sin(action*Math.PI)*16;
        runner.style.transform=`translate(${(run-1)*distance}px,${bounce}px)`;
        view?.draw(elapsed/1000,action,0,0,run);
        el.style.opacity=String(Math.min(1,elapsed/160,(3200-elapsed)/300));
        if(elapsed<3200)frame=requestAnimationFrame(draw);
      }
      draw(start);
    }
    return ()=>{
      disposed=true;clearTimeout(timeout);cancelAnimationFrame(frame);
      window.removeEventListener("keydown",skip);observer.disconnect();view?.dispose();
    };
  },[avatar,done,score]);
  if(done)return null;
  return <div className="victory" ref={overlay} onClick={()=>setDone(true)}>
    <div className="winRunner" aria-hidden="true">
      <img src={`/avatars/${avatar}.webp`} alt=""/><canvas/>
    </div>
    <div className="winScore" role="status">Perfect! {score}/{score}</div>
    <div className="victoryBurst" aria-hidden="true">
      {Array.from({length:24},(_,i)=><i key={i} style={{rotate:`${i*15}deg`,animationDelay:`${760+(i%4)*105}ms`}}/>)}
    </div>
  </div>;
}
