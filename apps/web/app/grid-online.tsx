"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,Copy,LockKeyhole,Radio,RefreshCw,Timer,Users} from "lucide-react";
import {SuccessMark} from "./marks";
import type {Board} from "@cricket/game-engine";

type Card={id:string;seconds:number;locked:boolean};
type Room={
  id:string;seconds:number;board:Board;revision:number;mark:"X"|"O";
  deadline:number;stamp:number;moves:({id:string;mark:string}|null)[];
  result:string|null;reason:string|null;
  round_no:number;turn:"X"|"O";x_ms:number;o_ms:number;x_wins:number;o_wins:number;
  rematch:"X"|"O"|null;closed:boolean;
};
export type Live={room:Room;ready:boolean;move:(cell:number,player:string)=>void};
const storage="grid:seat";

function Matchup(){
  return <div className="matchup" aria-hidden="true"><i>X</i>vs<i>O</i></div>;
}

function Invite({code}:{code:string}){
  const [status,setStatus]=useState("");
  return <button className="copyRoom" onClick={async()=>{
    try{await navigator.clipboard.writeText(code);setStatus("Copied")}
    catch{setStatus("Select the ID above to copy it")}
  }}>{status==="Copied"?<SuccessMark size={18}/>:<Copy size={16}/>}<span aria-live="polite">{status||"Copy room ID"}</span></button>;
}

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
  const secretInput=useRef<HTMLInputElement>(null);
  const [listed,setListed]=useState(false);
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
          setRooms(data.rooms);setNext(data.next);setListed(true);
        }else if(data.type==="left"){
          sessionStorage.removeItem(storage);
          setRoom(undefined);setId("");setPassword("");setCreating(false);
          setRooms([]);setNext(null);setBefore(undefined);setListed(false);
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
    if(room||before||error||id||password)return;
    const timer=setInterval(()=>{
      if(!document.hidden&&!pending.current)send({type:"list"});
    },8000);
    return ()=>clearInterval(timer);
  },[room,before,error,id,password]);
  const notice=<span role="status">{!connected?"Connecting…":error}</span>;
  if(room){
    const finished=!!room.result;
    const requested=room.rematch===room.mark;
    const champion=room.x_wins===2?"X":room.o_wins===2?"O":null;
    const leave=<div className="resets">
      {!!room.deadline&&!room.closed&&<button disabled={!ready||!finished||requested}
        title={!finished?"Available when the game ends":undefined}
        onClick={()=>send({type:"rematch",round:room.round_no})}>
        {requested?"Requested":room.rematch?"Accept rematch":"Rematch"}
      </button>}
      <button disabled={!ready} onClick={()=>send(room.deadline&&!finished?{type:"forfeit",round:room.round_no}:{type:"leave"})}>
        {room.result?"Back to rooms":room.deadline?"Forfeit game":"Cancel room"}
      </button>
      {!connected&&<button onClick={back}>Back to Grid</button>}
    </div>;
    const details=<div className="roomDetails"><b>Room {room.id}</b>
      <span>You’re {room.mark} · {room.seconds}s each</span>
      {room.round_no>1&&<div className="series" aria-live="polite">
        <span>{champion?(champion===room.mark?"You win the series!":"Opponent wins the series"):"Series · First to 2 wins"}</span>
        <dl>
          <div><dt>You</dt><dd>{room.mark==="X"?room.x_wins:room.o_wins}</dd></div>
          <div><dt>Opponent</dt><dd>{room.mark==="X"?room.o_wins:room.x_wins}</dd></div>
        </dl>
      </div>}
      <span className="rematchNotice" aria-live="polite">
        {room.closed?"Opponent left":requested?"Waiting for opponent…":room.rematch?"Rematch requested":champion?"Rematch starts a new series.":null}
      </span>{notice}</div>;
    if(!room.deadline)return <section className="roomLobby waitingRoom">
      <Matchup/>
      <h2>Waiting for a player</h2>
      <p>Share your ID or wait for someone to join from the lobby.<br/>The countdown starts when they join.</p>
      {details}<Invite code={room.id}/>
      {leave}</section>;
    const move=(cell:number,player:string)=>send({type:"move",cell,player,revision:room.revision});
    return play({room,move,ready},details,leave);
  }
  function join(code:string,secret:string){
    token.current=crypto.randomUUID();
    send({type:"join",id:code,password:secret,token:token.current});
  }
  function mode(create:boolean){
    setCreating(create);setError("");setPassword("");
  }
  function focusSetup(timer=false){
    requestAnimationFrame(()=>{
      const input=secretInput.current;
      (timer?input?.form?.querySelector("input"):input)?.focus();
    });
  }
  return <section className="roomLobby">
    <div className="lobbyBanner">
      <div><button onClick={back}><ArrowLeft size={15}/>Back to Grid</button>
        <h2>Online rooms</h2>
        <p>Three in a row wins the game.<br/>Only your clock runs on your turn. Run out of time and you lose the game.</p>
      </div><Matchup/>
    </div>
    <div className="lobbyColumns">
    <div className="roomSetup">
    <div className="roomTabs">{["Join room","Create room"].map((label,i)=>
      <button key={label} aria-pressed={creating===!!i} onClick={()=>mode(!!i)}>{label}</button>)}</div>
    <form onSubmit={e=>{
      e.preventDefault();
      if(!creating)return join(id,password);
      token.current=crypto.randomUUID();
      send({type:"create",token:token.current,seconds:Number(seconds),password});
    }}>
      {creating?<><label>Board timer per player (30–240s)<input required type="number" min="30" max="240" value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>
        <div className="timeOptions">{["60","90","150","240"].map(s=><button type="button" key={s} aria-pressed={seconds===s} onClick={()=>setSeconds(s)}>{s}s</button>)}</div></>:
        <label>Room ID<input required pattern="[A-F0-9]{10}" title="10 characters, A–F or 0–9" placeholder="Enter 10-character ID" autoComplete="off" maxLength={10} value={id} onChange={e=>setId(e.target.value.trim().toUpperCase())}/></label>}
      <label>Password (optional)<input ref={secretInput} type="password" placeholder={creating?"Leave blank for an open room":"For locked rooms only"} autoComplete="off" maxLength={64} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button className="startRound" disabled={!ready}>{creating?"Create":"Join"}<ArrowRight size={18}/></button>
    </form>
    {notice}
    </div>
    <div className="roomList">
      <div className="listBar"><h3><Radio size={19}/>Available rooms</h3><button disabled={!ready} onClick={()=>{setBefore(undefined);send({type:"list",fresh:true})}}><RefreshCw size={15}/> Refresh</button></div>
      {!rooms.length&&<div className="emptyRooms"><Users size={26}/>
        <strong>{!connected?"Connecting…":error&&!listed?"Lobby unavailable":!listed?"Finding rooms…":"No rooms waiting"}</strong>
        {listed&&connected&&<><p>Host a match and invite a friend.</p>
          {!creating&&<button onClick={()=>{mode(true);focusSetup(true)}}>Host a match <ArrowRight size={15}/></button>}</>}
      </div>}
      {rooms.map(card=><div className="roomCard" key={card.id}>
        <b>{card.id}</b><span><Timer size={16}/> {card.seconds}s</span>
        <span>{card.locked?<><LockKeyhole size={15}/> Locked</>:"Open"}</span>
        <button disabled={!ready} onClick={()=>{
          if(!card.locked)return join(card.id,"");
          mode(false);setId(card.id);
          focusSetup();
        }}>{card.locked?"Enter password":"Join"}</button>
      </div>)}
      {next&&<button disabled={!ready} onClick={()=>{setBefore(next);send({type:"list",before:next})}}>Next rooms →</button>}
    </div></div>
  </section>;
}
