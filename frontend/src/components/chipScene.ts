import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

function artwork(die: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext("2d")!;
  let seed = 41;
  const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  g.fillStyle = die ? "#38332e" : "#254039";
  g.fillRect(0,0,1024,1024);
  if (die) {
    const palette = ["#b99a75","#ab7652","#77938a","#b8ac91","#998790","#7c8176"];
    for (let y=0;y<8;y++) for(let x=0;x<8;x++) {
      const px=10+x*126, py=10+y*126;
      g.fillStyle=palette[Math.floor(rand()*palette.length)];
      g.fillRect(px,py,120,120);
      for(let row=0;row<8;row++) for(let col=0;col<4;col++) {
        const a=px+3+col*29, b=py+3+row*14;
        g.fillStyle=rand()>.5?"#52504a":"#736351"; g.fillRect(a,b,26,11);
        g.fillStyle="#d3b48e";
        for(let k=0;k<8;k++) g.fillRect(a+2+k*3,b+1,1,8);
      }
    }
  } else {
    for(let side=0;side<4;side++){
      g.save();g.translate(512,512);g.rotate(side*Math.PI/2);
      for(let i=-48;i<=48;i++){
        const x=i*8.8, bend=320+rand()*49;
        g.strokeStyle=rand()>.35?"#c9a771":"#927d58";g.lineWidth=1.8;
        g.beginPath();g.moveTo(x*.66,-240);g.lineTo(x*.66,-bend+Math.abs(x*.34));g.lineTo(x,-bend);g.lineTo(x,-440);g.stroke();
        g.fillStyle="#d8bc85";g.fillRect(x-2.5,-466,5,21);
        g.beginPath();g.arc(x,-438,2.7,0,Math.PI*2);g.fill();
      }g.restore();
    }
    g.fillStyle="#dfd8bd";g.font="15px monospace";g.fillText("VERILOOP    /    Si",54,992);
    g.beginPath();g.arc(46,47,7,0,Math.PI*2);g.fill();
  }
  for(let i=0;i<22000;i++){g.fillStyle=rand()>.5?"#ffffff12":"#00000018";g.fillRect(rand()*1024,rand()*1024,1,1);}
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export function mountChip(host: HTMLElement, opts: { animate?: boolean } = {}) {
  const animate = opts.animate ?? false;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-4,4,3,-3,.1,60);
  camera.position.set(6.6,6.3,7.7);camera.lookAt(0,.35,0);
  const room=new RoomEnvironment(), pmrem=new T.PMREMGenerator(renderer);
  const env=pmrem.fromScene(room,.035);scene.environment=env.texture;
  room.dispose();pmrem.dispose();
  const key=new T.DirectionalLight(0xffe3bd,3.1);key.position.set(-3,7,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.015;scene.add(key);
  const rim=new T.DirectionalLight(0xcceaff,2.6);rim.position.set(4,2,-3);scene.add(rim);
  const group=new T.Group(), board=new T.Group(), frame=new T.Group(), die=new T.Group();
  scene.add(group);group.add(board,frame,die);
  function slab(parent:T.Group,size:number,height:number,y:number,color:string,metalness:number){
    const obj=new T.Mesh(new RoundedBoxGeometry(size,height,size,2,Math.min(.055,height*.2)),new T.MeshStandardMaterial({color,metalness,roughness:.32}));
    obj.position.y=y;obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);
  }
  const textures=[artwork(false),artwork(true)];
  function surface(parent:T.Group,size:number,y:number,map:T.Texture,metalness:number){
    const face=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshStandardMaterial({map,metalness,roughness:.32}));
    face.rotation.x=-Math.PI/2;face.position.y=y;face.receiveShadow=true;parent.add(face);
  }
  slab(board,4.05,.24,0,"#182b27",.42);
  for(let i=0;i<3;i++)slab(board,4.055,.012,-.085+i*.059,"#9b8058",.82);
  surface(board,3.99,.121,textures[0],.52);
  // Ceramic decoupling capacitors with plated end terminations around the package.
  const parts = new T.InstancedMesh(new T.BoxGeometry(.085,.055,.16),new T.MeshStandardMaterial({color:"#574c3a",metalness:.35,roughness:.38}),32);
  const ends = new T.InstancedMesh(new T.BoxGeometry(.09,.061,.037),new T.MeshStandardMaterial({color:"#cbc5b7",metalness:.92,roughness:.24}),64);
  const transform = new T.Object3D();
  for(let side=0;side<4;side++) for(let i=0;i<8;i++){
    const angle=side*Math.PI/2, radius=1.57, along=(i-3.5)*.22;
    const id=side*8+i;
    transform.rotation.y=angle;
    const place=(offset:number)=>{
      transform.position.set(along*Math.cos(angle)+(radius+offset)*Math.sin(angle),.157,(radius+offset)*Math.cos(angle)-along*Math.sin(angle));
      transform.updateMatrix();
    };
    place(0);parts.setMatrixAt(id,transform.matrix);
    place(-.065);ends.setMatrixAt(2*id,transform.matrix);
    place(.065);ends.setMatrixAt(2*id+1,transform.matrix);
  }
  parts.castShadow=true;ends.castShadow=true;board.add(parts,ends);
  slab(frame,2.83,.15,.20,"#bc8c57",.91);slab(frame,2.72,.07,.30,"#333a36",.65);
  slab(die,2.58,.10,.385,"#bfb6a5",.93);surface(die,2.53,.436,textures[1],.79);
  // Live verification overlay on the die: 8x8 cells flash red (bug injected) then green (caught).
  const ov=document.createElement("canvas");ov.width=ov.height=256;const og=ov.getContext("2d")!;
  const ovTex=new T.CanvasTexture(ov);ovTex.colorSpace=T.SRGBColorSpace;
  const ovMat=new T.MeshBasicMaterial({map:ovTex,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  const ovMesh=new T.Mesh(new T.PlaneGeometry(2.53,2.53),ovMat);ovMesh.rotation.x=-Math.PI/2;ovMesh.position.y=.44;die.add(ovMesh);
  const cells=Array.from({length:64},()=>({t:-1,caught:false}));
  let nextBug=0;
  function drawOverlay(now:number){
    if(now>nextBug){const c=cells[Math.floor(Math.random()*64)];if(c.t<0){c.t=now;c.caught=false;}nextBug=now+420;}
    og.clearRect(0,0,256,256);
    cells.forEach((c,i)=>{if(c.t<0)return;const age=now-c.t;
      if(age>700)c.caught=true;
      if(age>2600){c.t=-1;return;}
      const a=c.caught?Math.max(0,1-(age-700)/1900):Math.min(1,age/150);
      og.fillStyle=c.caught?`rgba(70,255,150,${a*.75})`:`rgba(255,70,60,${a*(.55+.35*Math.sin(age/45))})`;
      og.fillRect((i%8)*32+2,Math.floor(i/8)*32+2,28,28);});
    ovTex.needsUpdate=true;
  }
  // Signal pulses travelling from the die edge out across the package routing.
  const N=40, pulses=new T.InstancedMesh(new T.SphereGeometry(.035,8,8),new T.MeshBasicMaterial({color:"#8dffc0",toneMapped:false}),N);
  const lane=Array.from({length:N},(_,i)=>({side:i%4,off:((i*0.37)%1-.5)*2.2,phase:Math.random()}));
  const pm=new T.Object3D();
  function drawPulses(now:number){
    lane.forEach((l,i)=>{const t=(now/2200+l.phase)%1, r=1.32+t*.62, a=l.side*Math.PI/2;
      const x=l.off*Math.cos(a)+r*Math.sin(a), z=r*Math.cos(a)-l.off*Math.sin(a);
      pm.position.set(x,.145+spreadV*.0,z);pm.scale.setScalar(Math.sin(Math.PI*t)*1.1+.05);pm.updateMatrix();pulses.setMatrixAt(i,pm.matrix);});
    pulses.instanceMatrix.needsUpdate=true;
  }
  board.add(pulses);
  let spreadV=0;
  const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.ShadowMaterial({opacity:.38}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.23;floor.receiveShadow=true;scene.add(floor);
  const glow=new T.PointLight(0x7dffb0,0,4.5,2);glow.position.set(0,.9,0);die.add(glow);
  let visible=true, spread=0, hoverX=0, hoverY=0, raf=0;
  function paint(now=performance.now()){raf=0;spreadV=spread;
    const idle=animate?Math.sin(now/3800)*.07:0;
    group.rotation.y=-.19+spread*.26+hoverX*.10+idle;group.rotation.x=hoverY*.045;group.position.y=animate?Math.sin(now/1700)*.04:0;
    if(animate){drawOverlay(now);drawPulses(now);}
    glow.intensity=(animate?1.6+Math.sin(now/520)*.9:1.2)*(1+spread*1.4);
    frame.position.y=spread*.46;die.position.y=spread*1.06;renderer.render(scene,camera);
    if(animate&&visible)raf=requestAnimationFrame(paint);}
  function schedule(){if(!raf)raf=requestAnimationFrame(paint);}
  function size(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    const half=Math.max(2.50,3.06*h/w);camera.top=half;camera.bottom=-half;camera.left=-half*w/h;camera.right=-camera.left;camera.updateProjectionMatrix();renderer.setSize(w,h);schedule();}
  const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)schedule();});io.observe(host);
  const resize=new ResizeObserver(size);resize.observe(host);host.appendChild(renderer.domElement);size();paint();
  return {update(s:number,x:number,y:number){spread=s;hoverX=x;hoverY=y;schedule();},
    dispose(){io.disconnect();glow.dispose();ovTex.dispose();ovMat.dispose();cancelAnimationFrame(raf);scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});textures.forEach(t=>t.dispose());env.dispose();key.shadow.dispose();renderer.dispose();renderer.domElement.remove();}};
}
