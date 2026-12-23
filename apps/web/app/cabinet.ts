import * as T from "three";
import {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

export type CabinetState={selected:number;earned:boolean[]};
export type CabinetFrame=CabinetState&{width:number;height:number;visible:boolean;reduced:boolean;turn:number};

function paint(draw:(ctx:OffscreenCanvasRenderingContext2D)=>void){
  const c=new OffscreenCanvas(512,512);
  draw(c.getContext("2d")!);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}

function buildRoom(scene:T.Scene){
  const finish=(color:number,metalness=0,roughness=.5)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const brass=finish(0xffcf70,.93,.2),nickel=finish(0x95afaf,.82,.27);
  const leather=finish(0x111b19),mint=finish(0x62eebb),willow=finish(0xd6ab77);
  const lamp=new T.MeshBasicMaterial({color:0xffedc5});
  const oak=new T.MeshStandardMaterial({roughness:.68,map:paint(c=>{
    c.fillStyle="#3b2115";c.fillRect(0,0,512,512);
    for(let i=0;i<1500;i++){
      const x=Math.random()*512;
      c.fillStyle=i%2?"#1609011a":"#dd915b11";
      c.fillRect(x,Math.random()*512,Math.random()*3,Math.random()*512);
    }
  })});
  const backing=new T.MeshBasicMaterial({map:paint(c=>{
    const g=c.createRadialGradient(256,0,3,256,180,402);
    g.addColorStop(0,"#547d6b");g.addColorStop(.5,"#152923");g.addColorStop(1,"#030605");
    c.fillStyle=g;c.fillRect(0,0,512,512);
    for(let i=0;i<512;i+=9){c.fillStyle="#0003";c.fillRect(i,0,3,512)}
    const edges=c.createLinearGradient(0,0,512,0);
    edges.addColorStop(0,"#000b");edges.addColorStop(.16,"#0000");edges.addColorStop(.84,"#0000");edges.addColorStop(1,"#000b");
    c.fillStyle=edges;c.fillRect(0,0,512,512);
  })});
  function mesh(parent:T.Object3D,shape:T.BufferGeometry,material:T.Material,x=0,y=0,z=0){
    const o=new T.Mesh(shape,material);parent.add(o);o.position.set(x,y,z);return o;
  }
  function box(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0){
    return mesh(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z);
  }
  function band(p:T.Object3D,m:T.Material,y:number,r:number,t=.023){
    const o=mesh(p,new T.TorusGeometry(r,t,8,48),m,0,y);
    o.rotation.x=Math.PI/2;return o;
  }
  function tube(p:T.Object3D,m:T.Material,points:number[][],r:number){
    const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
    return mesh(p,new T.TubeGeometry(path,32,r,8),m);
  }
  function bat(p:T.Object3D,m:T.Material,x:number,y:number,z:number,angle:number){
    const b=new T.Group();p.add(b);b.position.set(x,y,z);b.rotation.z=angle;
    box(b,m,0,-.19,0,.32,1.43,.13,.06);
    box(b,leather,0,.12,.067,.26,.42,.014,.01);
    for(const h of [.1,.19])box(b,mint,0,h,.08,.21,.035,.012).rotation.z=.22;
    mesh(b,new T.CylinderGeometry(.054,.06,.86,16),leather,0,.85);
    for(const h of [1.18,1.24,.57])band(b,mint,h,.053,.012);
    return b;
  }
  function jersey(x:number,number:string,color:string){
    const map=paint(c=>{
      c.beginPath();
      for(const [u,v] of [[189,4],[94,37],[0,164],[93,228],[138,167],[130,504],[382,504],[374,167],[419,228],[512,164],[418,37],[323,4]])
        c.lineTo(u,v);
      c.closePath();c.clip();c.fillStyle=color;c.fillRect(0,0,512,512);
      c.strokeStyle="#acf1cf";c.lineWidth=11;
      c.beginPath();c.ellipse(256,-2,65,36,0,0,Math.PI);c.stroke();
      for(const s of [-1,1]){
        c.save();c.translate(256+s*201,178);c.rotate(-s*.62);
        c.fillStyle="#88dfbf";c.fillRect(-58,-13,116,8);c.fillRect(-58,2,116,3);c.restore();
      }
      c.fillStyle="#eef7ea";c.textAlign="center";c.font="bold 29px Arial";c.fillText("CRICKET",256,128);
      c.font="bold 159px Arial";c.fillText(number,256,291);
      for(let i=0;i<512;i++){
        c.fillStyle=`rgba(0,0,0,${.12+.09*Math.sin(i*.068)+.025*Math.sin(i*.32)})`;c.fillRect(i,0,1,512);
      }
    });
    const geo=new T.PlaneGeometry(2.66,2.65,64,30);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i),v=pos.getY(i);
      pos.setZ(i,.065*Math.cos(13*u+v*.45)+.019*Math.sin(24*u-v));
      pos.setY(i,v-.06*Math.cos(u*4));
    }
    geo.computeVertexNormals();
    mesh(scene,geo,new T.MeshStandardMaterial({map,alphaTest:.3,roughness:.9}),x,.38,-.29);
    tube(scene,brass,[[x-.78,1.36,-.4],[x,1.72,-.4],[x+.78,1.36,-.4]],.036);
    tube(scene,nickel,[[x,1.68,-.4],[x-.09,1.92,-.4],[x+.06,2,-.4],[x+.09,1.9,-.4]],.022);
  }
  function helmet(x:number){
    const h=new T.Group();scene.add(h);h.position.set(x,-1.14,.42);h.rotation.y=-.62;
    mesh(h,new T.SphereGeometry(.51,40,22,0,Math.PI*2,0,1.75),finish(0x0b2824,.3,.3));
    box(h,leather,0,0,.38,.85,.06,.63,.03);
    box(h,brass,0,.2,.479,.1,.12,.02,.01);
    for(const y of [-.13,-.28,-.43]){
      tube(h,nickel,[[-.48,y,0],[-.42,y,.47],[0,y,.64],[.42,y,.47],[.48,y,0]],.017);
    }
    for(const s of [-1,1]){
      box(h,leather,s*.44,-.16,0,.12,.5,.37,.05);
      box(h,nickel,s*.21,-.28,.61,.026,.36,.026);
    }
  }
  function glove(x:number){
    const g=new T.Group();scene.add(g);g.position.set(x,-1.39,.5);g.rotation.set(-.12,.48,-.08);
    const pad=finish(0xe3e2d6);
    box(g,pad,0,0,0,.63,.25,.52,.11);
    box(g,leather,-.36,0,0,.2,.32,.56,.07);
    for(let j=0;j<4;j++)for(let i=0;i<3;i++)
      box(g,i===1?mint:pad,.31+i*.157,.04-i*.04,-.21+j*.14,.15,.22,.132,.05);
    box(g,pad,.12,.02,.31,.5,.21,.19,.07).rotation.y=-.47;
  }

  box(scene,oak,0,0,-1,16,7,.25);
  for(const x of [-5.65,-3,-1,1,3,5.65]){
    const w=Math.abs(x)>4?3.1:1.98;
    box(scene,backing,x,0,-.85,w,4.4,.08);
    box(scene,lamp,x,2.06,.26,w*.7,.039,.18);
  }
  for(const x of [-7.2,-4.04,4.04,7.2]){
    box(scene,oak,x,0,0,.18,5.2,1.95,.026);
    box(scene,brass,x,0,.99,.022,4.62,.012);
  }
  for(const y of [-1.75,2.25])box(scene,oak,0,y,0,15,.24,2,.035);
  box(scene,leather,0,-2.19,.93,15,.65,.16);
  box(scene,brass,0,-1.72,1,15,.025,.02);
  for(const x of [-2,0,2])box(scene,nickel,x,.21,.94,.026,3.76,.04);
  jersey(-5.62,"11","#008569");jersey(5.62,"07","#263f50");
  helmet(-5.54);glove(5.17);glove(5.58);
  for(const s of [-1,1])bat(scene,willow,s*6.45,-.33,.58,s*.19).scale.setScalar(1.42);

  const cups=[-3,-1,1,3].map((x,i)=>{
    const group=new T.Group();scene.add(group);group.position.set(x,-1.18,0);
    const metal=finish(0xbac5c5,.96,.17);
    mesh(group,new T.CylinderGeometry(.57,.67,.4,56),leather,0,-.2);
    band(group,metal,-.37,.66);band(group,metal,0,.57);
    box(group,metal,0,-.2,.612,.52,.15,.04,.015);
    if(i===0){
      mesh(group,new T.CylinderGeometry(.14,.39,.86,32),metal,0,.43);
      band(group,metal,.79,.28,.056);
      const ball=mesh(group,new T.SphereGeometry(.58,56,36),metal,0,1.35);
      ball.rotation.z=.58;
      for(const h of [-.055,0,.055])band(ball,leather,h,.58,.012);
    }else if(i===1){
      const profile=[[0,0],[.45,0],[.45,.08],[.22,.22],[.12,.48],[.12,.78],[.23,.84],[.21,.93],[.4,1.05],[.58,1.34],[.68,1.78],[.72,2.18],[.77,2.24],[.77,2.3],[.7,2.3],[.61,1.74],[.43,1.28],[0,1.02]];
      mesh(group,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),72),metal);
      for(const s of [-1,1])tube(group,metal,[[s*.69,2,0],[s*.91,2.01,0],[s*.94,1.72,0],[s*.73,1.38,0],[s*.41,1.14,0]],.052);
      for(const [y,r] of [[2.15,.72],[2.05,.71],[.66,.14],[.4,.16]])band(group,metal,y,r);
    }else if(i===2){
      for(const s of [-1,1])bat(group,metal,0,.86,s*.09,s*.57).scale.setScalar(1.05);
      mesh(group,new T.SphereGeometry(.19,30,20),metal,0,1.56);
    }else{
      // A cast jersey with a recessed collar and raised question mark.
      mesh(group,new T.CylinderGeometry(.13,.37,.44,32),metal,0,.22);
      band(group,metal,.4,.32,.045);
      const kit=new T.Shape();
      kit.moveTo(-.46,.42);
      for(const [x,y] of [[.46,.42],[.46,1.5],[.61,1.25],[.84,1.49],[.59,1.99],[.24,2.14]])kit.lineTo(x,y);
      kit.quadraticCurveTo(0,1.86,-.24,2.14);
      for(const [x,y] of [[-.59,1.99],[-.84,1.49],[-.61,1.25],[-.46,1.5]])kit.lineTo(x,y);
      kit.closePath();
      mesh(group,new T.ExtrudeGeometry(kit,{depth:.18,bevelThickness:.04,bevelSize:.035,bevelSegments:4}),metal,0,0,-.09);
      const enamel=finish(0x063f35,.18,.32);
      tube(group,enamel,[[-.21,1.46,.14],[-.13,1.62,.14],[.1,1.63,.14],[.21,1.48,.14],[.16,1.32,.14],[.02,1.18,.14],[0,1.04,.14]],.064);
      mesh(group,new T.SphereGeometry(.083,24,16),enamel,0,.81,.14);
      for(const s of [-1,1])box(group,enamel,s*.69,1.49,.135,.35,.065,.025).rotation.z=s*.74;
      box(group,enamel,0,.54,.135,.9,.044,.025);
    }
    return {group,metal};
  });
  const glass=new T.MeshBasicMaterial({transparent:true,opacity:.065,color:0xb0f5df,depthWrite:false});
  for(const x of [-3.44,-3.13,2.51,2.72])box(scene,glass,x,.24,1,Math.abs(x)>3.3?.32:.09,3.7,.01).rotation.z=-.23;
  return cups;
}

