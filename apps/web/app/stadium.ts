import * as T from "three";
import {TEAMS,NATIONALITIES} from "@cricket/game-engine";


const tau=Math.PI*2;
function texture(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;paint(canvas.getContext("2d")!);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=4;
  return map;
}
function sceneBuilder(scene:T.Scene,el:HTMLCanvasElement,crease=false){
  let seed=271;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const mat=(color:number,map?:T.Texture)=>new T.MeshBasicMaterial({color,map:map??null,side:T.DoubleSide});
  const cube=new T.BoxGeometry();
  function mesh(geo:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
    const obj=new T.Mesh(geo,m);obj.position.set(x,y,z);scene.add(obj);return obj;
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
    const obj=mesh(cube,m,x,y,z);obj.scale.set(w,h,d);return obj;
  }
  function ring(r:number,top:number,y:number,h:number,m:T.Material){
    const gap=y<5?.04:0;
    mesh(new T.CylinderGeometry(top,r,h,160,1,true,gap,tau-2*gap),m,0,y+h/2);
  }
  function outfield(){
    const grass=texture(2048,2048,c=>{
      for(let i=0;i<32;i++){
        c.fillStyle=i%2?"#548653":"#437749";c.fillRect(0,i*64,2048,64);
      }
      c.translate(1024,1024);
      c.fillStyle="#a9ac71";c.fillRect(-85,-157,170,314);
      c.fillStyle="#cab48b";c.fillRect(-20,-154,40,308);
      for(let i=0;i<(crease?52000:420000);i++){
        c.fillStyle=rand()<.5?"#09152327":"#fff6c329";
        c.fillRect(rand()*2048-1024,rand()*2048-1024,1+rand()*4,2);
      }
      const shade=c.createRadialGradient(0,0,100,0,0,1000);
      shade.addColorStop(0,"#edecaa15");shade.addColorStop(1,"#0014279a");
      c.fillStyle=shade;c.fillRect(-1024,-1024,2048,2048);
      c.strokeStyle="#fffde5";c.lineWidth=2;
      for(const sign of [-1,1]){
        c.strokeRect(-18,sign*128,36,sign*24);c.fillStyle="white";c.fillRect(-30,sign*118,60,2);
      }
      c.beginPath();c.arc(0,0,934,0,tau);c.stroke();
      c.setLineDash([5,10]);c.beginPath();c.roundRect(-369,-501,738,1002,369);c.stroke();
    });
    mesh(new T.PlaneGeometry(152,152),mat(0xffffff,grass)).rotation.x=-Math.PI/2;
    const wood=mat(0xffe3b1);
    for(const z of [-10,10]){
      for(const x of [-.11,0,.11])box(x,.37,z,.045,.74,.045,wood);
      box(0,.75,z,.26,.035,.04,wood);
    }
  }
  function stands(){
    const fans=texture(4096,512,c=>{
      c.fillStyle="#141b31";c.fillRect(0,0,4096,512);
      const colors=["#e09559","#e6deda","#4e6593","#afb4ba","#714245","#213368","#f4c674","#368bab"];
      for(let row=0;row<32;row++)for(let i=0;i<512;i++){
        const x=i*8+rand()*4,y=row*16+rand()*6;
        if(i%64<3){c.fillStyle="#606377";c.fillRect(i*8,row*16,8,3);continue}
        c.globalAlpha=.26+rand()*.74;
        c.fillStyle=colors[Math.floor(rand()*colors.length)];c.fillRect(x,y+4,7,10);
        c.fillStyle=rand()>.96?"white":"#281b28";c.fillRect(x+1,y,4,5);
      }
      c.globalAlpha=1;
      const shadow=c.createLinearGradient(0,0,0,512);
      shadow.addColorStop(0,"#080c22bb");shadow.addColorStop(1,"#11153311");
      c.fillStyle=shadow;c.fillRect(0,0,4096,512);
    });
    fans.repeat.x=5;
    const ribbon=texture(2048,64,c=>{
      c.fillStyle="#191c1b";c.fillRect(0,0,2048,64);
      c.font="bold 40px Georgia";c.textAlign="center";
      for(let i=0;i<8;i++){
        if(i%2){c.fillStyle="#78e5bb";c.fillRect(i*256,0,256,64)}
        c.fillStyle=i%2?"#101212":"#f6f8f7";c.fillText("Cricket11",128+i*256,46);
      }
    });ribbon.repeat.x=-8;
    const suites=texture(2048,64,c=>{
      for(let x=0;x<2048;x+=24){
        c.fillStyle=rand()>.24?"#ffcc91":"#41445b";c.fillRect(x,4,21,48);
        c.fillStyle="#272238aa";c.fillRect(x,19,21,33);
      }
    });suites.repeat.x=10;
    const fascia=mat(0xb3acbf,ribbon),seats=mat(0xffffff,fans),steel=mat(0x23283e),light=mat(0xffeccb);
    ring(72,72,0,1.3,fascia);
    for(let i=0;i<2;i++){
      const r=74+12*i,y=1+i*12;
      ring(r,r+14,y,8,seats);
      ring(r+14,r+14,y+8,3.9,mat(0xffffff,suites));
      ring(r+9,r+9,y+10.4,1.6,fascia);
      ring(r+14,r+9,y+10,.4,steel);
      ring(r+9,r+9,y+10.25,.12,light);
    }
    ring(104,84,24,4,mat(0x525267));
    ring(84,84,28,.24,light);
    const ribs=new T.InstancedMesh(cube,steel,120);
    const obj=new T.Object3D();
    for(let j=0;j<120;j++){
      const a=j*tau/120;
      obj.position.set(Math.sin(a)*94,25.7,Math.cos(a)*94);
      obj.rotation.set(.19,a,0,"YXZ");obj.scale.set(.36,.65,21);obj.updateMatrix();ribs.setMatrixAt(j,obj.matrix);
    }
    scene.add(ribs);
    const board=texture(1024,320,c=>{
      c.fillStyle="#101a31";c.fillRect(0,0,1024,320);
      c.fillStyle="#78e5bb";c.fillRect(0,0,1024,8);
      c.textAlign="center";c.font="bold 45px sans-serif";
      c.fillText("INDIA     •     20 OVERS",512,77);
      c.fillStyle="#fff8df";c.font="bold 148px monospace";c.fillText("186 / 4",512,223);
      c.fillStyle="#cddafa";c.font="36px monospace";c.fillText("RUN RATE   9.30",512,287);
    });
    mesh(new T.PlaneGeometry(17,5.4),mat(0xffffff,board),0,5.6,-76);
    for(let i=0;i<60;i++){
      const a=tau*i/60;
      const x=Math.sin(a),z=Math.cos(a);
      const cable=box(94*x,30,94*z,.095,.095,22,steel);
      cable.rotation.set(-.19,a,0,"YXZ");
      box(104*x,28,104*z,.26,8,.26,steel);
    }
  }
  function towers(){
    const panel=texture(512,256,c=>{
      c.fillStyle="#54637c";c.fillRect(0,0,512,256);
      for(let i=0;i<16;i++)for(let j=0;j<8;j++){
        c.fillStyle=rand()<.12?"#bdccf9":"white";c.beginPath();c.arc(16+i*32,16+j*32,14,0,tau);c.fill();
      }
    });
    const glow=texture(512,512,c=>{
      const g=c.createRadialGradient(256,256,0,256,256,256);
      for(const [p,v] of [[0,1],[.13,.68],[.25,.27],[.5,.08],[1,0]])g.addColorStop(p,`rgba(175,211,255,${v})`);
      c.fillStyle=g;c.fillRect(0,0,512,512);
    });
    const halo=new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false});
    const pole=mat(0x383c55),bulbs=mat(0xffffff,panel);
    const spread=Math.min(.86,Math.max(.3,el.clientWidth/el.clientHeight*.72));
    for(const a of [.86,-.86,Math.PI-spread,Math.PI+spread,Math.PI/2,-Math.PI/2]){
      const x=Math.sin(a)*95,z=Math.cos(a)*95;
      for(const dx of [-1,1])box(x*1.02+dx,34,z*1.02,.65,20,1,pole);
      const bank=mesh(new T.PlaneGeometry(19,9),bulbs,x,46,z);bank.lookAt(0,0,0);
      const sprite=new T.Sprite(halo);sprite.position.set(x*.96,45,z*.96);sprite.scale.set(85,65,1);scene.add(sprite);
    }
    const dots=[];
    for(let i=0;i<1900;i++){
      const a=rand()*tau,h=rand()*8,k=rand()<.5?0:12,r=73+k+h*1.75;
      dots.push(r*Math.sin(a),h+k+1.4,r*Math.cos(a));
    }
    const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(dots,3));
    scene.add(new T.Points(geo,new T.PointsMaterial({size:.28,color:0xfff4db})));
  }
  function tunnel(){
    const wall=mat(0x161918),strip=mat(0x78e5bb);
    for(const side of [-1,1]){
      box(3*side,2.5,81,.4,5,20,wall);
      for(let j=0;j<7;j++)box(2.77*side,2.4,72+j*3,.07,4.8,.08,strip);
    }
    box(0,5,81,6,.3,20,wall);
    box(0,0,81,6,.02,20,mat(0x303245));
  }
  outfield();stands();towers();tunnel();
  const groups=new Map<T.Material,T.Mesh[]>();
  for(const obj of scene.children){
    if(!(obj instanceof T.Mesh)||obj.geometry!==cube||obj instanceof T.InstancedMesh)continue;
    if(!groups.has(obj.material))groups.set(obj.material,[]);
    groups.get(obj.material)!.push(obj);
  }
  for(const [material,parts] of groups){
    const batch=new T.InstancedMesh(cube,material,parts.length);
    parts.forEach((part,i)=>{part.updateMatrix();batch.setMatrixAt(i,part.matrix);scene.remove(part)});
    scene.add(batch);
  }
}

