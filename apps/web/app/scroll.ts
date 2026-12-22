"use client";
import Lenis from "lenis";
import {useLayoutEffect,useRef} from "react";

export type ScrollDriver={
  engine?:Lenis;
  paint?:(y:number)=>void;
};

// One wheel interpolator per page. Native touch, editable fields, dialogs and
// nested lists keep their own momentum and keyboard behaviour.
export function usePageScroll(page:string){
  const driver=useRef<ScrollDriver>({}).current;
  useLayoutEffect(()=>{
    const engine=new Lenis({
      autoRaf:true,lerp:.095,smoothWheel:true,syncTouch:false,
      respectReducedMotion:true,stopInertiaOnNavigate:true,
      // Scores and search results arrive after mount. Read the real scroll
      // limit on those pages instead of waiting for a debounced resize.
      naiveDimensions:page!=="Home",
      prevent:node=>node.matches?.("dialog,textarea,select,[role=listbox],.scroll,.roomPan")
    });
    driver.engine=engine;
    engine.on("scroll",({scroll})=>driver.paint?.(scroll));
    driver.paint?.(window.scrollY);
    return ()=>{engine.destroy();delete driver.engine};
  },[driver,page]);
  return driver;
}
