import type {Metadata} from "next";
import {cookies,headers} from "next/headers";
import {notFound} from "next/navigation";
import Kricket from "../kricket";
import {byPath} from "../site";
import {origin} from "../origin";

type Props={params:Promise<{slug?:string[]}>};
async function resolvePage({params}:Props){
  const {slug=[]}=await params;
  return byPath("/"+slug.join("/"))??notFound();
}
export async function generateMetadata(props:Props):Promise<Metadata>{
  const {path,title,description}=await resolvePage(props);
  const url=origin()+path;
  const images=[{url:origin()+"/kricket11.jpg",width:1200,height:630,alt:"Kricket11 · IPL cricket games and quizzes"}];
  return {title,description,alternates:{canonical:url},
    openGraph:{type:"website",url,title,description,siteName:"Kricket11",locale:"en_IN",images},
    twitter:{card:"summary_large_image",title,description,images}};
}
export default async function Page(props:Props){
  const page=await resolvePage(props);
  const lastGame=(await cookies()).get("quickPlay")?.value;
  return <Kricket initialRoute={page.route} lastGame={lastGame} origin={origin()} nonce={(await headers()).get("x-nonce")??""}/>;
}
