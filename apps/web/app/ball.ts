import * as T from "three";

// Object-space grain and fluted leather panels. Lighting stays fixed as the ball spins.
const leather=`
varying vec3 point;
varying vec3 face;
uniform sampler2D grain;
uniform sampler2D crest;
float shine(vec3 N, vec3 L,float power){
  return pow(max(0.,dot(N,normalize(L+vec3(0,0,1)))),power);
}
void main(){
  vec3 p=normalize(point);
  vec3 n=normalize(face);
  vec3 w=pow(abs(p),vec3(5.));
  w/=w.x+w.y+w.z;
  vec3 s=p*0.84;
  float g=dot(w,vec3(texture2D(grain,s.zy).r,texture2D(grain,s.zx).r,texture2D(grain,s.xy).r))-.5;
  float y=abs(p.y);
  float valley=1.-smoothstep(.001,.009,abs(y-.15));
  float rib=cos((y-.034)*171.);
  float edge=1.-smoothstep(.104,.144,y);
  float cut=1.-smoothstep(.001,.008,min(abs(p.z),abs(p.x)+step(0.,p.z)));
  float seam=1.-smoothstep(.007,.026,y);
  float height=g*.003+edge*rib*.0015-.002*valley-.003*cut;
  vec3 dx=dFdx(n),dy=dFdy(n);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  vec3 N=normalize(n*max(abs(det),.00000001)-sign(det)*(dFdx(height)*a+dFdy(height)*b));
  vec3 key=normalize(vec3(-.72,.91,.61)),back=normalize(vec3(1.,.63,-.28));
  float l=max(0.,dot(N,key));
  float r=max(0.,dot(N,back));
  float rim=pow(1.-max(0.,n.z),2.5);
  vec3 red=vec3(.24,.006,.022)+vec3(.61,.038,.04)*l+vec3(.36,.032,.012)*r;
  red+=vec3(.11,.005,.006)*n.y;
  red*=1.+g*.55;
  red*=1.-valley*.4-cut*.49-seam*.69-edge*(.26-.12*rib);
  float gloss=shine(N,key,24.)*.18+shine(N,key,112.)*.48+shine(N,back,26.)*.46;
  gloss+=.37*shine(N,normalize(vec3(-1.,-.21,-.5)),26.);
  vec2 uv=(p.xy-vec2(.0,-.49))*vec2(1.38,1.62)+.5;
  float ink=texture2D(crest,uv).a*step(0.,p.z);
  vec3 gold=vec3(1.,.8,.43)*(.72+.36*l+g);
  vec3 c=mix(red,gold,ink);
  c+=gloss*(1.-edge*.83)*vec3(.95,.89,.83);
  c+=rim*(.24+.9*r+.33*l)*vec3(.95,.98,1.);
  c+=vec3(.34,.018,.003)*pow(max(0.,-n.y),7.);
  gl_FragColor=vec4(c,1.);
}`;

