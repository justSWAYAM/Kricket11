import websocket from "@fastify/websocket";
import type {FastifyInstance} from "fastify";
import type {WebSocket} from "ws";
import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {Pool} from "pg";
import {z} from "zod";
import {cellsFor,makeGrid,winner,type Pack} from "@cricket/game-engine";
import {roomSignals} from "./room-signals.ts";
import {Gauge,type Registry} from "prom-client";

const code=z.string().regex(/^[A-F0-9]{10}$/);
const token=z.uuid();
const password=z.string().max(64).default("");
const command=z.discriminatedUnion("type",[
  z.object({type:z.literal("list"),before:z.string().regex(/^[0-9]{1,18}$/).optional(),fresh:z.boolean().optional()}),
  z.object({type:z.literal("create"),token,password,seconds:z.int().min(30).max(240)}),
  z.object({type:z.literal("join"),token,password,id:code}),
  z.object({type:z.literal("resume"),token,id:code}),
  z.object({type:z.literal("move"),revision:z.int().min(1).max(9),cell:z.int().min(0).max(8),player:z.string().min(1).max(100)}),
  z.object({type:z.literal("leave")})
]);
type Seat={id:string;mark:"X"|"O";revision:number;done:boolean};
type Peer={ws:WebSocket;seat?:Seat;alive:boolean;controls:number};
type Snapshot={id:string;revision:number;result:string|null;deadline:Date|null;stamp:Date};
const fields="id,board,moves,seconds,revision,deadline,result,reason,clock_timestamp() as stamp";
const derive=promisify(scrypt);
function send({ws}:Peer,data:unknown){
  if(ws.bufferedAmount>65536)return ws.terminate();
  if(ws.readyState===1)ws.send(JSON.stringify(data));
}
function publish(peer:Peer,row:Snapshot){
  const seat=peer.seat;
  if(!seat||seat.id!==row.id||seat.revision>=row.revision)return;
  seat.revision=row.revision;
  seat.done=!!row.result;
  send(peer,{type:"room",...row,mark:seat.mark,stamp:row.stamp.getTime(),deadline:row.deadline?.getTime()??0});
}

