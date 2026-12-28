"use client";
import {PlayerSlot,SuccessMark} from "./marks";
import {useEffect,useMemo,useRef,useState} from "react";
import {cellsFor,makeGrid,solution,winner,TEAMS,NATIONALITIES,HARD_METRICS,type Pack,type Board} from "@cricket/game-engine";
import {Picker,type Index} from "./players";
import {useFinish} from "./progress";
import {Victory} from "./victory";
import {Switch} from "./liquid-glass/controls/Switch";
import {Difficulty,Segments} from "./segments";
import {Online,type Live} from "./grid-online";
import {Grid2X2,Play as StartIcon,RotateCcw,Shuffle,Timer,Users,UserRound,Lightbulb,Undo2,SlidersHorizontal} from "lucide-react";

const badges=[...TEAMS,...NATIONALITIES];
function Badge({code}:{code:string}){
  const badge=badges.find(b=>b.code===code);
  return badge?<span title={badge.name}><img width="42" height="38" src={`/badges/${code}.webp`} alt={badge.name}/>{code}</span>
    :<span>{HARD_METRICS.find(m=>m.code===code)?.label}</span>;
}
type Move={id:string;mark:string};
type Props={pack:Pack;index:Index;daily?:boolean};

export function Grid({pack,index,daily}:Props){
  const [online,setOnline]=useState(false);
  useEffect(()=>{if(!daily&&sessionStorage.getItem("grid:seat"))setOnline(true)},[daily]);
  const newBoard=()=>makeGrid(pack.players,false,Math.random);
  const [easy,setEasy]=useState(newBoard);
  const [slot,setSlot]=useState(-1);
  const [multi,setMulti]=useState(false);
  const [timed,setTimed]=useState(false);
  const [duration,setDuration]=useState("30");
  const [started,setStarted]=useState(false);
  const seconds=timed?Number(duration):0;
  const invalid=timed&&(!/^\d+$/.test(duration)||seconds<1||seconds>240);
  const [round,setRound]=useState(0);
  const [names,setNames]=useState(["",""]);
  const hard=slot>=0;
  function reset(){setStarted(false);setRound(r=>r+1)}
  function difficulty(next:number){if(slot!==next){setSlot(next);reset()}}
  function mode(next:boolean){if(multi!==next){setMulti(next);reset()}}
  if(online)return <Online back={()=>{setOnline(false);reset()}} play={(live,settings,resets)=>{
    const {room}=live;
    return <Play key={`${room.id}:${room.round_no}`} {...{live,pack,index,settings,resets}} board={room.board} multi timed
      seconds={room.seconds} names={room.mark==="X"?["You","Opponent"]:["Opponent","You"]} invalid={false} onStart={()=>{}}/>;
  }}/>;
  const settings=<>
      <div className="railTitle"><SlidersHorizontal size={17}/>Settings</div>
      <div className="switches">
        {!daily&&<button disabled={pack.disabled.includes("Online Grid")} onClick={()=>setOnline(true)}><Users size={16}/> {pack.disabled.includes("Online Grid")?"Online paused":"Online rooms"}</button>}
        <Difficulty hard={hard} change={next=>difficulty(next?0:-1)}/>
        {!daily&&<Segments aria-label="Players" value={multi?"multi":"solo"} onValueChange={v=>mode(v==="multi")}
          options={[{value:"solo",label:"Classic",icon:<UserRound size={15}/>},
            {value:"multi",label:"2 players",icon:<Users size={15}/>,"aria-label":"Local multiplayer"}]}/>}
      </div>
      {hard&&<div className="slots">Today’s grids
        <Segments aria-label="Today’s grids" value={String(slot)} onValueChange={v=>difficulty(Number(v))}
          options={pack.hard.map((_,i)=>({value:String(i),label:String(i+1)}))}/></div>}
      {multi&&<div className="names">{names.map((name,i)=><label key={i}><b>{i?"O":"X"}</b>
        <input aria-label={i?"O name":"X name"} placeholder={`Player ${i+1}`} maxLength={20} value={name}
          onChange={e=>setNames(names.map((x,j)=>j===i?e.target.value:x))}/></label>)}</div>}
      <div className="timerToggle"><Timer size={18}/>
        <Switch label={`Timer ${multi?"per turn":"for board"}`} labelSide="left" theme="dark" size="sm"
          color="#78e5bb" checked={timed} disabled={started} onChange={setTimed}/></div>
      {timed&&<div className="durations">
        <div inert={started} aria-disabled={started}>
          <Segments aria-label="Timer presets" value={[30,60,120].includes(seconds)?String(seconds):null}
            options={[30,60,120].map(s=>({value:String(s),label:`${s}s`}))}
            onValueChange={v=>{if(!started)setDuration(v)}}/>
        </div>
        <label><input inputMode="numeric" aria-label="Seconds" aria-invalid={invalid} disabled={started}
          form="startGrid" enterKeyHint="go" value={duration} onFocus={e=>e.target.select()}
          onChange={e=>setDuration(e.target.value)}/>sec</label>
      </div>}
      {invalid&&<small role="alert">Enter 1–240 seconds.</small>}
  </>;
  const resets=<div className="resets"><button onClick={()=>{if(hard)setSlot((slot+1)%pack.hard.length);else setEasy(newBoard());reset()}}>
      <Shuffle size={16}/>{hard?"Next game":"New game"}</button>
      <button onClick={reset} title="Clear this board and reset the clock"><RotateCcw size={16}/>Restart</button></div>
  return <Play key={`${timed}:${round}`} board={hard?pack.hard[slot]:easy}
      {...{pack,index,daily,multi,seconds,names,timed,invalid,settings,resets}} onStart={()=>setStarted(true)}/>;
}

