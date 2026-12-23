"use client";
import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {TeamRing,teams} from "./team-ring";
import {ArrowRight,Hand} from "lucide-react";
import {SuccessMark} from "./marks";
import {request,Results,useProgress} from "./progress";
import {Segments} from "./segments";
import type {ScrollDriver} from "./scroll";

const squad=[
  {id:"tiger",name:"Blaze",role:"Power hitter",move:"Swing the bat",color:"#3b986e"},
  {id:"penguin",name:"Pip",role:"Wicketkeeper",move:"Take a catch",color:"#536ca8"},
  {id:"fox",name:"Flick",role:"Leg spinner",move:"Toss the ball",color:"#ae5274"},
  {id:"panda",name:"Sunny",role:"Captain",move:"Tip the cap",color:"#bd842d"},
  {id:"koala",name:"Ash",role:"Umpire",move:"Signal six",color:"#678699"}
];
const guestKey="profile:guest";
function guestProfile(){
  try{
    const data=JSON.parse(localStorage.getItem(guestKey)||"null");
    if(squad.some(a=>a.id===data?.avatar))
      return {avatar:String(data.avatar),team:teams.find(t=>t.code===data.team)?.code||""};
  }catch{}
  return {avatar:"tiger",team:""};
}

function subscribeGuest(update:()=>void){
  window.addEventListener("storage",update);
  window.addEventListener("guest-avatar",update);
  return ()=>{
    window.removeEventListener("storage",update);
    window.removeEventListener("guest-avatar",update);
  };
}
const guestAvatar=()=>guestProfile().avatar;
export function useAvatar(){
  const {session:{user}}=useProgress();
  const local=useSyncExternalStore(subscribeGuest,guestAvatar,()=>"tiger");
  return user?.avatar||local;
}

function Portrait({avatar,scroll}:{avatar:string;scroll:ScrollDriver}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<ReturnType<typeof import("./mascots").studio>|null>(null);
  const current=useRef(avatar),start=useRef(-2000),look=useRef(0);
  const [live,setLive]=useState(false);
  const player=squad.find(a=>a.id===avatar)!;
  useEffect(()=>{
    current.current=avatar;
    if(stage.current){stage.current.select(avatar);start.current=performance.now()}
  },[avatar]);
  useEffect(()=>{
    const el=canvas.current!;
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    let disposed=false,frame=0,visible=true,turn=0,angle=0,last=0;
    const resize=new ResizeObserver(()=>{
      const size=Math.min(800,Math.round(el.clientHeight*Math.min(devicePixelRatio,2)));
      if(size)stage.current?.size(size,size);
    });
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});
    const paint=(y:number)=>{turn=Math.min(1,y/Math.max(360,innerHeight*.7))};
    scroll.paint=paint;paint(window.scrollY);
    function draw(now:number){
      if(disposed||!stage.current||motion.matches)return;
      frame=requestAnimationFrame(draw);
      if(!visible||now-last<22)return;
      last=now;angle+=(look.current-angle)*.16;
      const elapsed=now-start.current;
      stage.current.draw(now/1000,Math.max(0,Math.min(1,elapsed/1050)),turn,angle);
    }
    async function mount(){
      if(motion.matches){setLive(false);cancelAnimationFrame(frame);return}
      try{
        const {studio}=await import("./mascots");
        if(disposed||motion.matches)return;
        if(!stage.current){
          const view=studio(el);stage.current=view;
          view.size(600,600);view.select(current.current);
          resize.observe(el);observer.observe(el);
        }
        cancelAnimationFrame(frame);draw(performance.now());setLive(true);
      }catch{setLive(false)}
    }
    const lost=()=>{cancelAnimationFrame(frame);setLive(false)};
    el.addEventListener("webglcontextlost",lost);
    el.addEventListener("webglcontextrestored",mount);
    void mount();motion.addEventListener("change",mount);
    return ()=>{
      disposed=true;cancelAnimationFrame(frame);resize.disconnect();observer.disconnect();
      el.removeEventListener("webglcontextlost",lost);
      el.removeEventListener("webglcontextrestored",mount);
      motion.removeEventListener("change",mount);stage.current?.dispose();stage.current=null;
      if(scroll.paint===paint)delete scroll.paint;
    };
  },[scroll]);
  return <button className="portrait" disabled={!live} aria-label={`${player.name} the ${avatar}: ${player.move}`}
    onPointerMove={e=>{const rect=e.currentTarget.getBoundingClientRect();look.current=2*(e.clientX-rect.left)/rect.width-1}}
    onPointerLeave={()=>look.current=0} onClick={()=>start.current=performance.now()}>
    <img hidden={live} src={`/avatars/${avatar}.webp`} alt=""/>
    <canvas ref={canvas} style={{opacity:live?1:0}}/>
    {live&&<span><Hand size={14}/>{player.move}</span>}
  </button>;
}

function GoogleLogin(){
  return <a className="googleLogin" href="/api/auth/google" aria-label="Continue with Google">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.09-1.92 3.27-4.75 3.27-8.1Z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/>
      <path fill="#FBBC05" d="M5.84 14.09A6.62 6.62 0 0 1 5.5 12c0-.73.13-1.43.34-2.09V7.07H2.15a11 11 0 0 0 0 9.86Z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.85 6.07l3.69 2.84C6.71 7.31 9.14 5.38 12 5.38Z"/>
    </svg>Google
  </a>;
}

