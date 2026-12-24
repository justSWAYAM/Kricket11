import Fastify from "fastify";
import {chaseRoutes} from "./chase.js";
import {gridRooms} from "./rooms.js";
import {mysteryRoutes} from "./mystery.js";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import {accounts} from "./accounts.js";
import {adminRoutes} from "./admin.js";
import {gameCache} from "./games.js";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 8 }) });
const api = Fastify({ logger: true,disableRequestLogging:true, bodyLimit: 4096 });
await api.register(cookie);
await api.register(rateLimit,{global:false});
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
