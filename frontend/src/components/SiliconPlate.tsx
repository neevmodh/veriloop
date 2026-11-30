import { useEffect, useRef } from "react";

// Orthographic projection of a die, its copper routing, and the package substrate.
export function SiliconPlate() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    function draw() {
      if (!el) return;
      const ctx = el.getContext("2d");
      if (!ctx) return;
      const width = el.clientWidth, height = el.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(devicePixelRatio, 2);
      el.width = width * dpr; el.height = height * dpr;
      const scale = Math.min(width / 510, height / 410);
      ctx.setTransform(scale*dpr, 0, 0, scale*dpr, width*dpr*.5, height*dpr*.58);
      const project = (x:number,y:number,z:number) => [(x-y)*.90,(x+y)*.43-z];
      function line(points:number[][], color:string, weight=1, fill=false) {
        if (!ctx) return;
        ctx.beginPath();
        points.forEach(([x,y,z],i)=>{ const [a,b]=project(x,y,z); if(i) ctx.lineTo(a,b); else ctx.moveTo(a,b); });
        if(fill){ctx.closePath();ctx.fillStyle=color;ctx.fill();}
        else {ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke();}
      }
      function tile(x:number,y:number,w:number,h:number,z:number,color:string){
        line([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],color,1,true);
      }
      for(let i=-24;i<=24;i++){
        line([[i*16,-400,-40],[i*16,400,-40]],"#b2c3b04a",.65);
        line([[-400,i*16,-40],[400,i*16,-40]],"#b2c3b04a",.65);
      }
      for(let z=-24;z<0;z++)tile(-111,-111,222,222,z,z%4===0?"#69796b":"#324039");
      tile(-111,-111,222,222,0,"#4d655b");
      for(let i=-98;i<101;i+=5){
        for(const axis of [0,1]){
          const path=[[i,63,1],[i,78,1],[i*1.08,86,1],[i*1.08,103,1]];
          for(const sign of [-1,1])line(path.map(([x,y,z])=>axis?[sign*y,x,z]:[x,sign*y,z]),"#d3ac76",1.35);
          tile(axis?104:i,axis?i:104,axis?5:2.4,axis?2.4:5,1,"#ead1a1");
        }
      }
      for(let z=1;z<13;z++)tile(-74,-74,148,148,z,z%3===0?"#e3aa69":"#765333");
      tile(-74,-74,148,148,13,"#d99a59");
      tile(-69,-69,138,138,14,"#282e2a");
      for(let i=0;i<6;i++)for(let j=0;j<6;j++){
        const x=-66+i*22,y=-66+j*22;
        tile(x,y,20,20,15,["#977548","#87603f","#b89053","#637467"][(i*7+j*5)%4]);
        for(let k=2;k<20;k+=2)line([[x+k,y+1,16],[x+k,y+18,16]],"#e5c48b",.75);
        for(let k=3;k<19;k+=5)line([[x+1,y+k,16],[x+19,y+k,16]],"#42483d",1);
      }
    }
    const resize=new ResizeObserver(draw); resize.observe(el); draw();
    return ()=>resize.disconnect();
  },[]);
  return <canvas ref={canvas} className="silicon" role="img" aria-label="Isometric illustration of a silicon die and its copper interconnects" />;
}
