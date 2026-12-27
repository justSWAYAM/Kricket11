import {randomInt,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import type {FastifyInstance,FastifyReply,FastifyRequest} from "fastify";
import type {MysteryRun,PrismaClient} from "@prisma/client";
import {matchDay,mysteryClues,mysteryScore,type MysteryProfile} from "@cricket/game-engine";
import {z} from "zod";
import type {accounts} from "./accounts.js";
import type {gameCache} from "./games.js";

const profiles:Record<string,Omit<MysteryProfile,"id"|"matches">>=JSON.parse(readFileSync(
  new URL("../../../database/editorial/mystery-players.json",import.meta.url),"utf8"));
type Catalog=Awaited<ReturnType<ReturnType<typeof gameCache>>>;
async function publish(db:PrismaClient,{pack:{day},career}:Catalog){
  const players=new Map<string,MysteryProfile>();
  for(const {id,matches} of career){
    if(profiles[id])players.set(id,{id,matches,...profiles[id]});
  }
  const saved=await db.mysteryDay.findUnique({where:{day}});
  let puzzle=saved;
  if(!puzzle){
    const yesterday=new Date(day);
    yesterday.setUTCDate(yesterday.getUTCDate()-1);
    const priorDay=yesterday.toISOString().slice(0,10);
    const previous=await db.mysteryDay.findUnique({where:{day:priorDay}});
    const pool=[...players.values()].filter(p=>p.matches>=50&&
      (previous?.scores as Record<string,number>|undefined)?.[p.id]!==100);
    if(!pool.length)throw Error("No eligible mystery player");
    const chosen=pool[randomInt(pool.length)];
    await db.mysteryDay.createMany({data:[{day,scores:{[chosen.id]:100}}],skipDuplicates:true});
    await db.mysteryDay.deleteMany({where:{day:{lt:priorDay}}});
    puzzle=await db.mysteryDay.findUniqueOrThrow({where:{day}});
  }
  // Keep the unique 100 from older editions, but rescore their guesses too.
  const target=[...players.values()].find(p=>(puzzle.scores as Record<string,number>)[p.id]===100);
  if(!target)throw Error("Mystery target missing from player profiles");
  const scores=new Map([...players].map(([id,p])=>[id,{...p,score:mysteryScore(p,target),clues:mysteryClues(p,target)}]));
  // Practice gets public profiles only, never today's target or its scored clues.
  return {target,scores,practice:JSON.stringify([...players.values()])};
}

const guess=z.object({
  day:z.iso.date(),round:z.int().positive(),budget:z.union([z.literal(10),z.literal(20),z.literal(100)]),
  player:z.string().min(1).max(100),accountId:z.string().nullable()
});
export function mysteryRoutes(api:FastifyInstance,db:PrismaClient,identity:ReturnType<typeof accounts>,games:ReturnType<typeof gameCache>){
  let cached:{day:string;scores:ReturnType<typeof publish>}|undefined;
  async function play(req:FastifyRequest,reply:FastifyReply){
    const catalog=await games();
    if(catalog.pack.disabled.some(game=>game==="Daily"||game==="Mystery Player"))
      return reply.code(503).send({error:"Mystery Player is paused."});
    const day=catalog.pack.day;
    if(!cached||cached.day!==day){
      cached={day,scores:publish(db,catalog).catch(err=>{if(cached?.day===day)cached=undefined;throw err})};
    }
    const {scores,target,practice}=await cached.scores;
    if(req.routeOptions.url==="/mystery/practice")return reply.type("application/json").send(practice);
    const user=await identity(req);
    const accountId=user?.id??null;
    let guest=req.cookies.mystery;
    if(!user&&!z.uuid().safeParse(guest).success){
      if(req.method==="POST")return reply.code(409).send({error:"Reload to restore your guest session."});
      guest=randomUUID();
      reply.setCookie("mystery",guest,{path:"/api",httpOnly:true,sameSite:"lax",maxAge:172800,
        secure:process.env.WEB_ORIGIN?.startsWith("https:")});
    }
    const owner=user?"user:"+user.id:"guest:"+guest;
    const view=(run:MysteryRun|null)=>({
      day,accountId,budget:run?.budget??null,round:run?.round??1,
      answer:run&&(run.guesses.length>=run.budget||run.guesses.includes(target.id))?target:undefined,
      guesses:(run?.guesses??[]).map(id=>scores.get(id))
    });
    if(req.method==="GET")return view(await db.mysteryRun.findUnique({where:{day_owner:{day,owner}}}));
    const parsed=guess.safeParse(req.body);
    if(!parsed.success||!scores.has(parsed.data.player))return reply.code(400).send({error:"Choose a player from the list."});
    const input=parsed.data;
    if(day!==input.day||day!==matchDay(new Date())||accountId!==input.accountId)
      return reply.code(409).send({error:"Your game changed. Reload to continue."});
    const run=await db.$transaction(async tx=>{
      await tx.mysteryRun.createMany({data:[{day,owner,budget:input.budget}],skipDuplicates:true});
      const [row]=await tx.$queryRaw<MysteryRun[]>`SELECT * FROM app."MysteryRun" WHERE day=${day} AND owner=${owner} FOR UPDATE`;
      if(row.guesses.some(id=>scores.get(id)?.score===100))return row;
      const retry=row.guesses.length===row.budget&&input.round===row.round+1;
      if(!retry&&(input.round!==row.round||input.budget!==row.budget||row.guesses.length>=row.budget||
        row.guesses.includes(input.player)))return row;
      const guesses=retry?[input.player]:[...row.guesses,input.player];
      const updated=await tx.mysteryRun.update({where:{day_owner:{day,owner}},
        data:{guesses,round:input.round,budget:input.budget}});
      if(accountId&&scores.get(input.player)?.score===100){
        await tx.result.createMany({skipDuplicates:true,data:[{
          accountId,key:"mystery:"+day,day,game:"Mystery Player",score:1,total:1,
          detail:`${guesses.length}/${input.budget} guesses · Round ${input.round}`,playedAt:new Date()
        }]});
      }
      return updated;
    });
    return view(run);
  }
  api.get("/mystery",play);
  api.get("/mystery/practice",play);
  api.post("/mystery",{config:{rateLimit:{max:120,timeWindow:"1 minute"}}},play);
}
