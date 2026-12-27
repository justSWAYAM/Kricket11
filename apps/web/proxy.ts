import {NextResponse,type NextRequest} from "next/server";

export function proxy(request:NextRequest){
  if(process.env.NODE_ENV!=="production")return NextResponse.next();
  const nonce=Buffer.from(crypto.randomUUID()).toString("base64");
  const socket=new URL(process.env.WEB_ORIGIN||"http://localhost:3011");
  socket.protocol=socket.protocol==="https:"?"wss:":"ws:";
  const policy=[
    "default-src 'self'",`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'","img-src 'self' data: blob:","worker-src 'self' blob:",
    `connect-src 'self' ${socket.origin}`,"object-src 'none'","base-uri 'none'",
    "frame-ancestors 'none'","form-action 'self'"
  ].join("; ");
  const headers=new Headers(request.headers);
  headers.set("x-nonce",nonce);
  headers.set("content-security-policy",policy);
  const response=NextResponse.next({request:{headers}});
  response.headers.set("content-security-policy",policy);
  response.headers.set("cache-control","private, no-store");
  return response;
}
export const config={matcher:["/","/cricket-grid","/top-10","/higher-or-lower","/chase-master","/daily-challenge","/mystery-player","/ipl-player-stats"]};
