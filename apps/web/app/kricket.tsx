"use client";

import {useEffect,useState} from "react";
import {Games} from "./games";
import {dailyGames} from "./daily";
import {MysteryMark} from "./mystery-mark";
import {Progress,useProgress} from "./progress";
import {Profile,useAvatar} from "./profile";
import {Admin,Feedback} from "./admin";
import {Header,Landing,useQuickPlay} from "./home";
import {ChevronLeft,Search as SearchIcon} from "lucide-react";
import {usePageScroll} from "./scroll";
import {pages,byPath,byRoute,structuredData} from "./site";

type Player={id:string;name:string;matches:number;runs:number;wickets:number;sixes:number};
const number=(n:number)=>n.toLocaleString("en-IN");

function Search(){
  const [term,setTerm]=useState("");
  const [rows,setRows]=useState<Player[]>([]);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    if(term.trim().length<2){setRows([]);setMessage("");return}
    setMessage("Searching…");
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const response=await fetch("/api/players?q="+encodeURIComponent(term),{signal:controller.signal});
        if(!response.ok) throw Error();
        const list:Player[]=await response.json();
        if(!controller.signal.aborted){setRows(list);setMessage(list.length?"":"No matching players.")}
      } catch {if(!controller.signal.aborted){setRows([]);setMessage("Search is unavailable. Try again.")}}
    },180);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[term]);
  return <section id="stats" className="wrap">
    <div className="search"><label htmlFor="player">Search IPL careers</label>
      <div className="playerQuery"><SearchIcon size={19}/><input id="player" type="search" value={term} onChange={e=>setTerm(e.target.value)}
        placeholder="Name or nickname" maxLength={60}/></div></div>
    {!term&&<div className="examples">Try {["Virat Kohli","MS Dhoni","Jasprit Bumrah"].map(p=>
      <button key={p} onClick={()=>setTerm(p)}>{p}</button>)}</div>}
    <div className="searchStatus" aria-live="polite">{message}</div>
    {!!rows.length&&<div className="scroll" aria-busy={message==="Searching…"}><table>
      <thead><tr>{["Player","Matches","Runs","Wickets","Sixes"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.matches}</td>
        <td>{number(p.runs)}</td><td>{p.wickets}</td><td>{p.sixes}</td></tr>)}</tbody>
    </table></div>}
  </section>;
}

type Props={initialRoute:string;origin:string;nonce:string;lastGame?:string};
export default function Kricket(props:Props){
  return <Progress><App {...props}/></Progress>;
}
function App({initialRoute,origin,nonce,lastGame}:Props){
  const {session:{user},ready}=useProgress();
  const [route,setTab]=useState(initialRoute);
  const recent=useQuickPlay(route,lastGame);
  const page=byRoute(route);
  const daily=route.startsWith("Daily/");
  const tab=daily?route.slice(6):route;
  const [showResults,setShowResults]=useState(false);
  const scroll=usePageScroll(tab);
  const avatar=useAvatar();
  function go(next:string){
    const results=next==="Results";
    setShowResults(results);
    if(results)next="Profile";
    setTab(next);
    history.pushState({tab:next,results},"",byRoute(next)?.path??"/#"+next.split("/").map(encodeURIComponent).join("/"));
    if(scroll.engine)scroll.engine.scrollTo(0,{immediate:true});
    else window.scrollTo(0,0);
  }
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const outcome=new URLSearchParams(location.search).get("login");
    const restore=()=>{
      setShowResults(history.state?.results===true);
      const name=location.hash.slice(1).replaceAll("%20"," ").replace(/%2f/ig,"/");
      const legacy=byRoute(name);
      if(legacy)history.replaceState(history.state,"",legacy.path);
      setTab(legacy?.route??(["Profile","Feedback","Admin",...dailyGames.map(g=>"Daily/"+g.name)].includes(name)
        ?name:byPath(location.pathname)?.route??"Home"));
    };
    if(outcome){setTab("Profile");setFailed(outcome==="failed");history.replaceState(null,"","/#Profile")}
    else restore();
    window.addEventListener("popstate",restore);return ()=>window.removeEventListener("popstate",restore);
  },[]);
  // Native history keeps the downloaded game pack available when offline.
  useEffect(()=>{
    document.title=page?.title??`${tab} | Kricket11`;
    const url=origin+(page?.path??"/");
    document.querySelector('link[rel="canonical"]')?.setAttribute("href",url);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content",url);
    for(const field of ["title","description"] as const){
      const value=field==="title"?document.title:page?.description??"Kricket11";
      document.querySelectorAll(`meta[name="${field}"],meta[property="og:${field}"],meta[name="twitter:${field}"]`)
        .forEach(el=>el.setAttribute("content",value));
    }
  },[page,tab,origin]);
  return <>
    <Header go={go} tab={tab} user={user?.name} avatar={ready&&tab==="Home"?avatar:undefined} admin={user?.admin}/>
    <main className={tab==="Home"?"landing":"workspace shell"} data-page={tab}>
      {tab==="Home"?<Landing go={go} scroll={scroll} recent={recent}/>:<>
        <div className="pageTitle">
          <h1>{tab==="Mystery Player"?<><MysteryMark/>Mystery <em>Player</em></>:tab==="Grid"?"Cricket Grid":tab==="Daily"?"Daily challenge":tab}</h1>
          <button className="back" onClick={()=>go(daily?"Daily":"Home")}><ChevronLeft size={16}/>{daily?"Daily":"Home"}</button>
        </div></>}
      <Games tab={tab} daily={daily} go={go}/>
      {tab==="Profile"&&ready&&<>{failed&&<p>Google login failed. Try again.</p>}<Profile key={`${user?.id}:${showResults}`} showResults={showResults} scroll={scroll} play={()=>go("Home")}/></>}
      {tab==="Feedback"&&<Feedback/>}
      {tab==="Admin"&&user?.admin&&<Admin/>}
      {tab==="Player stats"&&<Search/>}
    </main>
    {page&&<>
      <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData(page,origin)).replace(/</g,"\\u003c")}}/>
      <div className="shell gameGuide">
        <h2>{page.heading}</h2><p>{page.guide}</p>
        <div aria-label="Explore Kricket11">{pages.filter(p=>p!==page).map(p=>
          <a key={p.path} href={p.path} onClick={e=>{
            if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
            e.preventDefault();go(p.route);
          }}>{p.name}</a>)}</div>
      </div>
    </>}
    <footer className="shell"><span>IPL archive · Regular innings only. Adapted from <a href="https://cricsheet.org/">Cricsheet</a> (<a href="https://opendatacommons.org/licenses/by/1-0/">ODC-By 1.0</a>) and <a href="https://www.wikidata.org/">Wikidata</a> (CC0).</span><button onClick={()=>go("Feedback")}>Feedback</button></footer>
  </>;
}
