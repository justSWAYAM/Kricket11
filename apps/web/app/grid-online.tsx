"use client";
import {useEffect,useRef,useState} from "react";
import {Globe,LockKeyhole,RefreshCw,Timer} from "lucide-react";
import type {Board} from "@cricket/game-engine";

type Card={id:string;seconds:number;locked:boolean};
type Room={
  id:string;seconds:number;board:Board;revision:number;mark:"X"|"O";
  deadline:number;stamp:number;moves:({id:string;mark:string}|null)[];
  result:string|null;reason:string|null;
};
export type Live={room:Room;ready:boolean;move:(cell:number,player:string)=>void};
const storage="grid:seat";

export function Online({back,play}:{back:()=>void;play:(live:Live,settings:React.ReactNode,resets:React.ReactNode)=>React.ReactNode}){
  const socket=useRef<WebSocket|null>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [rooms,setRooms]=useState<Card[]>([]);
  const [next,setNext]=useState<string|null>(null);
  const [before,setBefore]=useState<string>();
  const [room,setRoom]=useState<Room>();
  const [id,setId]=useState("");
  const [password,setPassword]=useState("");
  const [seconds,setSeconds]=useState("150");
  const [creating,setCreating]=useState(false);
  const [connected,setConnected]=useState(false);
  const token=useRef("");
  const pending=useRef(false);
  function send(data:object){
    const ws=socket.current;
    if(!ws||ws.readyState!==1||pending.current)return;
    pending.current=true;
    setReady(false);
    setError("");
    ws.send(JSON.stringify(data));
  }
  useEffect(()=>{
    let stopped=false,retry=0,timer:ReturnType<typeof setTimeout>;
    function connect(){
      const ws=new WebSocket(`${location.protocol==="https:"?"wss":"ws"}://${location.host}/grid-live`);
      socket.current=ws;
      ws.onopen=()=>{
        if(stopped)return;
        setConnected(true);
        pending.current=false;
        const saved=sessionStorage.getItem(storage);
        if(saved){
          const [id,key]=saved.split(":");
          token.current=key;
          send({type:"resume",id,token:key});
        }else send({type:"list"});
      };
      ws.onmessage=e=>{
        if(stopped)return;
        const data=JSON.parse(e.data);
        retry=0;
        pending.current=false;
        setReady(true);
        setError(data.error||"");
        if(data.type==="room"){
          sessionStorage.setItem(storage,`${data.id}:${token.current}`);
          setRoom({...data,deadline:data.deadline?Date.now()+data.deadline-data.stamp:0});
          setPassword("");
        }else if(data.type==="list"){
          setRooms(data.rooms);setNext(data.next);
        }else if(data.type==="left"){
          sessionStorage.removeItem(storage);
          setRoom(undefined);setId("");setPassword("");setCreating(false);
          setRooms([]);setNext(null);setBefore(undefined);
          if(!data.error)send({type:"list"});
        }
      };
      ws.onclose=()=>{
        if(stopped)return;
        setConnected(false);setReady(false);
        timer=setTimeout(connect,Math.min(8000,500*2**retry++)+Math.random()*500);
      };
    }
    connect();
    return ()=>{stopped=true;clearTimeout(timer);socket.current?.close()};
  },[]);
  useEffect(()=>{
    if(room||creating||id||before||error)return;
    const timer=setInterval(()=>{
      if(!document.hidden&&!pending.current)send({type:"list"});
    },8000);
    return ()=>clearInterval(timer);
  },[room,creating,id,before,error]);
  const notice=<span role="status">{!connected?"Connecting…":error}</span>;
  if(room){
    const leave=<div className="resets">
      <button disabled={!ready} onClick={()=>send({type:"leave"})}>
        {room.result?"Back to rooms":room.deadline?"Forfeit game":"Cancel room"}
      </button>
      {!connected&&<button onClick={back}>Back to Grid</button>}
    </div>;
    const details=<div className="roomDetails"><b>Room {room.id}</b>
      <span>You’re {room.mark} · {room.seconds}s for the board</span>{notice}</div>;
    if(!room.deadline)return <section className="roomLobby">
      <h2>Waiting for a player</h2>{details}
      <p>Share the room ID or wait for someone to join from the list. The countdown starts when they join.</p>
      {leave}</section>;
    const move=(cell:number,player:string)=>send({type:"move",cell,player,revision:room.revision});
    return play({room,move,ready},details,leave);
  }
  function join(code:string,secret:string){
    token.current=crypto.randomUUID();
    send({type:"join",id:code,password:secret,token:token.current});
  }
  return <section className="roomLobby">
    <header><h2><Globe size={21}/> Online rooms</h2><button onClick={back}>Back to Grid</button></header>
    <p>Take turns as X and O. Three in a row wins. One clock covers all nine squares. If time runs out on your turn, you lose.</p>
    <header>{["Join room","Create room"].map((label,i)=>
      <button key={label} aria-pressed={creating===!!i} onClick={()=>{setCreating(!!i);setError("");setPassword("")}}>{label}</button>)}</header>
    <form onSubmit={e=>{
      e.preventDefault();
      if(!creating)return join(id,password);
      token.current=crypto.randomUUID();
      send({type:"create",token:token.current,seconds:Number(seconds),password});
    }}>
      {creating?<label>Board timer (30–240s)<input required type="number" min="30" max="240" value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>:
        <label>Room ID<input required pattern="[A-F0-9]{10}" maxLength={10} value={id} onChange={e=>setId(e.target.value.trim().toUpperCase())}/></label>}
      <label>Password (optional)<input type="password" autoComplete="off" maxLength={64} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button disabled={!ready}>{creating?"Create":"Join"}</button>
    </form>
    {notice}
    {!creating&&<>
      <header><b>Available rooms</b><button disabled={!ready} onClick={()=>{setBefore(undefined);send({type:"list",fresh:true})}}><RefreshCw size={15}/> Refresh</button></header>
      {ready&&!rooms.length&&<p>No rooms waiting. Create one to play.</p>}
      {rooms.map(card=><div className="roomCard" key={card.id}>
        <b>{card.id}</b><span><Timer size={16}/> {card.seconds}s</span>
        <span>{card.locked?<><LockKeyhole size={15}/> Locked</>:"Open"}</span>
        <button disabled={!ready} onClick={()=>{
          if(!card.locked)return join(card.id,"");
          setId(card.id);setPassword("");setError("");
          document.querySelector<HTMLInputElement>(".roomLobby input[type=password]")?.focus();
        }}>{card.locked?"Enter password":"Join"}</button>
      </div>)}
      {next&&<button disabled={!ready} onClick={()=>{setBefore(next);send({type:"list",before:next})}}>Next rooms →</button>}
    </>}
  </section>;
}
