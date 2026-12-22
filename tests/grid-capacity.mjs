// Run only against the isolated Compose project in grid-capacity.yaml.
import assert from "node:assert/strict";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {setTimeout as wait} from "node:timers/promises";
import WebSocket from "ws";
import {cellsFor,solution} from "@cricket/game-engine";

const {players}=JSON.parse(readFileSync(process.env.GRID_CATALOG,"utf8"));
const origin="http://127.0.0.1:13011";
const sockets=[],games=[],latencies=[],admissions=[];
let disconnected=0,closing=false;
async function connect(){
  const ws=new WebSocket("ws://127.0.0.1:13011/grid-live",{origin,handshakeTimeout:5000});
  sockets.push(ws);
  ws.on("close",()=>{if(!closing)disconnected++});
  ws.on("error",err=>console.error(err.message));
  await once(ws,"open");
  const token=crypto.randomUUID();
  async function request(msg){
    const result=once(ws,"message",{signal:AbortSignal.timeout(8000)});
    if(msg)ws.send(JSON.stringify({token,...msg}));
    const data=JSON.parse((await result)[0].toString());
    assert.notEqual(data.type,"error",data.error);
    return data;
  }
  assert.equal((await request({type:"list"})).type,"list");
  return request;
}
async function pair(i){
  const start=performance.now();
  const [x,o]=await Promise.all([connect(),connect()]);
  const password=i%10===0?"capacity":"";
  const {id,board}=await x({type:"create",seconds:150,password});
  const [host,guest]=await Promise.all([x(),o({type:"join",id,password})]);
  assert.equal(host.id,id);
  assert.equal(guest.mark,"O");
  assert.equal(host.deadline,guest.deadline);
  admissions.push(performance.now()-start);
  const answers=solution(cellsFor(board,players));
  assert.ok(answers);
  return {x,o,answers};
}
function report(name,values){
  values.sort((a,b)=>a-b);
  const [p50,p95,p99]=[.5,.95,.99].map(q=>Math.round(values[Math.ceil(q*values.length)-1]));
  console.log({name,count:values.length,p50,p95,p99,max:Math.round(values.at(-1))});
  return p95;
}
try{
  for(let i=0;i<1000;i+=20){
    games.push(...await Promise.all(Array.from({length:20},(_,j)=>pair(i+j))));
    await wait(200);
  }
  assert.equal(sockets.filter(ws=>ws.readyState===1).length,2000);
  report("room setup ms",admissions);
  await wait(3200);
  for(const [turn,cell] of [0,1,2,4,3,5,7,6,8].entries()){
    for(let i=0;i<games.length;i+=100){
      await Promise.all(games.slice(i,i+100).map(async({x,o,answers})=>{
        const [actor,observer]=turn%2?[o,x]:[x,o];
        const start=performance.now();
        const [remote,ack]=await Promise.all([observer(),actor({type:"move",revision:turn+1,cell,player:answers[cell]})]);
        latencies.push(performance.now()-start);
        assert.equal(remote.revision,turn+2);
        assert.equal(remote.moves[cell].id,answers[cell]);
        assert.deepEqual(remote.moves,ack.moves);
        assert.equal(remote.result,turn===8?"Draw":null);
      }));
    }
    if(turn<8)await wait(4500);
  }
  assert.equal(disconnected,0);
  assert.equal(latencies.length,9000);
  assert.ok(report("both clients updated ms",latencies)<250);
}finally{
  closing=true;
  for(const ws of sockets)ws.terminate();
}