export function Profile({scroll,play,showResults}:{scroll:ScrollDriver;play:()=>void;showResults:boolean}){
  const {session:{user,google},sync,status}=useProgress();
  const onboarding=user?.provider==="google"&&!user.username;
  const [guest]=useState(guestProfile);
  const [avatar,setAvatar]=useState(user&&!onboarding?user.avatar:guest.avatar);
  const [team,setTeam]=useState(user&&!onboarding?user.favoriteTeam||"":guest.team);
  const [tab,setTab]=useState(showResults?"Results":user?"Account":"Guest");
  const [username,setUsername]=useState(user?.username||"");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState(false);
  const player=squad.find(a=>a.id===avatar)??squad[0];
  const login=tab==="Log in",local=tab==="Guest",results=tab==="Results";
  function change(next:string){
    setTab(next);setError("");setSaved(false);
  }
  useEffect(()=>{
    if(user)return;
    try{
      localStorage.setItem(guestKey,JSON.stringify({avatar,team}));
      window.dispatchEvent(new Event("guest-avatar"));
    }
    catch{setError("This browser can’t save guest preferences.")}
  },[user,avatar,team]);
  async function submit(form?:HTMLFormElement){
    setBusy(true);setError("");setSaved(false);
    try{
      const prefs={avatar,favoriteTeam:team||null};
      if(user&&form){
        await request("profile",{...prefs,username,accountId:user.id});
        await sync();setUsername(username.trim().toLowerCase());setSaved(true);
      }else{
        const action=!form?"logout":login?"login":"register";
        await request("auth/"+action,form?{...Object.fromEntries(new FormData(form)),...(!login&&prefs)}:{});
        window.history.replaceState({...window.history.state,results:false},"");
        location.reload();
      }
    }catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  return <div className="profileLocker" data-view={tab}>
    <div className="showcase" style={{background:`radial-gradient(ellipse at 50% 37%,${player.color},#132521 73%,#101917)`}}>
      <div className="rosterTitle"><span>Player avatar</span><span>0{squad.indexOf(player)+1} / 05</span></div>
      <Portrait avatar={player.id} scroll={scroll}/>
      <div className="mascotName" aria-live="polite">{player.name}<small>{player.role}</small></div>
      <div className="roster" role="group" aria-label="Choose avatar">
        {squad.map(a=><button key={a.id} aria-label={`${a.name} the ${a.id}`} aria-pressed={avatar===a.id}
          disabled={busy} onClick={()=>{setAvatar(a.id);setSaved(false);if(results)change(user?"Account":"Guest")}}>
          <img src={`/avatars/${a.id}.webp`} alt=""/>
        </button>)}
      </div>
    </div>
    <div className="playerPanel">
      <Segments aria-label="Profile sections" value={tab} onValueChange={change}
        options={(user?["Account","Results"]:["Guest","Log in","Register","Results"]).map(value=>({value,label:value}))}/>
      {results?<Results/>:<>
        <div className="profileIntro">
          <h2>{local?"Guest profile":onboarding?"Pick a username":user?user.name:login?"Welcome back":"Create your account"}</h2>
          <p>{local?"Play free on this device. Sign in to sync your results.":
            onboarding?"Signed in with Google. Choose your name, avatar and team.":
            user?<>{user.provider==="google"?"Google account":"Username and password"} · <span>{status}</span></>:
            login?"Restore your profile and results.":"Sync your profile and scores across devices."}</p>
        </div>
        <form key={tab} onSubmit={e=>{e.preventDefault();if(local)play();else void submit(e.currentTarget)}}>
          {!local&&<label>Username<input name="username" placeholder="e.g. cover_drive" title="3–32 letters, numbers or underscores" required pattern="[a-zA-Z0-9_]{3,32}" maxLength={32} autoComplete="username"
            value={username} onChange={e=>{setUsername(e.target.value);setSaved(false)}}/></label>}
          {!local&&!user&&<label>Password<input name="password" type="password" placeholder="At least 10 characters" required minLength={10} maxLength={128} autoComplete={login?"current-password":"new-password"}/></label>}
          {!login&&<TeamRing team={team} choose={code=>{setTeam(code);setSaved(false)}}/>}
          <div className="authActions">
            <button type="submit" disabled={busy}>{busy?"Please wait…":local?"Play as guest":user?"Save profile":login?"Log in":"Create account"}<ArrowRight size={16}/></button>
            {!user&&google&&<><span>or</span><GoogleLogin/></>}
          </div>
          {error&&<p role="alert">{error}</p>}
          {saved&&<span role="status"><SuccessMark size={18}/> Profile saved</span>}
        </form>
        {user?<div className="profileTools">
          <button disabled={busy} onClick={()=>sync()}>Sync</button>
          <button disabled={busy} onClick={()=>sync(true)}>Import guest practice history</button>
          <button disabled={busy} onClick={()=>submit()}>Log out</button>
        </div>:!google&&!local&&<small>Google sign-in is unavailable on this server.</small>}
      </>}
    </div>
  </div>;
}
