import type {NextRequest} from "next/server";

async function proxy(req:NextRequest) {
  const path = req.nextUrl.pathname.slice(4);
  if (!(req.method==="GET" && ["/mystery","/mystery/practice","/players","/games","/me","/admin","/auth/google","/auth/google/callback"].includes(path)) &&
      !(req.method==="POST" && ["/chase","/mystery","/auth/login","/auth/register","/auth/logout","/profile","/sync","/feedback","/admin"].includes(path))) {
    return new Response(null,{status:404});
  }
  const origin=process.env.API_ORIGIN || "http://127.0.0.1:4011";
  const headers=new Headers();
  if(process.env.TRUST_INGRESS==="true"&&req.headers.has("x-real-ip"))
    headers.set("x-forwarded-for",req.headers.get("x-real-ip")!);
  if(path==="/games")headers.set("if-none-match",req.headers.get("if-none-match")||"");
  else headers.set("cookie",req.headers.get("cookie")||"");
  if(req.method==="POST"){
    if(req.headers.get("content-type")?.split(";")[0]!=="application/json")return new Response(null,{status:415});
    headers.set("content-type","application/json");
    if(req.headers.has("origin"))headers.set("origin",req.headers.get("origin")!);
  }
  try {
    const upstream=await fetch(origin+path+req.nextUrl.search,{
      method:req.method,
      headers,redirect:"manual",
      body:req.method==="POST"?await req.text():undefined,
      signal:AbortSignal.timeout(8000),
      cache:"no-store"
    });
    const out=new Headers({"content-type":"application/json","cache-control":"private, no-store"});
    for(const key of ["retry-after","x-ratelimit-limit","x-ratelimit-remaining","x-ratelimit-reset"]){
      if(upstream.headers.has(key))out.set(key,upstream.headers.get(key)!);
    }
    for(const value of upstream.headers.getSetCookie())out.append("set-cookie",value);
    if(upstream.headers.has("location"))out.set("location",upstream.headers.get("location")!);
    if(path==="/games"&&upstream.headers.has("etag")){
      out.set("cache-control","public, no-cache");out.set("etag",upstream.headers.get("etag")!);
    }
    return new Response(upstream.body,{status:upstream.status,headers:out});
  } catch {
    return Response.json({error:"API unavailable"},{status:503});
  }
}
export {proxy as GET,proxy as POST};
