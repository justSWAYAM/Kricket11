import type {FastifyInstance} from "fastify";
import type {PrismaClient} from "@prisma/client";
import {z} from "zod";
import type {accounts} from "./accounts.js";
import type {gameCache} from "./games.js";

const metric=z.enum(["runs","wickets","sixes","catches","fours"]);
const action=z.discriminatedUnion("type",[
  z.object({type:z.literal("pause"),game:z.enum(["Grid","Top 10","Higher or Lower","Chase Master"]),paused:z.boolean()}),
  z.object({type:z.literal("alias"),id:z.string().regex(/^[a-f0-9]{8}$/),alias:z.string().trim().max(60)}),
  z.object({type:z.literal("top"),level:z.enum(["easy","hard"]),metric:metric.or(z.literal(""))}),
  z.object({type:z.literal("feedback"),id:z.uuid(),resolved:z.boolean()}),
]);

export function adminRoutes(api:FastifyInstance,db:PrismaClient,identity:ReturnType<typeof accounts>,games:ReturnType<typeof gameCache>){
  api.get("/admin",async(req,reply)=>{
    if(!(await identity(req))?.admin)return reply.code(403).send({error:"Admin only"});
    const [settings,feedback,users]=await Promise.all([
      db.setting.findMany(),db.feedback.findMany({orderBy:[{resolved:"asc"},{createdAt:"desc"}],take:100}),
      db.account.count()
    ]);
    return {settings:Object.fromEntries(settings.map(x=>[x.key,x.value])),feedback,users};
  });
  api.post("/admin",async(req,reply)=>{
    const user=await identity(req);
    if(!user?.admin)return reply.code(403).send({error:"Admin only"});
    const parsed=action.safeParse(req.body);
    if(!parsed.success)return reply.code(400).send({error:"Invalid action"});
    const a=parsed.data;
    if(a.type==="feedback"){
      await db.feedback.updateMany({where:{id:a.id},data:{resolved:a.resolved}});
      return {ok:true};
    }
    if(a.type==="alias"&&!(await games()).pack.players.some(p=>p.id===a.id))
      return reply.code(400).send({error:"Unknown player"});
    const [key,value]=a.type==="alias"?["alias:"+a.id,a.alias]:
      a.type==="top"?["top:"+a.level,a.metric]:["pause:"+a.game,a.paused?"yes":""];
    const fields={value,editor:user.id};
    if(value)await db.setting.upsert({where:{key},create:{key,...fields},update:fields});
    else await db.setting.deleteMany({where:{key}});
    await games(true);
    return {ok:true};
  });
}
