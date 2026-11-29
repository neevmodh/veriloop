import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { Layers3 } from "lucide-react";
import { SiliconPlate } from "./SiliconPlate";
import type { mountChip } from "./chipScene";

export function ChipExhibit() {
  const exhibit=useRef<HTMLDivElement>(null);
  const host=useRef<HTMLDivElement>(null), view=useRef<ReturnType<typeof mountChip> | null>(null);
  const [ready,setReady]=useState(false), [override,setOverride]=useState<boolean | null>(null);
  const reduced=useReducedMotion(), {scrollYProgress}=useScroll({target:exhibit,offset:["center center","end start"]});
  const progress=useTransform(scrollYProgress,[0,.72],[0,1]);
  const spread=useSpring(0,{stiffness:95,damping:23});
  const px=useMotionValue(0),py=useMotionValue(0);
  const x=useSpring(px),y=useSpring(py);
  useEffect(()=>{
    function sync(){const value=override===null ? (reduced?0:progress.get()) : Number(override);
      if(reduced)spread.jump(value);else spread.set(value);}
    sync();return progress.on("change",sync);
  },[override,reduced,progress,spread]);
  useEffect(()=>{
    let active=true;
    const update=()=>view.current?.update(spread.get(),x.get(),y.get());
    const off=[spread.on("change",update),x.on("change",update),y.on("change",update)];
    const node=host.current!;
    function lost(){setReady(false);view.current?.dispose();view.current=null;}
    node.addEventListener("webglcontextlost",lost,true);
    import("./chipScene").then(({mountChip})=>{
      if(!active)return;view.current=mountChip(node);update();setReady(true);
    }).catch(()=>{if(active)setReady(false);});
    return ()=>{active=false;node.removeEventListener("webglcontextlost",lost,true);off.forEach(f=>f());view.current?.dispose();view.current=null;};
  },[spread,x,y]);
  return <div ref={exhibit} className="plate chip-exhibit" onPointerMove={e=>{
    if(reduced||e.pointerType!=="mouse")return;
    const rect=e.currentTarget.getBoundingClientRect();px.set((e.clientX-rect.left)/rect.width*2-1);py.set((e.clientY-rect.top)/rect.height*2-1);
  }} onPointerLeave={()=>{px.set(0);py.set(0);}}>
    {!ready && <SiliconPlate/>}
    <motion.div className="chip-stage" ref={host} role="img" aria-label="Three-dimensional silicon die, copper interposer and routed package substrate" animate={{opacity:ready?1:0}} transition={{duration:reduced?0:.45}}/>
    {ready && <button className="chip-control" onClick={()=>setOverride(override!==true)}><Layers3 size={15}/>{override===true?"Assemble chip":override===false?"Separate layers":"Inspect layers"}</button>}
  </div>;
}
