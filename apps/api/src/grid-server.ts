import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import type {Pack} from "@cricket/game-engine";
import {gridRooms} from "./rooms.js";
import {metrics} from "./metrics.js";

const {DATABASE_URL,API_ORIGIN}=process.env;
if(!DATABASE_URL||!API_ORIGIN)throw Error("DATABASE_URL and API_ORIGIN are required");
const games=new URL("/games",API_ORIGIN);

// Admission and rematches need the current catalog. Revalidate once per second
// per gateway, sharing concurrent reads and honoring API admin changes.
let catalog:Pack|undefined,etag="",validUntil=0,pending:Promise<Pack>|undefined;
async function refresh(){
  const response=await fetch(games,{
    headers:etag?{"If-None-Match":etag}:{},signal:AbortSignal.timeout(5000)
  });
  if(response.status!==304){
    if(!response.ok)throw Error(`Game catalog returned ${response.status}`);
    catalog=await response.json() as Pack;
    etag=response.headers.get("etag")??"";
  }
  if(!catalog)throw Error("Missing game catalog");
  validUntil=Date.now()+1000;
  return catalog;
}
async function pack(){
  if(catalog&&Date.now()<validUntil)return catalog;
  return pending??=refresh().finally(()=>{pending=undefined});
}

const gateway=Fastify({logger:true,disableRequestLogging:true,bodyLimit:1024,requestTimeout:10000,
  trustProxy:process.env.TRUST_INGRESS==="true"?(_address,hop)=>hop===0:false});
await gateway.register(rateLimit,{max:120,timeWindow:"1 minute"});
const health=await gridRooms(gateway,DATABASE_URL,pack,metrics(gateway));
gateway.get("/health",health);
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>void gateway.close());
await gateway.listen({port:4012,host:"0.0.0.0"});
