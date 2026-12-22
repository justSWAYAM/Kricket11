"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Camera,Copy,Download,MessageCircle,Share2,X} from "lucide-react";
import {streakCard} from "./streak-card";

type Card={file:File;src:string;native:boolean};

function ShareDialog({score,close}:{score:number;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [card,setCard]=useState<Card>();
  const [notice,setNotice]=useState("");
  const [failed,setFailed]=useState(false);
  const caption=`I got ${score} in a row on Cricket11 Higher or Lower. Can you beat my IPL streak? ${location.origin}/#Higher%20or%20Lower`;
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    let live=true,src="";
    streakCard(score).then(file=>{
      if(!live)return;
      src=URL.createObjectURL(file);
      let native=false;
      try{native=!!navigator.share&&!!navigator.canShare?.({files:[file]})}catch{}
      setCard({file,src,native});
    }).catch(()=>{if(live)setFailed(true)});
    return ()=>{live=false;if(src)URL.revokeObjectURL(src)};
  },[score]);
  async function copy(){
    if(!card)return;
    try{
      await navigator.clipboard.write([new ClipboardItem({"image/png":card.file})]);
      setNotice("Image copied. Paste it into your chat or story.");
    }catch{setNotice("Copy unavailable. Save the image or press and hold the preview.")}
  }
  async function send(story:boolean){
    if(!card)return;
    const help=story?"Add the saved image to your Instagram Story from your gallery.":"Save the image and attach it in WhatsApp, or send the challenge link below.";
    if(!card.native){setNotice(help);return}
    try{
      setNotice("");
      const chat={files:[card.file],text:caption};
      await navigator.share(!story&&navigator.canShare(chat)?chat:{files:[card.file]});
    }catch(error){
      if((error as Error).name!=="AbortError")setNotice(story?"Save the image and add it to your Instagram Story from your gallery.":help);
    }
  }
  return <dialog className="storyDialog" ref={dialog} aria-labelledby="storyTitle" onClose={close}
    onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <div className="storyBody">
      <button className="closeStory" aria-label="Close sharing" onClick={()=>dialog.current?.close()}><X size={19}/></button>
      <div className="storyPreview">{card?<img src={card.src} alt={`Cricket11 Higher or Lower: ${score} in a row`}/>:
        <span role="status">{failed?"Image unavailable":"Making your card…"}</span>}</div>
      <div className="storyActions">
        <h2 id="storyTitle">Share your streak</h2>
        <p>{card?.native?"Choose Instagram Stories or WhatsApp in your phone’s share sheet.":"Story size · 1080 × 1920 PNG"}</p>
        {card&&
          <div className="storyButtons">
            {card.native?<button onClick={()=>send(true)}><Camera/>Instagram Stories</button>:
              <a href={card.src} download={card.file.name} onClick={()=>void send(true)}><Camera/>Save for Instagram Stories</a>}
            {card.native?<button onClick={()=>send(false)}><MessageCircle/>WhatsApp</button>:
              <a href={`https://wa.me/?text=${encodeURIComponent(caption)}`} target="_blank" rel="noopener noreferrer"><MessageCircle/>WhatsApp link</a>}
            <button onClick={copy}><Copy/>Copy image</button>
            <a href={card.src} download={card.file.name}><Download/>Save image</a>
          </div>
        }
        <div className="shareNotice" role="status">{notice}</div>
        {card?.native&&<a className="challengeLink" href={`https://wa.me/?text=${encodeURIComponent(caption)}`} target="_blank" rel="noopener noreferrer">Send challenge link on WhatsApp</a>}
        {failed&&<textarea aria-label="Copy challenge" readOnly onFocus={e=>e.target.select()} value={caption}/>}
      </div>
    </div>
  </dialog>;
}

export function ShareRun({score}:{score:number}){
  const [open,setOpen]=useState(false);
  return <div className="shareRun">
    <button aria-haspopup="dialog" onClick={()=>setOpen(true)}><Share2 size={16}/>Share streak</button>
    {open&&createPortal(<ShareDialog score={score} close={()=>setOpen(false)}/>,document.body)}
  </div>;
}
