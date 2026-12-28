import {test} from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import {Pool} from "pg";
import WebSocket from "ws";
import {NATIONALITIES,TEAMS,type Pack} from "@cricket/game-engine";
import {gridRooms} from "../apps/api/src/rooms.ts";

const url=process.env.GRID_TEST_DATABASE_URL;
const tags=[...NATIONALITIES,...TEAMS].map(t=>t.code);
const players=Array.from({length:10},(_,i)=>({id:String(i),name:`Player ${i}`,aliases:[],tags}));
const origin=process.env.WEB_ORIGIN||"http://localhost:3011";
test("Grid rooms across independent WebSocket gateways",{skip:!url,timeout:120000},async t=>{
  const db=new Pool({connectionString:url});
  const sockets=new Set<WebSocket>();
  const servers=[Fastify(),Fastify()];
  t.after(async()=>{
    for(const ws of sockets)ws.terminate();
    await Promise.all(servers.map(s=>s.close()));
    await db.end();
  });
  const endpoints=await Promise.all(servers.map(async api=>{
    await api.register(rateLimit,{global:false});
    await gridRooms(api,url!,async()=>({players,disabled:[]} as unknown as Pack));
    return (await api.listen({port:0})).replace("http","ws")+"/grid-live";
  }));
  async function connect(i:number){
    const ws=new WebSocket(endpoints[i],{origin});
    sockets.add(ws);
    await once(ws,"open");
    const token=crypto.randomUUID();
    async function receive(msg?:object){
      const result=once(ws,"message",{signal:AbortSignal.timeout(10000)});
      if(msg)ws.send(JSON.stringify({token,...msg}));
      return JSON.parse((await result)[0].toString());
    }
    return {ws,token,receive};
  }
  const rejected=new WebSocket(endpoints[0],{origin:"https://example.invalid"});
  await assert.rejects(once(rejected,"open"),/403/);
  const [host,a,b]=await Promise.all([connect(0),connect(1),connect(1)]);
  await a.receive({type:"list"});
  assert.equal((await host.receive({type:"create",seconds:0})).type,"error");
  const room=await host.receive({type:"create",seconds:150,password:"protected"});
  assert.equal(room.mark,"X");
  const id=room.id;
  const list=await a.receive({type:"list",fresh:true});
  const card=list.rooms.find((r:{id:string})=>r.id===id);
  assert.ok(card.locked&&card.seconds===150&&!card.password);
  assert.equal((await a.receive({type:"join",id,password:"wrong"})).error,"Incorrect password.");
  await delay(1050);
  const started=host.receive();
  const join={type:"join",id,password:"protected"};
  const responses=await Promise.all([a.receive(join),b.receive(join)]);
  assert.equal(responses.filter(r=>r.mark==="O").length,1);
  const guest=responses[0].mark==="O"?a:b;
  const snapshot=await started;
  assert.equal(snapshot.deadline,responses.find(r=>r.mark==="O").deadline);
  const move={type:"move",revision:1,cell:0,player:"0"};
  assert.equal((await host.receive(move)).type,"error");
  assert.equal((await guest.receive(move)).type,"error");
  await delay(3100);
  assert.equal((await host.receive({...move,player:"bogus"})).type,"error");
  const updated=guest.receive();
  assert.equal((await host.receive(move)).revision,2);
  assert.equal((await updated).moves[0].mark,"X");
  assert.equal((await guest.receive({...move,revision:2,cell:1})).type,"error");
  host.ws.terminate();
  const resume=await connect(1);
  assert.equal((await resume.receive({type:"resume",id})).type,"left");
  assert.equal((await resume.receive({type:"resume",id,token:host.token})).revision,2);
  const timeout=Promise.all([resume.receive(),guest.receive()]);
  await db.query("UPDATE app.grid_rooms SET deadline=now() WHERE id=$1",[id]);
  for(const outcome of await timeout){
    assert.equal(outcome.result,"X");
    assert.equal(outcome.x_wins,1);
    assert.equal(outcome.o_ms,0);
  }
  assert.equal((await guest.receive({...move,revision:2,cell:1,player:"1"})).type,"error");

  async function both(actor:typeof guest,msg:object){
    const remote=(actor===guest?resume:guest).receive();
    const ack=await actor.receive(msg);
    assert.equal(ack.type,"room",ack.error);
    assert.deepEqual({...await remote,stamp:0,mark:""}, {...ack,stamp:0,mark:""});
    return ack;
  }
  async function rematch(round:number){
    const request={type:"rematch",round};
    assert.equal((await both(resume,request)).rematch,"X");
    assert.equal((await resume.receive(request)).type,"error");
    const next=await both(guest,request);
    assert.equal(next.round_no,round+1);
    assert.deepEqual(next.moves,Array(9).fill(null));
    assert.equal(next.turn,round%2?"O":"X");
    assert.deepEqual([next.x_ms,next.o_ms],[150000,150000]);
    assert.equal((await guest.receive({type:"forfeit",round})).type,"error");
    return next;
  }
  let state=await rematch(1);
  assert.equal((await guest.receive({...move,revision:state.revision})).type,"error");
  // Simulate different amounts of thinking time without a long real-time wait.
  for(const [i,cell] of [0,1,2,4,3,5,7,6,8].entries()){
    if(i<2)await db.query("UPDATE app.grid_rooms SET deadline=now()+$2*interval '1 second' WHERE id=$1",[id,i?80:120]);
    state=await both(i%2?resume:guest,{...move,revision:state.revision,cell,player:String(cell)});
    if(!i){
      assert.ok(state.o_ms>118000&&state.o_ms<=120000);
      assert.equal(state.x_ms,150000);
      assert.ok(state.deadline-state.stamp>149000);
    }
    if(i===1){
      assert.ok(state.x_ms>78000&&state.x_ms<=80000);
      assert.ok(Math.abs(state.deadline-state.stamp-state.o_ms)<100);
    }
  }
  assert.equal(state.result,"Draw");
  assert.deepEqual([state.x_wins,state.o_wins],[1,0]);
  await rematch(2);
  state=await both(resume,{type:"forfeit",round:3});
  assert.deepEqual([state.x_wins,state.o_wins],[1,1]);
  await rematch(3);
  state=await both(guest,{type:"forfeit",round:4});
  assert.deepEqual([state.x_wins,state.o_wins],[2,1]);
  state=await rematch(4);
  assert.deepEqual([state.x_wins,state.o_wins],[0,0]);

  // Simulate a commit followed by a gateway crash before notification.
  const orphan=await connect(0);
  const waiting=await orphan.receive({type:"create",seconds:30});
  const expired=orphan.receive();
  await db.query("DELETE FROM app.grid_rooms WHERE id=$1",[waiting.id]);
  assert.equal((await expired).type,"left");

  const pairs=Number(process.env.GRID_LOAD_PAIRS||1);
  const games=[];
  for(let i=0;i<pairs;i+=50){
    const batch=await Promise.all(Array.from({length:Math.min(50,pairs-i)},async()=>{
      const [x,o]=await Promise.all([connect(0),connect(1)]);
      const {id}=await x.receive({type:"create",seconds:150});
      const ready=x.receive();
      const joined=await o.receive({type:"join",id});
      assert.equal(joined.mark,"O");
      return {x,o,ready};
    }));
    games.push(...batch);
    if(pairs>50)await delay(125);
  }
  await Promise.all(games.map(g=>g.ready));
  await delay(3100);
  const latencies:number[]=[];
  for(const [turn,cell] of [0,3,1,4,2].entries()){
    for(let i=0;i<games.length;i+=100){
      await Promise.all(games.slice(i,i+100).map(async({x,o})=>{
        const [actor,other]=turn%2?[o,x]:[x,o];
        const start=performance.now();
        const applied=other.receive();
        const ack=await actor.receive({...move,revision:turn+1,cell,player:String(cell)});
        assert.equal(ack.revision,turn+2);
        const remote=await applied;
        assert.equal(remote.revision,ack.revision);
        assert.deepEqual(remote.moves,ack.moves);
        assert.equal(remote.result,turn===4?"X":null);
        assert.equal(remote.x_wins,turn===4?1:0);
        latencies.push(performance.now()-start);
      }));
    }
    if(!turn){
      const first=[...latencies].sort((a,b)=>a-b);
      t.diagnostic(`First moves only: p95 ${first[Math.floor(.95*pairs)].toFixed()}ms`);
    }
  }
  latencies.sort((a,b)=>a-b);
  const percentile=(p:number)=>latencies[Math.floor(p*latencies.length)];
  t.diagnostic(`${pairs} pairs, ${latencies.length} moves, p95 ${percentile(.95).toFixed()}ms, p99 ${percentile(.99).toFixed()}ms`);
  if(pairs>=100)assert.ok(percentile(.95)<250,"remote move p95 target exceeded");
});
