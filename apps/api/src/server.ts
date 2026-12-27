import Fastify from "fastify";
import {chaseRoutes} from "./chase.js";
import {gridRooms} from "./rooms.js";
import {mysteryRoutes} from "./mystery.js";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import {accounts} from "./accounts.js";
import {adminRoutes} from "./admin.js";
import {gameCache} from "./games.js";
import {metrics} from "./metrics.js";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 8,connectionTimeoutMillis:4000,statement_timeout:7000 }) });
const api = Fastify({logger:true,disableRequestLogging:true,bodyLimit:4096,requestTimeout:10000,
  trustProxy:process.env.TRUST_INGRESS==="true"?(_address,hop)=>hop===0:false});
await api.register(cookie);
await api.register(rateLimit,{global:false,max:240,timeWindow:"1 minute",cache:20000});
// Route-specific buckets otherwise replace the default instead of sharing it.
const aggregate=api.createRateLimit();
api.addHook("onRequest",async(req,reply)=>{
  if(req.routeOptions.url==="/health"||req.routeOptions.url==="/metrics")return;
  const limit=await aggregate(req);
  if(!limit.isAllowed&&limit.isExceeded)
    return reply.code(429).header("Retry-After",limit.ttlInSeconds).send({error:"Too many requests. Try again shortly."});
});
metrics(api);
api.setErrorHandler((err,req,reply)=>{
  const status=(err as {statusCode?:number}).statusCode??500;
  if(status>=500)req.log.error({route:req.routeOptions.url,status,code:(err as {code?:string}).code},"Request failed");
  return reply.code(status).send({error:status===429?"Too many requests. Try again shortly.":status>=500?"Service unavailable":"Invalid request"});
});
const games=gameCache(db);
if(process.env.GRID_EXTERNAL!=="true")await gridRooms(api,connectionString,async ()=>(await games()).pack);
const identity=accounts(api,db);
chaseRoutes(api,db,identity,games);
mysteryRoutes(api,db,identity,games);
adminRoutes(api,db,identity,games);
api.get("/games",async (req,reply)=>{
  const pack=await games();
  reply.header("Cache-Control","public, no-cache").header("ETag",pack.etag);
  if(req.headers["if-none-match"]===pack.etag)return reply.code(304).send();
  return reply.type("application/json").send(pack.body);
});

api.get("/health", async () => {
  await db.setting.findFirst({select:{key:true}});
  await db.$queryRaw`SELECT 1 FROM ipl.snapshot, editorial.picks LIMIT 1`;
  return {status:"ok"};
});

api.get<{Querystring:{q?:string}}>("/players",async ({query})=>{
  const term = typeof query.q==="string"?query.q.trim().slice(0,60).toLowerCase():"";
  if(term.length<2) return [];
  return (await games()).search(term);
});

api.addHook("onClose",async ()=>db.$disconnect());
for(const signal of ["SIGINT","SIGTERM"]) process.once(signal,()=>void api.close());
await api.listen({port:Number(process.env.PORT||4011),host:process.env.HOST||"127.0.0.1"});
