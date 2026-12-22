import {Client,type Pool} from "pg";
import type {FastifyBaseLogger} from "fastify";

// Lossy wakeups only. Notifications are visible to every DB user, so send
// public room IDs only. Never put NOTIFY in the room mutation transaction.
export function roomSignals(connectionString:string,db:Pool,log:FastifyBaseLogger,
  changed:(id:string)=>void,reconcile:()=>void){
  const outgoing=new Set<string>();
  let listener:Client|undefined,retry:NodeJS.Timeout|undefined;
  let stopped=false,connected=false,flushing=false,attempts=0;

  async function listen(){
    const client=new Client({connectionString,application_name:"grid-listener",
      connectionTimeoutMillis:3000,keepAlive:true,keepAliveInitialDelayMillis:10000});
    listener=client;
    function disconnected(err?:Error){
      if(stopped||listener!==client)return;
      connected=false;
      listener=undefined;
      void client.end().catch(()=>{});
      const delay=Math.min(15000,500*2**attempts++)+Math.random()*500;
      log.warn({err,delay},"Grid listener offline; using reconciliation");
      retry=setTimeout(listen,delay);
    }
    client.on("error",disconnected);
    client.on("end",()=>disconnected());
    client.on("notification",({payload})=>{
      if(payload)for(const id of payload.split(","))changed(id);
    });
    try{
      await client.connect();
      await client.query("LISTEN grid_changed");
      if(stopped||listener!==client)return;
      connected=true;
      attempts=0;
      reconcile();
    }catch(err){disconnected(err as Error)}
  }
  void listen();

  const timer=setInterval(async()=>{
    if(flushing||!outgoing.size)return;
    // 500 ten-character codes plus separators fit PostgreSQL's 8KB limit.
    const batch=Array.from(outgoing).slice(0,500);
    for(const id of batch)outgoing.delete(id);
    flushing=true;
    try{await db.query("SELECT pg_notify('grid_changed',$1)",[batch.join(",")])}
    catch(err){log.warn({err},"Grid wakeup missed; snapshots will reconcile")}
    finally{flushing=false}
  },20);
  return {
    notify(id:string){
      changed(id);
      if(outgoing.size<5000)outgoing.add(id);
    },
    online:()=>connected,
    async close(){
      stopped=true;
      clearInterval(timer);
      clearTimeout(retry);
      await listener?.end();
    }
  };
}