export async function gridRooms(api:FastifyInstance,connectionString:string,pack:()=>Promise<Pack>,registry?:Registry){
  await api.register(websocket,{options:{maxPayload:1024,perMessageDeflate:false}});
  const db=new Pool({connectionString,max:8,connectionTimeoutMillis:3000,statement_timeout:3000});
  db.on("error",err=>api.log.error(err,"Grid pool"));
  const peers=new Set<Peer>();
  const active=new Map<string,Set<Peer>>();
  const dirty=new Set<string>();
  const counts={accepted:0,moves:0,timeouts:0,overload:0,rateLimited:0,errors:0,poolPeak:0};
  if(registry)new Gauge({
    name:"cricket_grid",help:"Live gateway gauges and cumulative event counts since startup",
    labelNames:["stat"],registers:[registry],collect(){
      const data={...counts,sockets:peers.size,rooms:active.size,queued:db.waitingCount,listener:Number(signals.online())};
      for(const [stat,n] of Object.entries(data))this.set({stat},n);
    }
  });
  const signals=roomSignals(connectionString,db,api.log,
    id=>{if(active.has(id))dirty.add(id)},
    ()=>{for(const id of active.keys())dirty.add(id)});
  function detach(peer:Peer){
    const id=peer.seat?.id;
    if(!id)return;
    const group=active.get(id);
    group?.delete(peer);
    if(!group?.size)active.delete(id);
    peer.seat=undefined;
  }
  async function list(before="9223372036854775807"){
    const {rows}=await db.query(`SELECT id,seq,seconds,password IS NOT NULL AS locked FROM app.grid_rooms
      WHERE guest IS NULL AND expires>now() AND seq<$1 ORDER BY seq DESC LIMIT 21`,[before]);
    return {type:"list",rooms:rows.slice(0,20),next:rows.length>20?rows[19].seq:null};
  }
  let firstPage:ReturnType<typeof list>|undefined;
  function lobby(before?:string,fresh=false){
    if(before)return list(before);
    // Share the in-flight read and a short cache across refreshes on this node.
    if(fresh||!firstPage){
      const page=list();
      firstPage=page;
      setTimeout(()=>{if(firstPage===page)firstPage=undefined},250).unref();
    }
    return firstPage;
  }
  let hashing=0;
  async function hash(secret:string,id:string){
    if(hashing>=4)return null;
    hashing++;
    try{return await derive(secret,id,32) as Buffer}finally{hashing--}
  }
  async function handle(peer:Peer,msg:z.infer<typeof command>){
    const seat=peer.seat;
    if(msg.type==="leave"){
      if(seat&&!seat.done){
        // Cancellation races atomically with joining; once paired, leaving forfeits.
        const cancelled=await db.query("DELETE FROM app.grid_rooms WHERE id=$1 AND guest IS NULL",[seat.id]);
        if(!cancelled.rowCount)await db.query(`UPDATE app.grid_rooms SET result=$2,reason='Forfeit',revision=revision+1
          WHERE id=$1 AND result IS NULL AND deadline>clock_timestamp()`,[seat.id,seat.mark==="X"?"O":"X"]);
      }
      if(seat){signals.notify(seat.id);firstPage=undefined}
      detach(peer);
      send(peer,{type:"left"});
      return;
    }
    if(msg.type==="move"){
      if(!seat||seat.done||msg.revision!==seat.revision||(msg.revision%2?"X":"O")!==seat.mark)return "Not your turn.";
      const {rows:[state]}=await db.query(`SELECT moves FROM app.grid_rooms WHERE id=$1 AND revision=$2
        AND result IS NULL AND cells->$3::int ? $4 AND deadline>clock_timestamp()
        AND deadline-seconds*interval '1 second'<=clock_timestamp()`,[seat.id,msg.revision,msg.cell,msg.player]);
      const moves:({mark:string;id:string}|null)[]|undefined=state?.moves;
      if(!moves||moves[msg.cell]||moves.some(m=>m?.id===msg.player))return "Move unavailable.";
      moves[msg.cell]={mark:seat.mark,id:msg.player};
      const result=winner(moves.map(m=>m?.mark||""));
      const {rows:[row]}=await db.query(`UPDATE app.grid_rooms SET moves=$3,result=$4,revision=revision+1
        WHERE id=$1 AND revision=$2 AND result IS NULL AND deadline>clock_timestamp() RETURNING ${fields}`,
        [seat.id,msg.revision,JSON.stringify(moves),result]);
      if(!row)return "Board changed.";
      counts.moves++;
      publish(peer,row);
      signals.notify(row.id);
      return;
    }
    if(seat)return "Leave this room first.";
    if(msg.type!=="resume"){
      const {disabled}=await pack();
      if(disabled.includes("Grid")||disabled.includes("Online Grid"))return "Online Grid is paused.";
    }
    if(msg.type==="list"){
      send(peer,await lobby(msg.before,msg.fresh));
      return;
    }
    const key=createHash("sha256").update(msg.token).digest("hex");
    let row,mark:Seat["mark"]="X";
    if(msg.type==="resume"){
      const {rows:[saved]}=await db.query(`SELECT ${fields},host=$2 AS owner FROM app.grid_rooms
        WHERE id=$1 AND (host=$2 OR guest=$2) AND expires>now()`,[msg.id,key]);
      if(!saved){send(peer,{type:"left",error:"Room expired or unavailable."});return}
      const {owner,...snapshot}=saved;
      mark=owner?"X":"O";
      row=snapshot;
    }else if(msg.type==="create"){
      const game=await pack();
      const id=randomBytes(5).toString("hex").toUpperCase();
      const secret=msg.password?await hash(msg.password,id):null;
      if(msg.password&&!secret)return "Password service busy. Try again.";
      const board=makeGrid(game.players);
      ({rows:[row]}=await db.query(`INSERT INTO app.grid_rooms(id,host,seconds,password,board,cells)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING ${fields}`,
        [id,key,msg.seconds,secret,board,JSON.stringify(cellsFor(board,game.players))]));
    }else{
      const {rows:[room]}=await db.query(`SELECT password FROM app.grid_rooms
        WHERE id=$1 AND guest IS NULL AND expires>now() AND host<>$2`,[msg.id,key]);
      if(!room)return "Room unavailable.";
      if(room.password){
        const attempt=await hash(msg.password,msg.id);
        if(!attempt)return "Password service busy. Try again.";
        if(!timingSafeEqual(attempt,room.password))return "Incorrect password.";
      }
      mark="O";
      ({rows:[row]}=await db.query(`UPDATE app.grid_rooms SET guest=$2,revision=1,password=NULL,
        deadline=clock_timestamp()+(seconds+3)*interval '1 second',expires=now()+interval '10 minutes'
        WHERE id=$1 AND guest IS NULL AND expires>now() AND host<>$2 RETURNING ${fields}`,[msg.id,key]));
      if(!row)return "Room already taken.";
    }
    if(msg.type!=="resume")firstPage=undefined;
    if(msg.type==="join")signals.notify(row.id);
    if(!peers.has(peer))return;
    peer.seat={id:row.id,mark,revision:-1,done:false};
    const group=active.get(row.id)??new Set<Peer>();
    group.add(peer);
    active.set(row.id,group);
    publish(peer,row);
    if(msg.type==="resume")dirty.add(row.id);
  }

  const origin=new URL(process.env.WEB_ORIGIN||"http://localhost:3011").origin;
  // Next proxies upgrades through a shared address. Limit aggregate admission here;
  // per-client IP limits belong at the public ingress.
  api.get("/grid-live",{websocket:true,config:{rateLimit:{keyGenerator:()=>"grid-upgrades",max:500,timeWindow:"1 second"}},
    preValidation:async(req,reply)=>{
      if(req.headers.origin!==origin)return reply.code(403).send();
      if(peers.size>=5000)return reply.code(503).send();
    }},ws=>{
    const peer:Peer={ws,alive:true,controls:0};
    peers.add(peer);
    counts.accepted++;
    ws.on("close",()=>{detach(peer);peers.delete(peer)});
    function control(){
      if(++peer.controls>30){counts.rateLimited++;ws.terminate()}
    }
    ws.on("ping",control);
    ws.on("pong",()=>{control();peer.alive=true});
    let busy=false,count=0,window=Date.now(),lastAdmission=0;
    ws.on("message",async(raw,binary)=>{
      const now=Date.now();
      if(now-window>=10000){count=0;window=now}
      if(ws.readyState!==1)return;
      if(binary||++count>30){counts.rateLimited++;return ws.close(1008)}
      if(busy)return send(peer,{type:"error",error:"Request in progress."});
      let data;
      try{data=JSON.parse(raw.toString())}catch{return ws.close(1007)}
      const msg=command.safeParse(data);
      if(!msg.success)return send(peer,{type:"error",error:"Invalid request."});
      counts.poolPeak=Math.max(counts.poolPeak,db.waitingCount);
      if(db.waitingCount>=256){
        counts.overload++;
        // The browser reconnects with backoff; never enable a stale board
        // on a socket whose seat was not authenticated.
        if(msg.data.type==="resume")return ws.close(1013);
        return send(peer,{type:"error",error:"Server busy. Try again shortly."});
      }
      if(msg.data.type==="create"||msg.data.type==="join"){
        if(now-lastAdmission<1000)return send(peer,{type:"error",error:"Wait a second and retry."});
        lastAdmission=now;
      }
      busy=true;
      try{
        const error=await handle(peer,msg.data);
        if(error)send(peer,{type:"error",error});
      }catch(err){
        counts.errors++;
        api.log.error(err,"Grid request");
        if(msg.data.type==="resume")return ws.close(1013);
        send(peer,{type:"error",error:"Room service unavailable. Try again."});
      }finally{busy=false}
    });
  });

  let maintaining=false,renewAt=0;
  async function maintain(){
    if(maintaining)return;
    maintaining=true;
    try{
      if(Date.now()>=renewAt){
        const waiting=[...active.keys()].filter(id=>[...active.get(id)!].some(p=>p.seat?.revision===0));
        if(waiting.length)await db.query(`UPDATE app.grid_rooms SET expires=least(created+interval '10 minutes',now()+interval '45 seconds')
          WHERE guest IS NULL AND expires>now() AND id=ANY($1)`,[waiting]);
        await db.query(`DELETE FROM app.grid_rooms WHERE seq IN
          (SELECT seq FROM app.grid_rooms WHERE expires<=now() LIMIT 2000 FOR UPDATE SKIP LOCKED)`);
        renewAt=Date.now()+15000;
      }
      if(!active.size)return;
      const {rows}=await db.query(`WITH due AS (
        SELECT seq FROM app.grid_rooms WHERE guest IS NOT NULL AND result IS NULL AND deadline<=now()
        ORDER BY deadline LIMIT 500 FOR UPDATE SKIP LOCKED
      ) UPDATE app.grid_rooms r SET result=CASE WHEN revision%2=1 THEN 'O' ELSE 'X' END,
        reason='Time up',revision=revision+1 FROM due WHERE r.seq=due.seq RETURNING r.id`);
      counts.timeouts+=rows.length;
      for(const row of rows)signals.notify(row.id);
    }catch(err){counts.errors++;api.log.error(err,"Grid maintenance")}finally{maintaining=false}
  }

  let syncing=false,checkedAt=0;
  async function sync(){
    if(syncing)return;
    const now=Date.now();
    if(now-checkedAt>=(signals.online()?2000:250)){
      for(const id of active.keys())dirty.add(id);
      checkedAt=now;
    }
    if(!dirty.size)return;
    syncing=true;
    try{
      const ids=[...dirty];
      dirty.clear();
      for(let i=0;i<ids.length;i+=500){
        const batch=ids.slice(i,i+500).filter(id=>[...active.get(id)??[]].some(p=>!p.seat?.done));
        if(!batch.length)continue;
        const revisions=batch.map(id=>Math.min(...[...active.get(id)!].map(p=>p.seat!.revision)));
        const {rows}=await db.query(`SELECT r.id,board,moves,seconds,revision,deadline,result,reason,clock_timestamp() AS stamp,
          watch.room FROM unnest($1::text[],$2::int[]) watch(room,rev)
          LEFT JOIN app.grid_rooms r ON r.id=watch.room AND expires>now()
          WHERE revision IS DISTINCT FROM watch.rev`,[batch,revisions]);
        for(const {room,...row} of rows)for(const p of active.get(room)??[]){
          if(p.seat?.id!==room)continue;
          if(row.id)publish(p,row as Snapshot);
          else{detach(p);send(p,{type:"left",error:"Room expired."})}
        }
      }
    }catch(err){counts.errors++;api.log.error(err,"Grid sync")}finally{syncing=false}
  }
  const timer=setInterval(sync,20);
  const maintenance=setInterval(maintain,250);
  const stats=setInterval(()=>{
    api.log.info({...counts,sockets:peers.size,watchedRooms:active.size,listener:signals.online(),
      poolSize:db.totalCount,queued:db.waitingCount},"Grid gateway totals");
  },60000);
  const heartbeat=setInterval(()=>{
    for(const p of peers){
      p.controls=0;
      if(!p.alive)p.ws.terminate();
      else{p.alive=false;p.ws.ping()}
    }
  },15000);
  api.addHook("onClose",async()=>{
    clearInterval(timer);clearInterval(maintenance);clearInterval(heartbeat);clearInterval(stats);
    await signals.close();
    await db.end();
  });
  return async()=>{
    await db.query("SELECT id FROM app.grid_rooms LIMIT 0");
    return {status:"ok",listener:signals.online()};
  };
}
