// Keep the score and challenge clear of Story controls at the top and bottom.
export async function streakCard(score:number){
  const canvas=document.createElement("canvas");
  canvas.width=1080;canvas.height=1920;
  const c=canvas.getContext("2d",{alpha:false});
  if(!c)throw Error("Canvas unavailable");
  const image=async(src:string)=>{
    const img=new Image();
    img.src=src;
    try{await img.decode();return img}catch{return null}
  };
  const [ground,ball]=await Promise.all([
    image("/ground.webp"),image("/red-ball.webp"),
    document.fonts.load('800 80px "Manrope Variable"').catch(()=>[]),
    document.fonts.load('500 80px "Newsreader Variable"').catch(()=>[])
  ]);
  const mint="#83f7c9",white="#f6f9ef";
  const glow=c.createRadialGradient(540,800,0,540,800,1100);
  glow.addColorStop(0,"#236450");glow.addColorStop(.64,"#0d2823");glow.addColorStop(1,"#091110");
  c.fillStyle=glow;c.fillRect(0,0,1080,1920);
  if(ground){
    const lights=document.createElement("canvas");
    lights.width=1080;lights.height=640;
    const layer=lights.getContext("2d")!;
    for(let side=0;side<2;side++){
      layer.drawImage(ground,1480,0,1080,1280,540,0,540,640);
      layer.translate(1080,0);layer.scale(-1,1);
    }
    const blend=layer.createLinearGradient(0,0,0,155);
    blend.addColorStop(0,"transparent");blend.addColorStop(1,"black");
    layer.globalCompositeOperation="destination-in";layer.fillStyle=blend;layer.fillRect(0,0,1080,640);
    c.save();c.globalCompositeOperation="screen";c.drawImage(lights,0,930);
    c.restore();
  }
  const fade=c.createLinearGradient(0,1240,0,1610);
  fade.addColorStop(0,"#09111000");fade.addColorStop(.9,"#091110");
  c.fillStyle=fade;c.fillRect(0,1240,1080,680);
  // Boundary rings and the curved seam of the ball.
  for(const radius of [476,496,704,725,940]){
    c.strokeStyle="#a2ffda25";c.lineWidth=2;c.beginPath();c.arc(540,811,radius,0,2*Math.PI);c.stroke();
  }
  for(let i=0;i<110;i++){
    const angle=i*2.4,radius=390+(i*91)%470;
    const x=540+Math.cos(angle)*radius,y=840+Math.sin(angle)*radius;
    if((y>175&&y<310&&Math.abs(x-540)<220)||(y>380&&y<475&&Math.abs(x-540)<280)||y>1450)continue;
    c.save();c.translate(x,y);
    c.rotate(angle*1.7);c.fillStyle=i%3?"#a2ffda77":"#ffffff99";
    c.fillRect(0,0,3+i%5,5+i%14);c.restore();
  }
  c.textAlign="center";c.textBaseline="alphabetic";
  const type=(text:string,y:number,size:number,color:string,spacing=0,serif=false)=>{
    c.font=serif?`500 ${size}px "Newsreader Variable", Georgia, serif`:`800 ${size}px "Manrope Variable", sans-serif`;
    c.letterSpacing=`${spacing}px`;c.fillStyle=color;c.fillText(text,540+spacing/2,y,950);
  };
  type("Cricket11",280,86,white,-4,true);
  type("HIGHER OR LOWER",449,41,mint,8);
  const digits=String(score);
  c.font='800 540px "Manrope Variable", sans-serif';
  c.letterSpacing="-24px";
  const size=Math.min(540,540*860/c.measureText(digits).width);
  const baseline=749+size*.36;
  c.save();c.shadowColor="#001f19aa";c.shadowBlur=40;c.shadowOffsetY=20;
  type(digits,baseline,size,mint,-size*.045);c.restore();
  type("IN A ROW",1062,64,white,12);
  c.save();c.translate(540,1255);c.rotate(-.27);
  for(let i=0;i<3;i++){
    c.strokeStyle=i===1?mint:"#83f7c956";c.lineWidth=i===1?5:2;
    c.beginPath();c.ellipse(0,0,630,78+i*15,0,0,Math.PI*2);c.stroke();
  }
  c.restore();
  c.save();c.shadowColor="#000a";c.shadowBlur=46;c.shadowOffsetY=32;
  if(ball)c.drawImage(ball,367,1082,346,346);
  else{
    c.fillStyle="#c12832";c.beginPath();c.arc(540,1255,130,0,2*Math.PI);c.fill();
    c.shadowColor="transparent";c.strokeStyle=white;c.setLineDash([8,5]);c.lineWidth=5;
    c.beginPath();c.moveTo(450,1345);c.quadraticCurveTo(510,1180,630,1165);c.stroke();
  }
  c.restore();
  type("Can you beat my streak?",1550,82,white,-3,true);
  type("IPL CAREER STATS",1640,30,mint,6);
  return new Promise<File>((resolve,reject)=>canvas.toBlob(blob=>{
    if(blob)resolve(new File([blob],`cricket11-streak-${score}.png`,{type:"image/png"}));
    else reject(Error("PNG export failed"));
  },"image/png"));
}
