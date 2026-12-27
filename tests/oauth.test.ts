import {test} from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import {OAuth2Client} from "google-auth-library";

process.env.WEB_ORIGIN="http://localhost:3011";
process.env.GOOGLE_CLIENT_ID="test-client";
process.env.GOOGLE_CLIENT_SECRET="test-secret";

test("account limits reject excess work before the database and keep separate budgets",async t=>{
  const {accounts}=await import("../apps/api/src/accounts.ts");
  const api=Fastify();
  await api.register(cookie);
  await api.register(rateLimit,{global:false});
  t.after(()=>api.close());
  let lookups=0;
  accounts(api,{account:{findUnique:async()=>{lookups++;return null}}} as unknown as Parameters<typeof accounts>[1]);
  const post=(path:string,payload:object)=>api.inject({method:"POST",url:"/auth/"+path,payload});
  for(let i=0;i<5;i++)assert.equal((await post("register",{})).statusCode,400);
  const limited=await post("register",{});
  assert.equal(limited.statusCode,429);
  assert.ok(Number(limited.headers["retry-after"])>0);
  const login=(username:string)=>post("login",{username,password:"fixture_only"});
  for(let i=0;i<10;i++)assert.equal((await login("fixture")).statusCode,401);
  assert.equal((await login(" FIXTURE ")).statusCode,429);
  assert.equal(lookups,10);
  assert.equal((await login("different_fixture")).statusCode,401);
  assert.equal((await post("forgot-password",{})).statusCode,404);
});

test("Google callback checks state, PKCE, nonce and verified email before starting a session",async t=>{
  const {accounts}=await import("../apps/api/src/accounts.ts");
  const api=Fastify();
  await api.register(cookie);
  await api.register(rateLimit,{global:false});
  t.after(()=>api.close());
  let sessions=0;
  accounts(api,{
    account:{upsert:async ({where})=>{
      assert.equal(where.googleId,"google-subject");
      return {id:"test"};
    }},
    session:{deleteMany:async()=>{},create:async()=>{sessions++}}
  });
  const start=await api.inject("/auth/google");
  const url=new URL(start.headers.location!);
  assert.equal(url.searchParams.get("redirect_uri"),"http://localhost:3011/api/auth/google/callback");
  assert.equal(url.searchParams.get("code_challenge_method"),"S256");
  const state=url.searchParams.get("state")!;
  const nonce=url.searchParams.get("nonce")!;
  const cookies={oauth:start.cookies[0].value};
  const callback=(state:string)=>api.inject({method:"GET",url:"/auth/google/callback",cookies,query:{code:"test",state}});
  const token=t.mock.method(OAuth2Client.prototype,"getToken",async ({codeVerifier})=>{
    assert.ok(codeVerifier);
    return {tokens:{id_token:"mock"}};
  });
  let claims={sub:"google-subject",nonce:"wrong",email_verified:true,email:"player@example.org"};
  t.mock.method(OAuth2Client.prototype,"verifyIdToken",async ({audience})=>{
    assert.equal(audience,"test-client");
    return {getPayload:()=>claims};
  });
  await callback("wrong");
  assert.equal(token.mock.callCount(),0);
  await callback(state);
  claims={...claims,nonce,email_verified:false};
  await callback(state);
  assert.equal(sessions,0);
  claims.email_verified=true;
  const success=await callback(state);
  assert.equal(success.headers.location,"http://localhost:3011/?login=success");
  assert.equal(sessions,1);
  assert.ok(success.cookies.some(c=>c.name==="session"&&c.httpOnly));
});
