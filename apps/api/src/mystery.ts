import {randomInt,randomUUID} from "node:crypto";
import type {FastifyInstance,FastifyReply,FastifyRequest} from "fastify";
import type {MysteryRun,PrismaClient} from "@prisma/client";
import {matchDay,mysteryOverlap,mysteryScore,NATIONALITIES,type MysteryProfile,type Pack} from "@cricket/game-engine";
import {z} from "zod";
import type {accounts} from "./accounts.js";
import type {gameCache} from "./games.js";

type Scores=Record<string,number>;
async function publish(db:PrismaClient,pack:Pack){
  const {day}=pack;
  const saved=await db.mysteryDay.findUnique({where:{day}});
  if(saved)return saved.scores as Scores;
  const rows=await db.$queryRaw<MysteryProfile[]>`
    SELECT m.player_id id, count(*)::int matches,
      (array_agg(m.franchise ORDER BY m.played_on DESC,m.match_id DESC))[1] team,
      array_agg(DISTINCT m.franchise) teams,
      array_agg(DISTINCT m.franchise||':'||m.season) squads,
      min(m.season) debut,max(m.season) last,
      extract(year from p.born)::int birth,p.citizenship[1] country,
      CASE WHEN sum(m.stumpings)>0 THEN 'Keeper'
           WHEN avg(m.legal_balls)<4 THEN 'Batter'
           WHEN avg(m.balls_faced)>=6 THEN 'All-rounder'
           ELSE 'Bowler' END role
    FROM ipl.player_match m LEFT JOIN ipl.profiles p ON p.player_id=m.player_id
    GROUP BY m.player_id,p.born,p.citizenship`;
  const tags=new Map(pack.players.map(p=>[p.id,p.tags]));
  for(const p of rows){
    p.country=NATIONALITIES.find(n=>tags.get(p.id)?.includes(n.code))?.name??p.country;
  }
  const yesterday=new Date(day);
  yesterday.setUTCDate(yesterday.getUTCDate()-1);
  const previous=await db.mysteryDay.findUnique({where:{day:yesterday.toISOString().slice(0,10)}});
  const pool=rows.filter(p=>p.matches>=50&&p.country&&p.birth&&tags.has(p.id)&&
    (previous?.scores as Scores|undefined)?.[p.id]!==100);
  if(!pool.length)throw Error("No eligible mystery player");
  const target=pool[randomInt(pool.length)];
  const scores=Object.fromEntries(rows.map(p=>[p.id,mysteryOverlap(p,target)]));
  // Freeze both the answer and scores across data refreshes and API replicas.
  await db.mysteryDay.createMany({data:[{day,scores}],skipDuplicates:true});
  await db.mysteryDay.deleteMany({where:{day:{lt:yesterday.toISOString().slice(0,10)}}});
  return (await db.mysteryDay.findUniqueOrThrow({where:{day}})).scores as Scores;
}

const guess=z.object({
  day:z.iso.date(),round:z.int().positive(),budget:z.union([z.literal(10),z.literal(20),z.literal(100)]),
  player:z.string().min(1).max(100),accountId:z.string().nullable()
});
export function mysteryRoutes(api:FastifyInstance,db:PrismaClient,identity:ReturnType<typeof accounts>,games:ReturnType<typeof gameCache>){
  let cached:{day:string;scores:Promise<Scores>}|undefined;
  async function play(req:FastifyRequest,reply:FastifyReply){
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
    const {pack}=await games();
    const day=pack.day;
    if(!cached||cached.day!==day){
      cached={day,scores:publish(db,pack).catch(err=>{if(cached?.day===day)cached=undefined;throw err})};
    }
    const scores=await cached.scores;
    const view=(run:MysteryRun|null)=>({
      day,accountId,budget:run?.budget??null,round:run?.round??1,
      guesses:(run?.guesses??[]).map(id=>({id,score:mysteryScore(scores[id])}))
    });
    if(req.method==="GET")return view(await db.mysteryRun.findUnique({where:{day_owner:{day,owner}}}));
    const parsed=guess.safeParse(req.body);
    if(!parsed.success||!Object.hasOwn(scores,parsed.data.player))return reply.code(400).send({error:"Choose a player from the list."});
    const input=parsed.data;
    if(day!==input.day||day!==matchDay(new Date())||accountId!==input.accountId)
      return reply.code(409).send({error:"Your game changed. Reload to continue."});
    const run=await db.$transaction(async tx=>{
      await tx.mysteryRun.createMany({data:[{day,owner,budget:input.budget}],skipDuplicates:true});
      const [row]=await tx.$queryRaw<MysteryRun[]>`SELECT * FROM app."MysteryRun" WHERE day=${day} AND owner=${owner} FOR UPDATE`;
      if(row.guesses.some(id=>scores[id]===100))return row;
      const retry=row.guesses.length===row.budget&&input.round===row.round+1;
      if(!retry&&(input.round!==row.round||input.budget!==row.budget||row.guesses.length>=row.budget||
        row.guesses.includes(input.player)))return row;
      const guesses=retry?[input.player]:[...row.guesses,input.player];
      const updated=await tx.mysteryRun.update({where:{day_owner:{day,owner}},
        data:{guesses,round:input.round,budget:input.budget}});
      if(accountId&&scores[input.player]===100){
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
  api.post("/mystery",play);
}