function stamp(){
  const canvas=new OffscreenCanvas(512,512);
  const ink=canvas.getContext("2d")!;
  ink.fillStyle=ink.strokeStyle="white";ink.textAlign="center";
  ink.lineWidth=5;
  ink.font="italic bold 156px Georgia";ink.fillText("XI",248,312);
  ink.font="44px Georgia";ink.fillText("✦",256,173);
  for(const dir of [-1,1]){
    ink.save();ink.translate(256,253);ink.scale(dir,1);
    ink.beginPath();ink.arc(0,0,153,-.83,1.63);ink.stroke();
    for(let i=0;i<12;i++){
      ink.save();ink.rotate(-.8+i*.2);
      for(const side of [-1,1]){
        ink.beginPath();ink.ellipse(153+side*12,-12,6,20,side*.72,0,Math.PI*2);ink.fill();
      }
      ink.restore();
    }
    ink.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.onUpdate=()=>{canvas.width=canvas.height=1};
  return map;
}

export type BallView={yaw:number;tilt:number;hits:number;size:number;visible:boolean;reduced:boolean};
export async function mountBall(canvas:OffscreenCanvas){
  const response=await fetch("/grain.webp");
  const bitmap=await createImageBitmap(await response.blob(),{imageOrientation:"flipY"});
  const grain=new T.Texture(bitmap);grain.needsUpdate=true;
  grain.onUpdate=()=>bitmap.close();
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  canvas.addEventListener("webglcontextlost",()=>self.postMessage("still"));
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const camera=new T.OrthographicCamera(-1.17,1.17,1.17,-1.17,.1,12);
  camera.position.z=5;
  const scene=new T.Scene(),ball=new T.Group(),crest=stamp();
  scene.add(ball);
  const surface=new T.ShaderMaterial({
    uniforms:{grain:{value:grain},crest:{value:crest}},
    vertexShader:`varying vec3 point;varying vec3 face;
      void main(){point=position;face=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:leather
  });
  ball.add(new T.Mesh(new T.SphereGeometry(1,64,48),surface));
  const thread=new T.MeshStandardMaterial({color:0xffebce,roughness:.8});
  const cord=new T.MeshStandardMaterial({color:0x730b10,roughness:.6});
  const seams=new T.InstancedMesh(new T.CapsuleGeometry(.0097,.032,1,5),thread,6*104);
  const stitch=new T.Object3D(),up=new T.Vector3(0,1,0);
  let index=0;
  for(const sign of [-1,1]){
    for(const y of [.014,.131]){
      const ridge=new T.Mesh(new T.TorusGeometry(Math.sqrt(1-y*y),.009,8,200),cord);
      ridge.rotation.x=Math.PI/2;ridge.position.y=sign*y;ball.add(ridge);
    }
    for(let row=0;row<3;row++){
      const y=sign*(.041+.032*row);
      for(let i=0;i<104;i++){
        const angle=(i+.12*row)*Math.PI*2/104;
        const radius=Math.sqrt(1-y*y)+.006;
        stitch.position.set(Math.cos(angle)*radius,y,Math.sin(angle)*radius);
        stitch.quaternion.setFromUnitVectors(up,new T.Vector3(-Math.sin(angle),sign*.21,Math.cos(angle)).normalize());
        stitch.updateMatrix();seams.setMatrixAt(index++,stitch.matrix);
      }
    }
  }
  ball.add(seams);
  const key=new T.DirectionalLight(0xfff5e1,3.3),edge=new T.DirectionalLight(0xddeeff,2.6);
  key.position.set(-3,4,2);edge.position.set(4,2,-1);
  scene.add(key,edge,new T.HemisphereLight(0xfff4ed,0x723b31,1.25));
  // Short-lived flecks from the impact point. One instanced draw, only on hits.
  const debris=new T.InstancedMesh(new T.PlaneGeometry(.007,.033),
    new T.MeshBasicMaterial({color:0xffcf8c,transparent:true,side:T.DoubleSide,depthWrite:false}),58);
  debris.frustumCulled=false;
  scene.add(debris);
  const chips=Array.from({length:debris.count},()=>({
    angle:Math.random()*Math.PI*2,speed:.5+Math.random()*.7,scale:Math.random()+.4
  }));
  const chip=new T.Object3D();
  await renderer.compileAsync(scene,camera);
  let motion:BallView;
  let frame=0,time=0,prev=0,yaw=0,tilt=0,power=0,hits=0,ready=false;
  const render=(now:number)=>{
    frame=0;
    if(!motion.visible)return;
    if(canvas.width!==motion.size)renderer.setSize(motion.size,motion.size,false);
    const dt=Math.min(.05,(now-prev)/1000);
    if(now-prev<32&&!power&&!motion.reduced&&Math.abs(motion.yaw-yaw)+Math.abs(motion.tilt-tilt)<.01){frame=requestAnimationFrame(render);return}
    prev=now;
    if(!motion.reduced)time+=dt;
    const ease=motion.reduced?1:1-Math.exp(-dt*13);
    yaw+=(motion.yaw-yaw)*ease;tilt+=(motion.tilt-tilt)*ease;
    power=Math.max(0,power-dt*1.7);
    const hit=motion.reduced?0:Math.sin(power*Math.PI);
    ball.rotation.set(-.23+.09*Math.sin(time*.51)+tilt+.38*Math.sin(yaw),.15*Math.sin(time*.4)+yaw,
      .82+.055*Math.cos(time*.36)+hit*.11,"ZXY");
    ball.position.y=.025*Math.sin(time*1.07)+hit*.057;
    ball.scale.setScalar(1-hit*.08);
    debris.visible=hit>0;
    if(debris.visible){
      debris.material.opacity=power*.86;
      chips.forEach(({angle,speed,scale},i)=>{
        const distance=.35+(1-power**3)*speed;
        chip.rotation.z=angle-Math.PI/2;
        chip.position.set(Math.cos(angle)*distance,Math.sin(angle)*distance-.16*(1-power)**2,1.2);
        chip.scale.setScalar(scale*hit);
        chip.updateMatrix();debris.setMatrixAt(i,chip.matrix);
      });
      debris.instanceMatrix.needsUpdate=true;
    }
    renderer.render(scene,camera);
    if(!ready){ready=true;self.postMessage("ball")}
    if(!motion.reduced)frame=requestAnimationFrame(render);
  };
  return (next:BallView)=>{
    motion=next;
    if(next.hits!==hits){hits=next.hits;power=1}
    if(next.visible&&!frame)frame=requestAnimationFrame(render);
  };
}
