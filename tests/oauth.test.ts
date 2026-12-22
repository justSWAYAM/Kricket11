import {test} from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import {OAuth2Client} from "google-auth-library";

test("Google callback checks state, PKCE, nonce and verified email before starting a session",async t=>{
  process.env.WEB_ORIGIN="http://localhost:3011";
  process.env.GOOGLE_CLIENT_ID="test-client";
  process.env.GOOGLE_CLIENT_SECRET="test-secret";
  const {accounts}=await import("../apps/api/src/accounts.ts");
  const api=Fastify();
  await api.register(cookie);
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
