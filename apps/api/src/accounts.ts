import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import type {FastifyInstance,FastifyReply,FastifyRequest} from "fastify";
import {Prisma,type PrismaClient} from "@prisma/client";
import {CodeChallengeMethod,OAuth2Client} from "google-auth-library";
import {z} from "zod";
import {matchDay,TEAMS,NATIONALITIES} from "@cricket/game-engine";

const derive=promisify(scrypt);
let hashing=0;
async function passwordKey(password:string,salt:string){
  if(hashing>=2)return null;
  hashing++;
  try{return await derive(password,salt,64) as Buffer}
  finally{hashing--}
}
function busy(reply:FastifyReply){
  return reply.code(503).header("Retry-After",2).send({error:"Sign-in is busy. Please retry shortly."});
}
const random=()=>randomBytes(32).toString("base64url");
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const origin=new URL(process.env.WEB_ORIGIN||"http://localhost:3011").origin;
const cookie={httpOnly:true,secure:origin.startsWith("https:"),sameSite:"lax" as const,path:"/api"};
const {GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET}=process.env;
const google=GOOGLE_CLIENT_ID&&GOOGLE_CLIENT_SECRET?
  new OAuth2Client(GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET,origin+"/api/auth/google/callback"):null;
const admins=(process.env.GOOGLE_ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
const username=z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,32}$/);
const profile=z.object({
  username,
  avatar:z.enum(["tiger","penguin","fox","panda","koala"]),
  favoriteTeam:z.enum([...TEAMS,...NATIONALITIES].map(t=>t.code)).nullable()
});
const credentials=z.object({
  username,
  password:z.string().min(10).max(128)
});
const practice=z.object({
  key:z.uuid(),day:z.iso.date(),playedAt:z.iso.datetime(),
  game:z.enum(["Grid","Hard Grid","Multiplayer","Top 10","Hard Top 10","Higher or Lower","Chase Master"]),
  score:z.int32().min(0),total:z.int32().positive(),detail:z.string().max(60)
}).refine(r=>r.score<=r.total&&(r.game==="Higher or Lower"
  ?r.detail==="Streak"?r.score===r.total-1:r.detail==="Daily five"?r.score===5&&r.total===5:r.detail==="Practice"&&r.total===10
  :r.total===(r.game.endsWith("Grid")?9:r.game==="Multiplayer"||r.game==="Chase Master"?1:10))
  &&r.day<=matchDay(new Date())&&Date.parse(r.playedAt)<=Date.now()+60000);
const historyFields={key:true,day:true,playedAt:true,game:true,score:true,total:true,detail:true};
const limited={config:{rateLimit:{max:20,timeWindow:"1 minute"}}};