// One scrolling texture wraps around the mid-tier fascia. The original
// seating remains behind it until the badges have decoded.
function teamFascia(scene:T.Scene,refresh:()=>void){
  const material=new T.MeshBasicMaterial({side:T.BackSide,color:0xdcebe5});
  const strip=new T.Mesh(new T.CylinderGeometry(82,82,5.4,160,1,true),material);
  strip.position.y=11.5;
  strip.visible=false;
  scene.add(strip);
  const teams=[...TEAMS.slice(0,10),...NATIONALITIES];
  let live=true;
  async function load(){
    const images=await Promise.all(teams.map(async({code})=>{
      const img=new Image();
      img.src=`/badges/${code}.webp`;
      await img.decode();
      return img;
    }));
    if(!live)return;
    const map=texture(4096,96,c=>{
      const w=4096/teams.length;
      c.fillStyle="#0a1414";c.fillRect(0,0,4096,96);
      c.fillStyle="#78e5bb";c.fillRect(0,0,4096,3);c.fillRect(0,93,4096,3);
      images.forEach((img,i)=>{
        const x=i*w,code=teams[i].code;
        const scale=Math.min(104/img.width,76/img.height);
        c.save();
        c.translate(x+w/2,48);
        // Compensate for the cylinder's circumference-to-height ratio.
        c.scale(.43,1);
        c.font="bold 44px sans-serif";
        const left=-(img.width*scale+c.measureText(code).width+18)/2;
        if(code==="NZ"||code==="ENG")c.filter="brightness(0) invert(1)";
        c.drawImage(img,left,-img.height*scale/2,img.width*scale,img.height*scale);
        c.filter="none";c.fillStyle="#f6f8f7";
        c.fillText(code,left+img.width*scale+18,16);
        c.fillStyle="#78e5bb";c.fillRect(-w/.86,-3,6,6);
        c.restore();
      });
      c.fillStyle="#0002";
      for(let y=4;y<93;y+=4)c.fillRect(0,y,4096,1);
    });
    map.repeat.x=-1;
    material.map=map;material.needsUpdate=true;strip.visible=true;refresh();
  }
  void load().catch(()=>{/* Original fascia remains visible. */});
  return {
    update(angle:number){
      if(material.map)material.map.offset.x=.5+(angle+.5)/teams.length;
    },
    dispose(){live=false}
  };
}

