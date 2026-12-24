import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const ink=0x152331,cream=0xfff1d4,snow=0xfaffff,mint=0x69efbd,red=0xcf253a;
type Parent=T.Object3D;
const sides=[-1,1];

function group(parent:Parent,x=0,y=0,z=0){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}

export function makeMascot(kind:string){
  const root=new T.Group();
  const materials=new Map<number,T.MeshStandardMaterial>();
  const sphere=new T.SphereGeometry(1,36,24);
  function shape(p:Parent,geometry:T.BufferGeometry,color:number,x:number,y:number,z:number){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:color===ink?.28:.52}));
    const mesh=new T.Mesh(geometry,materials.get(color)!);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;p.add(mesh);return mesh;
  }
  function oval(p:Parent,color:number,x:number,y:number,z:number,w:number,h=w,d=w,angle=0){
    const o=shape(p,sphere,color,x,y,z);o.scale.set(w,h,d);o.rotation.z=angle;return o;
  }
  function box(p:Parent,color:number,x:number,y:number,z:number,w:number,h:number,d:number,r=.06){
    return shape(p,new RoundedBoxGeometry(w,h,d,3,r),color,x,y,z);
  }
  function line(p:Parent,color:number,r:number,...points:number[][]){
    const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
    return shape(p,new T.TubeGeometry(path,20,r,8,false),color,0,0,0);
  }
  const shirt=({tiger:0x087764,penguin:0x4b62c6,fox:0x91305d,panda:0xe89218,koala:0xe7f2ec} as Record<string,number>)[kind];
  const stripe=kind==="koala"?ink:kind==="tiger"?mint:cream;
  const body=group(root),head=group(body,0,3.23,0);
  const arms=sides.map(s=>group(body,s*.64,1.87,0));
  const feet=sides.map(s=>group(body,s*.39,0,0));
  const eyes=group(head),prop=group(body),hat=group(head);
  function gaze(x:number,y:number,z:number,r=.145){
    for(const s of sides){
      const eye=group(eyes,x*s,y,z);
      oval(eye,ink,0,0,0,r,r*1.24,r*.77);
      oval(eye,snow,-r*.27,r*.44,r*.67,r*.26);
      oval(eye,snow,r*.29,-r*.36,r*.71,r*.11);
    }
  }
  function smile(y:number,z:number,w=.19){
    line(head,ink,.026,[-w,y,z],[0,y-.09,z+.024],[w,y+.015,z]);
  }
  function jersey(){
    oval(body,shirt,0,1.47,0,.79,.89,.65);
    oval(body,ink,0,.93,0,.73,.39,.57);
    oval(body,stripe,0,1.09,0,.742,.1,.589);
    oval(body,stripe,0,2.13,0,.59,.16,.53);
    for(const [i,s] of sides.entries()){
      const foot=feet[i];foot.rotation.y=s*.17;
      oval(foot,ink,0,.62,0,.31,.5,.36);
      oval(foot,snow,0,.29,.115,.365,.244,.524);
      oval(foot,stripe,0,.155,.12,.367,.112,.53);
      for(const y of [.37,.44])box(foot,shirt,0,y,.49-(y-.37)*1.5,.25,.048,.067);
      oval(arms[i],shirt,0,-.11,0,.326,.39,.35);
      oval(arms[i],stripe,0,-.32,0,.307,.105,.335);
      oval(arms[i],ink,0,-.5,0,.246,.4,.264);
      const x=s*.108;
      box(body,stripe,x,1.51,.65,.09,.362,.044,.02);
      box(body,stripe,x-.047,1.64,.65,.16,.082,.044,.02).rotation.z=.52;
    }
    const shade=new T.MeshBasicMaterial({transparent:true,depthWrite:false});
    const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d")!,gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,"#000b");gradient.addColorStop(.6,"#0005");gradient.addColorStop(1,"#0000");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);shade.map=new T.CanvasTexture(canvas);
    const shadow=new T.Mesh(new T.PlaneGeometry(3.8,2.4),shade);
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.015;root.add(shadow);
  }
  function glove(p:Parent,x:number,y:number,z:number,color=snow){
    box(p,color,x,y,z,.61,.6,.56,.22);
    for(let n=0;n<3;n++)box(p,cream,x+(n-1)*.175,y+.06,z+.245,.156,.34,.15);
    box(p,shirt,x,y-.18,z+.244,.47,.075,.11);
  }
  function tiger(){
    const fur=0xfa8a30;
    oval(head,fur,0,0,0,1.18,1.06,1);
    for(const s of sides){
      oval(head,fur,s*.98,.6,-.07,.39,.41,.24);
      oval(head,ink,s*1.05,.62,.09,.22,.24,.114);
      for(let i=0;i<2;i++)oval(head,ink,s*(.9-.04*i),-.14-i*.19,.62,.155,.044,.049,s*.26).rotation.y=s*.79;
      oval(head,cream,s*.225,-.345,.899,.356,.31,.18);
      for(let i=0;i<3;i++)oval(head,0x925133,s*(.31+i*.056),-.356+i%2*.06,1.071-i*.014,.021);
      oval(head,ink,s*.48,.222,.889,.202,.048,.058,s*.22);
    }
    gaze(.495,-.045,.919);
    oval(head,ink,0,-.229,1.063,.166,.108,.085);
    smile(-.455,1.043);
    oval(hat,shirt,0,.614,-.068,1.247,.709,1.083);
    oval(hat,ink,0,.389,.813,1.224,.093,.69);
    oval(hat,mint,0,.443,.817,1.227,.072,.693);
    oval(hat,shirt,0,.508,.725,1.195,.093,.735);
    oval(hat,0xffbd44,0,.887,.954,.214,.215,.063);
    oval(hat,shirt,0,.887,1.002,.138,.139,.046);
    for(const s of sides){
      oval(hat,shirt,s*1.075,.007,0,.203,.444,.387);
      oval(hat,ink,s*1.156,.007,.22,.123,.215,.232);
    }
    for(const y of [-.62,-.835])line(hat,0x344453,.039,[-1.16,y+.45,.24],[-.931,y+.07,.95],[0,y,1.245],[.931,y+.07,.95],[1.16,y+.45,.24]);
    for(const s of sides)line(hat,0x344453,.038,[s*.917,-.08,.932],[s*.87,-.795,.99]);
    arms[0].rotation.z=-.32;
    glove(arms[0],0,-.72,.18);
    prop.position.set(1.06,1.38,.51);
    shape(prop,new T.CylinderGeometry(.09,.092,1.25,20),ink,0,0,0);
    for(let i=0;i<6;i++)oval(prop,mint,0,-.54+i*.116,0,.106,.026,.106);
    box(prop,0xf7be73,0,1.26,0,.526,1.69,.244,.105);
    box(prop,cream,0,1.27,.1,.49,1.63,.08);
    box(prop,shirt,0,1.081,.15,.387,1.045,.024);
    for(let i=0;i<3;i++)box(prop,mint,0,1.1+i*.168,.169,.329,.072,.02).rotation.z=.35;
    oval(prop,shirt,0,1.89,.148,.087,.087,.019);
    glove(prop,0,0,0);
  }
  function cricketBall(p:Parent){
    oval(p,red,0,0,0,.232);
    for(const x of [-.033,.033]){
      const rim=shape(p,new T.TorusGeometry(.231,.009,6,40),cream,x,0,0);
      rim.rotation.y=Math.PI/2;
    }
  }
  function penguin(){
    oval(head,ink,0,0,0,1.176,1.167,1);
    oval(head,snow,0,-.341,.63,1.025,.658,.438);
    for(const [i,s] of sides.entries()){
      oval(head,snow,s*.436,.084,.652,.554,.738,.405,-s*.245);
      oval(head,0xff997c,s*.693,-.338,.987,.14,.066,.026);
      const mitt=group(arms[i],0,-.79,.24);mitt.rotation.z=-s*1.16;
      mitt.rotation.x=.36;
      box(mitt,snow,0,0,0,.78,.73,.48,.21);
      box(mitt,ink,0,-.02,.21,.71,.6,.13,.11);
      for(let j=0;j<4;j++){
        const x=(j-1.5)*.185;
        box(mitt,snow,x,.345,0,.18,.48-Math.abs(x)*.39,.395,.09);
        box(mitt,0x82bffa,x,.4,.192,.149,.23,.04,.02);
      }
      oval(mitt,snow,-s*.365,.01,.145,.178,.33,.18,s*.52);
      box(mitt,shirt,0,-.33,.012,.707,.162,.49);
    }
    gaze(.436,.067,1.037,.151);
    oval(head,0xe97619,0,-.383,1.012,.208,.095,.187);
    oval(head,0xffb532,0,-.278,1.063,.279,.123,.233);
    for(let i=0;i<3;i++)oval(head,ink,(i-1)*.131,1.125,-.03,.105,.246-i*.037,.14,.55);
    for(const y of [.746,.81])oval(head,y<.8?mint:shirt,0,y,0,1.006,.186,.918);
    cricketBall(prop);prop.rotation.z=-.46;
  }
  const tail=group(body,0,.96,-.29);
  function fox(){
    const coat=0xdf5924;
    oval(body,cream,0,2.317,0,.46,.325,.431);
    tail.position.x=-.5;
    oval(tail,coat,-.64,.23,-.07,.425,.824,.35,1.002);
    oval(tail,cream,-1.05,.564,-.07,.316,.505,.308,.56);
    oval(head,coat,0,0,0,1.156,.995,.96);
    for(const [i,s] of sides.entries()){
      const ear=group(head,s*.806,.785,-.15);ear.rotation.z=-s*.44;
      const triangle=new T.Shape();
      triangle.moveTo(-.365,-.36);triangle.lineTo(.365,-.36);triangle.lineTo(0,.601);triangle.closePath();
      const geo=new T.ExtrudeGeometry(triangle,{depth:.18,bevelSize:.076,bevelThickness:.1,bevelSegments:5});
      shape(ear,geo,ink,0,0,0);
      shape(ear,geo,0xf38261,0,-.099,.174).scale.set(.644,.69,.63);
      oval(head,cream,s*.506,-.389,.583,.674,.39,.34,s*.38);
      oval(head,coat,s*.89,-.17,.316,.38,.174,.28,s*.24);
      oval(head,ink,s*.464,.238,.864,.175,.044,.061,s*.237);
      oval(head,cream,s*.208,-.381,.829,.35,.294,.266);
      oval(arms[i],cream,0,-.708,.036,.247,.286,.266);
      arms[i].rotation.z=s*(i?1.864:.256);
    }
    arms[1].rotation.x=-.75;
    gaze(.461,-.014,.902,.123);
    oval(head,ink,0,-.285,1.09,.155,.12,.105);
    smile(-.496,1.054,.159);
    oval(head,shirt,0,.511,0,1.079,.179,.904);
    oval(head,0xf4869e,0,.553,0,1.095,.048,.919);
    for(const s of sides)oval(head,shirt,-1.057,.587,-.1,.363,.126,.127,s*.699);
    cricketBall(prop);
  }
  function panda(){
    const gold=0xffb72d;
    oval(head,snow,0,0,0,1.237,1.073,1);
    for(const [i,s] of sides.entries()){
      oval(head,ink,s*.979,.718,-.11,.408,.422,.296);
      oval(head,0x425060,s*.997,.747,.074,.245,.252,.116);
      oval(head,ink,s*.485,-.047,.864,.318,.416,.144,s*.46);
      oval(head,snow,s*.463,-.048,.994,.142,.193,.047);
      oval(head,0xffada2,s*.784,-.399,.706,.145,.072,.072).rotation.y=s*.635;
      oval(arms[i],ink,0,-.762,0,.291,.328,.315);
      oval(arms[i],0xffbc97,0,-.781,.292,.136,.124,.041);
      for(let j=0;j<3;j++)oval(arms[i],0xffbc97,(j-1)*.126,-.938+.05*Math.abs(j-1),.245,.051);
    }
    gaze(.464,-.055,1.04,.112);
    oval(head,cream,0,-.424,.902,.35,.274,.166);
    oval(head,ink,0,-.324,1.061,.144,.097,.082);
    smile(-.498,1.044,.147);
    oval(hat,gold,0,.739,0,1.061,.551,.95);
    oval(hat,shirt,0,.593,.743,1.053,.095,.655);
    oval(hat,gold,0,.632,.733,1.071,.095,.667);
    oval(hat,shirt,0,1.282,0,.126,.072,.129);
    for(const s of sides)line(hat,shirt,.015,[s*.62,.59,.818],[s*.467,1.04,.702],[0,1.286,.02]);
    oval(hat,ink,0,.934,.885,.188,.18,.043);
    line(hat,gold,.027,[.074,.993,.943],[0,1.019,.943],[-.078,.947,.947],[-.045,.865,.949],[.067,.879,.947]);
    arms[0].rotation.z=-.38;
  }
  const hands:T.Group[]=[];
  function koala(){
    const fur=0x96a9be;
    oval(body,fur,0,2.285,0,.414,.266,.414);
    oval(head,fur,0,0,0,1.14,1.012,.962);
    oval(head,cream,0,-.45,.735,.56,.416,.264);
    for(const [i,s] of sides.entries()){
      oval(head,fur,s*1.103,.16,-.12,.557,.59,.348);
      oval(head,cream,s*1.186,.16,.089,.363,.403,.163);
      oval(head,0xf7ac91,s*1.212,.16,.192,.252,.28,.084);
      oval(head,ink,s*.52,.199,.855,.158,.038,.056,-s*.18);
      const hand=group(arms[i],0,-.815,0);
      hands.push(hand);
      oval(hand,fur,0,0,0,.229,.327,.24);
      oval(hand,fur,-s*.178,.07,.095,.113,.19,.13);
      oval(prop,shirt,s*1.05,1.985,0,.599,.269,.31);
      box(body,ink,s*.457,1.727,.517,.213,.188,.079).rotation.y=s*.45;
      oval(body,mint,s*.47,1.727,.556,.06);
    }
    gaze(.502,-.062,.866,.122);
    oval(head,ink,0,-.193,1.011,.219,.294,.18);
    smile(-.576,.982,.161);
    oval(hat,cream,0,.626,0,1.59,.116,1.307);
    oval(hat,snow,0,.876,0,.939,.407,.871);
    oval(hat,ink,0,.786,0,.969,.151,.918);
    oval(hat,mint,0,.773,.916,.092,.092,.025);
  }
  jersey();
  const builders:Record<string,()=>void>={tiger,penguin,fox,panda,koala};
  builders[kind]();
  // Optional batting rig. Profile and victory poses keep their original props.
  function batting(){
    prop.visible=false;
    arms.forEach(a=>a.visible=false);
    const bat=group(root);
    box(bat,ink,0,0,0,.17,1.14,.17);
    box(bat,0xd38b43,0,-1.34,0,.54,1.62,.25,.095);
    box(bat,cream,0,-1.34,.1,.5,1.57,.1);
    box(bat,shirt,0,-1.04,.16,.39,.8,.035);
    for(let j=0;j<3;j++)box(bat,mint,0,-.86-j*.16,.19,.32,.075,.025).rotation.z=.35;
    const down=new T.Vector3(0,1,0),v=new T.Vector3();
    const sleeves=sides.map(s=>{
      glove(bat,0,s*.26,0);
      return oval(root,shirt,0,0,0,.27,.5,.27);
    });
    return (angle:number,x:number,y:number,step:number,lean:number,hop:number)=>{
      body.position.set(lean,hop,0);
      body.rotation.z=-lean*.23;
      feet[0].position.x=-.45-lean;
      feet[1].position.set(.45+step*.45-lean,.16*Math.sin(step*Math.PI),0);
      head.rotation.y=.47-step*.28;
      head.rotation.z=lean*.27;
      bat.position.set(x,y+hop,1.05);bat.rotation.z=angle;
      body.updateMatrix();bat.updateMatrix();
      sleeves.forEach((arm,i)=>{
        const start=arm.position.copy(arms[i].position).applyMatrix4(body.matrix);
        v.set(0,sides[i]*.26,0).applyMatrix4(bat.matrix).sub(start);
        arm.scale.y=v.length()+.24;
        arm.quaternion.setFromUnitVectors(down,v.normalize());
        start.addScaledVector(v,(arm.scale.y-.24)/2);
      });
    };
  }
  function pose(t:number,phase:number,scroll:number,look:number,entrance?:number){
    const win=entrance!==undefined;
    const beat=win?Math.sin(Math.PI*phase):0;
    const double=win?Math.sin(phase*2*Math.PI):0;
    const action=phase;
    const pulse=Math.sin(action*Math.PI);
    const watch=win?-.15:scroll*.36;
    body.rotation.set(0,-.18+look*.42+watch,0);
    body.position.set(0,.022*Math.sin(t*2.6),0);
    body.scale.setScalar(1-beat*.08);
    head.rotation.y=win?Math.sin(t*.92)*.14:0;
    head.rotation.z=.045*Math.sin(t*1.5);
    head.rotation.x=Math.sin(t*2)*.035+scroll*.16;
    eyes.scale.y=1-.93*Math.pow(Math.max(0,Math.cos(t*1.65)),180);
    if(kind==="tiger"){
      prop.rotation.z=-.34+.055*Math.sin(t*2)-pulse*.93;
      prop.position.x=1.06-pulse*.32;
      body.position.x=-.13*pulse;
      prop.position.y=1.38+pulse*.12;
      arms[1].rotation.z=.51;arms[1].rotation.x=-.54;
      body.rotation.y+=pulse*.76;head.rotation.z-=pulse*.14;
      if(win){
        const drive=Math.sin(Math.PI*Math.min(1,phase*2.6));
        prop.rotation.z=-.35-drive*1.08+.18*beat;
        prop.position.set(1.06-.37*drive+.23*beat,1.38+.71*beat,.46);
        body.rotation.y+=drive*.87-beat*.55;
        arms[1].rotation.z+=beat*1.36;
        arms[1].rotation.x+=beat*.54;
        body.position.y+=drive*.24;
      }
    }
    if(kind==="penguin"){
      const catchIt=Math.sin(Math.PI*action)**4;
      arms.forEach((arm,i)=>{
        arm.rotation.z=sides[i]*(.78-catchIt*1.07+.086*Math.cos(t*3));
        arm.rotation.x=-.7-catchIt*.45;
      });
      prop.position.set(1.45*(1-pulse),1.59+Math.sin(t*3)*.08+.47*pulse,1.01+.27*catchIt);
      prop.rotation.z=-.46-action*6.28;
      head.rotation.z+=.09*Math.cos(t*3);
      body.position.y+=.14*pulse;
      body.position.y+=Math.abs(double)*.28;
      body.rotation.z=double*.13;
    }
    if(kind==="fox"){
      prop.position.set(1.49+.09*pulse,2.62+Math.sin(t*3.3)*.11+1.48*pulse,.366);
      prop.rotation.z=t*3+action*4*Math.PI;
      tail.rotation.z=.18*Math.sin(t*2.15)-.285*pulse;
      head.rotation.y=.29+.44*pulse;head.rotation.x-=.23*pulse;
      arms[1].rotation.z=1.864+.07*Math.sin(t*3.3)+.385*pulse;
      if(win)body.rotation.y+=2*Math.PI*phase*phase*(3-2*phase);
      tail.rotation.z+=double*.35;
    }
    if(kind==="panda"){
      hat.rotation.z=-.165+.168*pulse;hat.rotation.x=pulse*.217;
      head.rotation.x+=pulse*.144;
      arms[1].rotation.z=.44+pulse*(1.54+.27*Math.sin(action*6*Math.PI));
      arms[1].rotation.x=-.38*(1-pulse);
      body.rotation.z=.024*Math.sin(t*2.7)-.056*pulse;
      body.position.y+=.046*pulse;
      arms[0].rotation.z=-.38-beat*1.51+double*.32;
      hat.position.y=beat*.3;
      body.rotation.z+=double*.142;
      body.position.y+=Math.abs(double)*.22;
    }
    if(kind==="koala"){
      const six=Math.min(1,pulse*1.55);
      arms.forEach((arm,i)=>{
        prop.scale.x=.52+.48*six;
        arm.position.x=sides[i]*(.64+.89*six);
        arm.position.y=1.87+.21*six;
        arm.rotation.z=sides[i]*(.29+2.74*six+.025*Math.sin(t*2));
        arm.scale.y=1+.96*six;
        hands[i].scale.y=1/arm.scale.y;
      });
      head.rotation.x-=.1*six;body.position.y+=.08*six;
      body.position.y+=beat*.25;
      body.rotation.z=double*.12;
      hat.rotation.z=-double*.17;
    }
    if(entrance!==undefined){
      const running=Math.min(1,(1-entrance)*3);
      const stride=Math.sin(entrance*Math.PI*6)*running;
      body.rotation.y+=1.54*running;
      body.rotation.x=.12*running;
      body.position.y+=Math.abs(stride)*.14;
      head.rotation.y-=.24*running;
      feet.forEach((foot,i)=>{
        const step=sides[i]*stride;
        foot.position.z=step*.42;
        foot.position.y=Math.max(0,-step)*.25;
        foot.rotation.x=-step*.33;
        arms[i].rotation.x+=step*.43;
      });
    }
  }
  function dispose(){
    const meshes=new Set<T.BufferGeometry>();
    root.traverse(o=>{if(o instanceof T.Mesh){
      meshes.add(o.geometry);
      if(o.material.map){o.material.map.dispose();o.material.dispose()}
    }});
    meshes.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
  }
  return {root,pose,dispose,batting};
}

export function studio(canvas:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,2.65,-2.65,.1,50);
  camera.position.set(0,3.74,14);camera.lookAt(0,2.31,0);
  const key=new T.DirectionalLight(0xfff3de,2.1),rim=new T.DirectionalLight(0xc0fff2,3.4);
  key.position.set(-4,7,5);rim.position.set(4,4,-3);
  scene.add(key,rim,new T.HemisphereLight(0xe2faff,0xf2cdc6,1.57));
  let model:ReturnType<typeof makeMascot>|undefined;
  return {
    select(kind:string){
      if(model){scene.remove(model.root);model.dispose()}
      model=makeMascot(kind);scene.add(model.root);
    },
    size(w:number,h:number){
      camera.right=2.65*w/h;camera.left=-camera.right;
      camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    },
    draw(t:number,action=0,scroll=0,look=0,entrance?:number){
      model?.pose(t,action,scroll,look,entrance);renderer.render(scene,camera);
    },
    dispose(){model?.dispose();renderer.dispose()}
  };
}