export function openCabinet(canvas:OffscreenCanvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-6,6,2.35,-2.35,.1,50);
  const generator=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  const env=generator.fromScene(room,.04);
  generator.dispose();room.dispose();
  scene.environment=env.texture;scene.environmentIntensity=.68;
  const light=new T.DirectionalLight(0xffefd3,2.2);light.position.set(-3,6,4);
  scene.add(light,new T.HemisphereLight(0xf5fff9,0x413629,.78));
  const cups=buildRoom(scene);
  let frame=0,last=0,rotation=0,spin=0;
  let state:CabinetFrame;
  camera.position.set(0,.66,12);camera.lookAt(0,0,0);
  function draw(now:number){
    if(!state.reduced&&now-last<30){frame=requestAnimationFrame(draw);return}
    if(!state.reduced)rotation+=Math.min(60,now-last)*.00082;
    last=now;
    cups.forEach(({group,metal},i)=>{
      const selected=i===state.selected;
      const phase=spin?Math.min(1,Math.max(0,now-spin)/1050):1;
      group.rotation.y=selected&&!state.reduced?Math.sin(rotation)*.55+Math.PI*2*phase*phase*(3-2*phase):0;
      group.scale.setScalar(selected?1.045:.93);
      metal.color.setHex(state.earned[i]?0xffbd49:selected?0xd8efe8:0x84908f);
    });
    renderer.render(scene,camera);
    if(!state.reduced)frame=requestAnimationFrame(draw);
  }
  return (next:CabinetFrame)=>{
    cancelAnimationFrame(frame);
    if(state?.turn!==next.turn&&next.turn)spin=performance.now();
    state=next;
    if(!state.visible||!state.width||!state.height)return;
    const {width,height}=state;
    if(canvas.width!==width||canvas.height!==height){
      camera.left=-2.35*width/height;camera.right=-camera.left;
      camera.updateProjectionMatrix();renderer.setSize(width,height,false);
    }
    draw(performance.now());
  };
}