export function enterGround(el:HTMLCanvasElement,ready:()=>void,crease=false){
  const renderer=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(59,1,.1,400);
  scene.fog=new T.FogExp2(0x647875,.0033);
  sceneBuilder(scene,el,crease);
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let start=0,frame=0,pan=0,target=0,entered=false;
  const fascia=new URLSearchParams(location.search).get("stands")==="off"?null:teamFascia(scene,request);
  let last=0,tick=0,angle=0,progress=0;
  function draw(now:number){
    if(!start)start=now;
    const intro=crease||entered||reduce.matches?1:Math.min(1,(now-start)/2400+progress*2);
    const ease=1-(1-intro)**3;
    const p=reduce.matches?0:progress;
    const moving=!crease&&!!fascia&&intro===1&&!reduce.matches&&progress<.8;
    const dt=Math.max(0,Math.min(80,now-last));
    if(moving)angle+=dt*.00018;
    last=now;
    fascia?.update(angle);
    pan+=(target-pan)*(1-Math.exp(-dt*.005));
    camera.position.set(Math.sin(p*1.9)*40+pan*(1-p),1.7+ease*2+p*p*54,87-60*ease-p*35);
    camera.lookAt(0,1.7+ease*10*(1-p),-10*(1-p));
    if(crease){camera.position.set(0,2,0);camera.lookAt(25,6,0)}
    renderer.render(scene,camera);
    if(intro===1&&!entered){entered=true;ready()}
    if(intro<1||Math.abs(target-pan)>.01)request();
    else if(moving)tick=window.setTimeout(request,32);
  }
  function request(){clearTimeout(tick);if(!frame)frame=requestAnimationFrame(t=>{frame=0;draw(t)})}
  function move(e:PointerEvent){if(progress<1&&!reduce.matches&&e.pointerType==="mouse"){target=3*(e.clientX/innerWidth-.5);request()}}
  function resize(){
    camera.aspect=el.clientWidth/el.clientHeight;
    camera.fov=camera.aspect<.8?72:59;camera.updateProjectionMatrix();
    const ratio=Math.min(devicePixelRatio,1.55,Math.sqrt(2300000/(el.clientWidth*el.clientHeight)));
    renderer.setDrawingBufferSize(el.clientWidth,el.clientHeight,ratio);request();
  }
  const size=new ResizeObserver(resize);size.observe(el);
  if(!crease)window.addEventListener("pointermove",move);
  reduce.addEventListener("change",request);
  return {
    travel(next:number){
      if(next===progress)return;
      progress=next;
      if(reduce.matches)return;
      clearTimeout(tick);cancelAnimationFrame(frame);frame=0;
      draw(performance.now());
    },
    dispose(){
      size.disconnect();window.removeEventListener("pointermove",move);reduce.removeEventListener("change",request);
      clearTimeout(tick);cancelAnimationFrame(frame);fascia?.dispose();
      scene.traverse(obj=>{
        if(obj instanceof T.Mesh||obj instanceof T.Points||obj instanceof T.Sprite){
          obj.geometry.dispose();obj.material.map?.dispose();obj.material.dispose();
          if(obj instanceof T.InstancedMesh)obj.dispose();
        }
      });renderer.dispose();
      if(crease&&!el.isConnected)renderer.forceContextLoss();
    }
  };
}