function Play({board,pack,index,multi,seconds,names,timed,invalid,onStart,settings,resets,live,daily}:Props&{
  live?:Live;
  settings:React.ReactNode;resets:React.ReactNode;
  board:Board;multi:boolean;seconds:number;names:string[];timed:boolean;invalid:boolean;onStart:()=>void
}){
  const cells=useMemo(()=>cellsFor(board,pack.players),[board,pack]);
  const [localMoves,setMoves]=useState<(Move|null)[]>(()=>Array(9).fill(null));
  const moves=live?.room.moves??localMoves;
  const [history,setHistory]=useState<number[]>([]);
  const [localTurn,setTurn]=useState(0);
  const turn=live?Number(live.room.turn==="O"):localTurn;
  const [selected,setSelected]=useState("");
  const [target,setTarget]=useState<number|null>(null);
  const [message,setMessage]=useState("");
  const [localStart,setStart]=useState(0);
  const banks=live?[live.room.x_ms,live.room.o_ms]:[];
  const start=live?live.room.deadline-banks[turn]:localStart;
  const [now,setNow]=useState(()=>live?Date.now():0);
  const remaining=live?Math.max(0,Math.ceil(Math.min(banks[turn],live.room.deadline-now)/1000)):
    Math.max(0,seconds-Math.floor(Math.max(0,now-start)/1000));
  const waiting=(multi||timed)&&!start;
  const countdown=live?now<start&&!moves.some(Boolean)&&!live.room.result:now<start;
  const timedOut=!!start&&timed&&remaining<=0;
  const result=live?live.room.result:multi?winner(moves.map(m=>m?.mark||"")):moves.every(Boolean)?"Finished":timedOut?"Time up":null;
  const active=!waiting&&!countdown&&!result&&(!live||live.ready&&!timedOut&&live.room.mark===(turn?"O":"X"));
  const used=moves.flatMap(m=>m?[m.id]:[]);
  const hard=[...board.rows,...board.cols].some(code=>HARD_METRICS.some(m=>m.code===code));
  useFinish(!live&&!!result,pack.day,multi?"Multiplayer":hard?"Hard Grid":"Grid",
    multi?Number(result==="X"):moves.filter(m=>m?.mark==="✓").length,multi?1:9,
    multi?`${hard?"Hard":"Easy"} · ${result==="Draw"?"Draw":result+" wins"} (X score)`:result||"");
  function available(id:string){
    return cells.flatMap((c,i)=>!moves[i]&&c.includes(id)&&!used.includes(id)?[i]:[]);
  }
  const choices=available(selected);
  const table=useRef<HTMLTableElement>(null);
  const answer=useRef<HTMLDivElement>(null);
  function search(){answer.current?.querySelector("input")?.focus()}
  useEffect(()=>{
    if(!start||!active)return;
    if(matchMedia("(pointer:fine)").matches)search();
    else answer.current?.querySelector("input")?.scrollIntoView({block:"nearest"});
  },[active,start]);
  useEffect(()=>{
    if(selected)table.current?.querySelector<HTMLButtonElement>("button:enabled")?.focus();
  },[selected]);
  useEffect(()=>{
    if(!start||result||(!seconds&&!countdown))return;
    function tick(){
      const time=Date.now();setNow(time);
      if(!live&&multi&&seconds&&time>=start+seconds*1000){
        const turns=Math.floor((time-start)/(seconds*1000));
        setStart(start+turns*seconds*1000);setTurn((turn+turns)%2);
        setSelected("");setTarget(null);setMessage("Time up. Turn passed.");
      }
    }
    const anchor=live?live.room.deadline:start;
    const next=anchor+(Math.floor((now-anchor)/1000)+1)*1000;
    const timer=setTimeout(tick,Math.max(1,next-Date.now()));
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",tick)};
  },[start,now,turn,multi,seconds,result,countdown,!!live]);
  function place(i:number,id:string,hint=false){
    if(!active||!available(id).includes(i)||(seconds&&Date.now()>=(live?.room.deadline??start+seconds*1000)))return;
    if(live){live.move(i,id);setSelected("");setTarget(null);setMessage("");return}
    const mark=hint?"Hint":multi?(turn?"O":"X"):"✓";
    setMoves(moves.map((m,j)=>j===i?{id,mark}:m));
    setHistory([...history,i]);
    setSelected("");setTarget(null);setMessage("");
    if(!hint&&!multi)search();
    if(multi){setTurn(1-turn);setStart(Date.now());setNow(Date.now())}
  }
  function select(id:string){
    const valid=available(id);
    setSelected("");setMessage("");
    if(target!==null){
      if(valid.includes(target))place(target,id);
      else setMessage(`${index.name(id)} doesn’t match this cell.`);
    }
    else if(!valid.length)setMessage("No open cell matches this player.");
    else if(valid.length===1)place(valid[0],id);
    else setSelected(id);
  }
  function hint(){
    const open=cells.filter((_,i)=>!moves[i]);
    if(target!==null)open.unshift(...open.splice(moves.slice(0,target).filter(m=>!m).length,1));
    const id=solution(open,used)?.[0]??open[0].find(x=>!used.includes(x));
    if(id)place(target??moves.indexOf(null),id,true);
    else setMessage("No unused answer here. Undo a move.");
  }
  const player=(i:number)=>names[i].trim()||`Player ${i+1}`;
  const clock=(value:number)=>invalid?"--:--":[Math.floor(value/60),value%60].map(n=>String(n).padStart(2,"0")).join(":");
  const status=live&&result&&result!=="Draw"?`${live.room.reason?live.room.reason+" · ":""}${result===live.room.mark?"You win!":"Opponent wins"}`:
    result==="X"||result==="O"?`${player(result==="X"?0:1)} wins!`:
    result||(multi?`Turn: ${turn?"O":"X"} · ${player(turn)}`:"Classic");
  return <>
    <aside className="settings" aria-label="Grid settings">
      {settings}
      {(timed||countdown)&&<div className="clockPanel">
        {countdown?<div className="countIn" role="status"><span>Starting in</span><b key={now}>{Math.ceil((start-now)/1000)}</b></div>:
          live?<div className="playerClocks">{banks.map((ms,i)=>{
            const running=!result&&turn===i;
            return <div key={i} data-running={running}>
              <span>{i?"O":"X"} · {player(i)}</span>
              <b role="timer" aria-label={player(i)} className={running&&remaining<=5?"urgent":""}>
                {clock(running?remaining:Math.ceil(ms/1000))}
              </b>
            </div>;
          })}</div>:<div role="timer" className={remaining<=5&&!waiting?"urgent":""}>{clock(remaining)}</div>}
        {timed&&!invalid&&!(live&&result)&&<i style={{transform:`scaleX(${remaining/seconds})`}}/>}
      </div>}
      {waiting&&<form id="startGrid" className="launchRound" onSubmit={e=>{
        e.preventDefault();if(invalid)return;
        const t=Date.now();setStart(t+3000);setNow(t);onStart();
        table.current?.closest(".surface")?.scrollIntoView({block:"nearest"});
      }}><button type="submit" className="startRound" disabled={invalid}><StartIcon size={18} fill="currentColor"/>Start</button></form>}
    </aside>
    <div className="board">
    <div className="surface">
    <table className="grid" ref={table} aria-label="Cricket Grid"><thead><tr><th/>{board.cols.map(code=><th key={code}><Badge code={code}/></th>)}</tr></thead>
      <tbody>{board.rows.map((code,r)=><tr key={code}><th><Badge code={code}/></th>
        {board.cols.map((col,c)=>{
          const i=r*3+c,m=moves[i];
          return <td key={col}>{m?<><b>{m.mark==="✓"?<SuccessMark label="Correct"/>:m.mark}</b> {index.name(m.id)}</>:
            <button disabled={!active||!!selected&&!choices.includes(i)} aria-pressed={target===i}
              className={choices.includes(i)?"place":""} onClick={()=>{
                if(selected){place(i,selected);return}
                setTarget(target===i?null:i);setMessage("");search();
              }}
              onKeyDown={e=>{
                if(e.key==="Escape"){setSelected("");setTarget(null);search();return}
                const step=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3} as Record<string,number>)[e.key];
                if(!step)return;
                e.preventDefault();
                const options=selected?choices:moves.flatMap((m,j)=>m?[]:[j]);
                const aligned=options.filter(j=>Math.abs(step)===3?j%3===c:Math.floor(j/3)===r);
                const targets=aligned.length>1?aligned:options;
                const next=targets[(targets.indexOf(i)+Math.sign(step)+targets.length)%targets.length];
                table.current?.querySelectorAll("td")[next].querySelector("button")?.focus();
              }}
              aria-label={`${code} × ${col}`}>{choices.includes(i)?"Place":<PlayerSlot/>}</button>}</td>;
        })}</tr>)}</tbody></table>
    {result==="Draw"&&<strong className="gridDraw" role="status">Match drawn</strong>}
    {result==="Finished"&&moves.every(m=>m?.mark==="✓")&&<Victory score={9}/>}
    </div>
    {!result&&<div className="answer" ref={answer} onKeyDown={e=>{
      if(e.key==="Escape"){setTarget(null);setMessage("");setSelected("")}
    }}>
      <Picker key={turn} index={index} used={used} select={select} disabled={!active}/>
      {target!==null&&<button className="target" aria-label="Clear target cell" onClick={()=>{setTarget(null);setMessage("");search()}}>
        {board.rows[Math.floor(target/3)]} × {board.cols[target%3]} &nbsp; ✕</button>}
      <div role="status">{selected?`Select a cell for ${index.name(selected)}`:message}</div>
      {active&&<small className="keytips">{selected?"Arrow keys to move · Enter to place · Esc to cancel":"↑ ↓ to navigate · Enter to submit"}</small>}
    </div>}
    </div>
    <aside className="roundInfo" aria-label="Round controls">
      <div className="scorebar">
        <Grid2X2 size={18}/>
        <strong aria-live="polite">{waiting?"Ready to play":countdown?"Get ready":status}</strong>
        {!multi&&<span className="tally">{moves.filter(m=>m?.mark==="✓").length}/9</span>}
      </div>
      {!multi&&<div className="progressCells" aria-hidden="true">{moves.map((m,i)=><i key={i} className={m?.mark==="Hint"?"hinted":m?"correct":""}/>)}</div>}
      {result?<div className="endRound">
        <p>{multi?`${used.length} moves`:`${moves.filter(m=>m?.mark==="✓").length} correct · ${9-used.length} empty · ${moves.filter(m=>m?.mark==="Hint").length} hints`}</p></div>:
        <p>Match both labels. Use each player once. {multi?"Three in a row wins.":"Fill all nine."}
          {hard&&" The stat can be for any one of the eight eligible franchises."}</p>}
      {!multi&&!result&&<div className="assists">{!daily&&<button disabled={!active} onClick={hint}><Lightbulb size={16}/>Give up one cell</button>}
        <button disabled={!used.length||!active} onClick={()=>{setSelected("");setTarget(null);setMessage("");
          setMoves(moves.map((m,i)=>i===history.at(-1)?null:m));setHistory(history.slice(0,-1))}}><Undo2 size={16}/>Undo</button></div>}
      {resets}
    </aside>
  </>;
}
