import {openCabinet,type CabinetFrame} from "./cabinet";

let update:ReturnType<typeof openCabinet>|undefined;
let ready=false;
self.onmessage=({data}:MessageEvent<CabinetFrame&{canvas?:OffscreenCanvas}>)=>{
  try{
    if(data.canvas)update=openCabinet(data.canvas);
    update?.(data);
    if(!ready&&data.visible&&data.width&&data.height){
      ready=true;
      self.postMessage("ready");
    }
  }catch{
    self.postMessage("fallback");
  }
};
