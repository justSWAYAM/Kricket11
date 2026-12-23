import type {FastifyInstance} from "fastify";
import {collectDefaultMetrics,Histogram,Registry} from "prom-client";

export function metrics(api:FastifyInstance){
  const registry=new Registry();
  collectDefaultMetrics({register:registry});
  const requests=new Histogram({
    name:"cricket_http_seconds",help:"API response duration, by registered route",
    labelNames:["route","method","status"],registers:[registry],
    buckets:[.01,.05,.1,.25,.5,1,3,8]
  });
  api.addHook("onResponse",async(req,reply)=>{
    const route=req.routeOptions.url;
    if(!route||route==="/metrics"||route==="/health")return;
    requests.observe({route,method:req.method,status:reply.statusCode},reply.elapsedTime/1000);
  });
  api.get("/metrics",async(_,reply)=>{
    reply.type(registry.contentType);
    return registry.metrics();
  });
  return registry;
}