export function accounts(api:FastifyInstance,db:PrismaClient){
  const loginAttempts=api.createRateLimit({max:10,timeWindow:"1 minute",
    keyGenerator:req=>hash((req.body as {username:string}).username.trim().toLowerCase())});
  api.addHook("onRequest",async(req,reply)=>{
    if(req.method==="POST"&&(
      (cookie.secure||req.headers.origin!==undefined)&&req.headers.origin!==origin||
      req.headers["content-type"]?.split(";")[0]!=="application/json"
    ))return reply.code(403).send({error:"Invalid origin or content type"});
    if(req.url!=="/games")reply.header("Cache-Control","private, no-store");
  });
  async function identity(req:FastifyRequest){
    if(!req.cookies.session||!/^[A-Za-z0-9_-]{43}$/.test(req.cookies.session))return null;
    const session=await db.session.findUnique({
      where:{digest:hash(req.cookies.session),expires:{gt:new Date()}},
      select:{account:{select:{id:true,username:true,email:true,admin:true,googleId:true,avatar:true,favoriteTeam:true}}}
    });
    if(!session)return null;
    const a=session.account;
    return {id:a.id,name:a.username||"Player",username:a.username,avatar:a.avatar,favoriteTeam:a.favoriteTeam,
      provider:a.googleId?"google":"password",admin:a.admin||!!(a.googleId&&a.email&&admins.includes(a.email))};
  }
  async function login(reply:FastifyReply,accountId:string){
    const token=random(),maxAge=30*86400;
    await db.session.deleteMany({where:{expires:{lt:new Date()}}});
    await db.session.create({data:{digest:hash(token),accountId,expires:new Date(Date.now()+maxAge*1000)}});
    reply.setCookie("session",token,{...cookie,maxAge});
  }
  api.post("/auth/register",{config:{rateLimit:{max:5,timeWindow:"1 hour"}}},async(req,reply)=>{
    const body=credentials.extend({
      avatar:profile.shape.avatar.default("tiger"),favoriteTeam:profile.shape.favoriteTeam.default(null)
    }).safeParse(req.body);
    if(!body.success)return reply.code(400).send({error:"Use 3–32 letters, numbers or underscores and a 10–128 character password."});
    const {username,password,avatar,favoriteTeam}=body.data;
    const salt=random();
    const key=await passwordKey(password,salt);
    if(!key)return busy(reply);
    try{
      const user=await db.account.create({data:{username,avatar,favoriteTeam,password:salt+":"+key.toString("hex")}});
      await login(reply,user.id);
      return {ok:true};
    }catch(e){
      if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")
        return reply.code(409).send({error:"Username unavailable"});
      throw e;
    }
  });
  api.post("/auth/login",limited,async(req,reply)=>{
    const body=credentials.safeParse(req.body);
    if(!body.success)return reply.code(401).send({error:"Invalid credentials"});
    const attempt=await loginAttempts(req);
    if(!attempt.isAllowed&&attempt.isExceeded)
      return reply.code(429).header("Retry-After",attempt.ttlInSeconds).send({error:"Too many attempts. Try again shortly."});
    const user=await db.account.findUnique({where:{username:body.data.username}});
    const [salt,expected]=user?.password?.split(":")||[random(),""];
    const key=await passwordKey(body.data.password,salt);
    if(!key)return busy(reply);
    if(!user||!expected||!timingSafeEqual(key,Buffer.from(expected,"hex")))
      return reply.code(401).send({error:"Invalid credentials"});
    await login(reply,user.id);
    return {ok:true};
  });
  api.post("/auth/logout",async(req,reply)=>{
    if(req.cookies.session)await db.session.deleteMany({where:{digest:hash(req.cookies.session)}});
    reply.clearCookie("session",cookie);
    return {ok:true};
  });
  api.get("/auth/google",limited,async(_,reply)=>{
    if(!google)return reply.code(503).send({error:"Google login is not configured"});
    const {codeVerifier,codeChallenge}=await google.generateCodeVerifierAsync();
    const state=random(),nonce=random();
    reply.setCookie("oauth",[state,nonce,codeVerifier].join(":"),{...cookie,maxAge:600});
    const url=new URL(google.generateAuthUrl({state,scope:["openid","email"],
      code_challenge:codeChallenge,code_challenge_method:CodeChallengeMethod.S256}));
    url.searchParams.set("nonce",nonce);
    return reply.redirect(url.href);
  });
  api.get("/auth/google/callback",limited,async(req,reply)=>{
    const [state,nonce,codeVerifier]=(req.cookies.oauth||"").split(":");
    reply.clearCookie("oauth",cookie);
    const q=z.object({state:z.string(),code:z.string()}).safeParse(req.query);
    if(!google||!state||!nonce||!codeVerifier||!q.success||state!==q.data.state)
      return reply.redirect(origin+"/?login=failed");
    try{
      const {tokens}=await google.getToken({code:q.data.code,codeVerifier});
      if(!tokens.id_token)throw Error();
      const ticket=await google.verifyIdToken({idToken:tokens.id_token,audience:GOOGLE_CLIENT_ID});
      const data=ticket.getPayload();
      if(!data?.sub||!data.email_verified||!data.email||!("nonce" in data)||data.nonce!==nonce)throw Error();
      const googleId=data.sub,email=data.email.toLowerCase();
      const user=await db.account.upsert({where:{googleId},create:{googleId,email},update:{email}});
      await login(reply,user.id);
      return reply.redirect(origin+"/?login=success");
    }catch{return reply.redirect(origin+"/?login=failed")}
  });
  api.get("/me",async(req)=>{
    const user=await identity(req);
    const results=user?await db.result.findMany({where:{accountId:user.id},orderBy:{playedAt:"desc"},
      take:500,select:historyFields}):[];
    return {user,results,google:!!google};
  });
  api.post("/profile",limited,async(req,reply)=>{
    const user=await identity(req);
    if(!user)return reply.code(401).send({error:"Sign in again."});
    const parsed=profile.extend({accountId:z.literal(user.id)}).safeParse(req.body);
    if(!parsed.success)return reply.code(400).send({error:"Check your username, avatar and team."});
    const {accountId,...data}=parsed.data;
    try{
      await db.account.update({where:{id:accountId},data,select:{id:true}});
      return {...user,...data,name:data.username};
    }catch(e){
      if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")
        return reply.code(409).send({error:"Username unavailable"});
      throw e;
    }
  });
  api.post("/sync",{bodyLimit:32768,config:{rateLimit:{max:30,timeWindow:"1 minute"}}},async(req,reply)=>{
    const user=await identity(req);
    if(!user)return reply.code(401).send({error:"Sign in again"});
    const input=z.object({accountId:z.literal(user.id),rows:z.array(practice).min(1).max(100)}).safeParse(req.body);
    if(!input.success)return reply.code(400).send({error:"Invalid result"});
    const result=await db.result.createMany({data:input.data.rows.map(r=>({...r,accountId:user.id})),skipDuplicates:true});
    return {added:result.count};
  });
  api.post("/feedback",{config:{rateLimit:{max:5,timeWindow:"1 minute"}}},async(req,reply)=>{
    const input=z.object({game:z.string().trim().min(1).max(40),message:z.string().trim().min(1).max(1000)}).safeParse(req.body);
    if(!input.success)return reply.code(400).send({error:"Enter feedback (up to 1000 characters)"});
    await db.feedback.create({data:input.data});
    return {ok:true};
  });
  return identity;
}
