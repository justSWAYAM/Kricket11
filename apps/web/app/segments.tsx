"use client";

import {GlassTabs,type GlassTabsProps} from "./liquid-glass/glass-tabs";

export function Segments<T extends string>(props:GlassTabsProps<T>){
  return <GlassTabs {...props} className="segments" highlightClassName="mintLens"/>;
}

export function Difficulty({hard,change}:{hard:boolean;change:(hard:boolean)=>void}){
  return <Segments aria-label="Difficulty" value={hard?"hard":"easy"}
    options={[{value:"easy",label:"Easy"},{value:"hard",label:"Hard"}]}
    onValueChange={value=>change(value==="hard")}/>;
}
