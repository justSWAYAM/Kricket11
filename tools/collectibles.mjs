// Offline art pass. Used by render.py with the installed Three.js package.
import * as T from "three";
import {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1200,1200);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,60);
camera.position.set(0,1.7,9);
camera.lookAt(0,0,0);
scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.02).texture;
scene.environmentIntensity=1.12;
const key=new T.DirectionalLight(0xffffff,2.1);key.position.set(-4,6,5);
const rim=new T.DirectionalLight(0xf9fbff,4);rim.position.set(2,1,-3);
scene.add(rim,key);
const mat=(color,metalness=.6,roughness=.28)=>new T.MeshStandardMaterial({color,metalness,roughness});
const lime=mat(0xaeff17,.32),dark=mat(0x1e2a20),gold=mat(0xffb330,.98,.21),black=mat(0x17130d,.4);
function mesh(parent,geo,m,x=0,y=0,z=0){
  const obj=new T.Mesh(geo,m);obj.position.set(x,y,z);parent.add(obj);return obj;
}
const box=(...size)=>new RoundedBoxGeometry(...size,5,.1);
const grid=new T.Group(),ten=new T.Group(),compare=new T.Group();
for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const tile=mesh(grid,box(1.14,1.14,.36),i===j?lime:dark,i*1.25,j*1.25,i===j?.22:0);
  if(i===j){
    for(const k of [-1,1])mesh(tile,box(.15,.84,.09),dark,0,0,.196).rotation.z=k*Math.PI/4;
  }else if((i+j)%2===0||j===0)mesh(tile,new T.TorusGeometry(.28,.072,12,48),lime,0,0,.19);
}
grid.rotation.set(.53,-.42,-.32);
const points=[[0,-1.54],[.77,-1.54],[.79,-1.44],[.74,-1.36],[.52,-1.29],[.38,-1.2],[.22,-.96],[.19,-.68],[.22,-.53],[.32,-.42],[.35,-.36],[.34,-.29],[.72,-.07],[.92,.15],[1.09,.56],[1.16,1.04],[1.18,1.48],[1.27,1.6],[1.27,1.68],[1.22,1.7],[1.14,1.61],[1.05,.71],[.82,.17],[0,-.15]];
mesh(ten,new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),120),gold);
for(const sign of [-1,1]){
  const curve=new T.CatmullRomCurve3([[1.11,1.16],[1.77,1.3],[1.84,.85],[1.67,.46],[1.15,.04],[.76,-.1]].map(([x,y])=>new T.Vector3(x*sign,y,0)));
  mesh(ten,new T.TubeGeometry(curve,40,.09,12),gold);
}
mesh(ten,new T.CylinderGeometry(.88,1.04,.55,64),black,0,-1.77);
for(const [r,y] of [[1.23,1.52],[1.16,1.33],[.8,-1.47],[1.02,-2.02],[.27,-.65],[.33,-.48]]){
  mesh(ten,new T.TorusGeometry(r,.043,12,80),gold,0,y).rotation.x=Math.PI/2;
}
mesh(ten,box(1.13,.3,.09),gold,0,-1.77,.94);
ten.rotation.set(.17,-.12,-.32);
for(const sign of [-1,1]){
  const shape=new T.Shape();
  for(const [i,[x,y]] of [[-.39,-1.68],[.39,-1.68],[.39,.53],[1,.53],[0,1.83],[-1,.53],[-.39,.53]].entries()){
    if(i)shape.lineTo(x,y);else shape.moveTo(x,y);
  }
  shape.closePath();
  const arrow=mesh(compare,new T.ExtrudeGeometry(shape,{depth:.41,bevelThickness:.09,bevelSize:.09,bevelSegments:6}),
    sign===1?mat(0xbd8bff,.46,.16):mat(0x7644de,.66,.19),-sign*.95,sign*.24,sign*.24);
  if(sign<0)arrow.rotation.z=Math.PI;
}
compare.rotation.set(.36,-.42,-.3);
for(const [name,obj] of Object.entries({grid,ten,compare})){
  scene.add(obj);renderer.render(scene,camera);
  window[name]=renderer.domElement.toDataURL();scene.remove(obj);
}
window.done=true;
