// Local, bounded read-only benchmark; no external traffic.
import assert from "node:assert/strict";
const base="http://127.0.0.1:4011";
const games=await fetch(base+"/games");
const etag=games.headers.get("etag");
await games.arrayBuffer();
for(const path of ["/players?q=Kohli","/games"]){
  const timings=[];
  const run=async()=>{
    const start=performance.now();
    const res=await fetch(base+path,{headers:path==="/games"?{"If-None-Match":etag}:{}});
    assert.equal(res.status,path==="/games"?304:200);
    await res.arrayBuffer();
    timings.push(performance.now()-start);
  };
  await run();
  timings.length=0;
  const start=performance.now();
  await Promise.all(Array.from({length:8},async()=>{for(let i=0;i<10;i++)await run()}));
  timings.sort((a,b)=>a-b);
  console.log(path,"80 requests, 8 concurrent:",Math.round(80000/(performance.now()-start)),"req/s, p95",timings[75].toFixed(2),"ms");
}
