import {loadMoc,ModelInstance} from './mochi.mjs';
import {gpu,cpu} from './paint.mjs';

import {createMotion,compose} from './motion.mjs?v=8';

const clamp=(n,a=-1,b=1)=>Math.min(b,Math.max(a,n));
const mix=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const asset=p=>new URL(p+'?v=8',import.meta.url);
const picture=async file=>{const img=new Image();img.src=asset(file);await img.decode();return img};
async function get(file){const res=await fetch(asset(file));if(!res.ok)throw Error(file);return res;}
export async function start(canvas,getState,onTap,signal){
 const {anime,wide,costume}=getState(),front=anime&&!wide;
 const base=front?'front/':anime?'anime/':'',images=base+(costume==='uniform'?'':costume+'/');
 const spec=await (await get(base+'Sakurako.model3.json')).json();
 const ref=spec.FileReferences;
 const [bytes,tex]=await Promise.all([get(base+ref.Moc).then(res=>res.arrayBuffer()),picture(images+ref.Textures[0])]);
 if(signal.aborted)return;
 const model=loadMoc(new Uint8Array(bytes)),s=new ModelInstance(model);
 const ids=model.parameters.ids.map(id=>[id.slice(5),s.parameterIndex(id)]);
 const list=model.meshes.ids.map((_,i)=>i);
 let gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
 let draw=gl?gpu(gl,tex,model.meshes):cpu(canvas,tex,model.meshes);
 const poses=anime?['wave']:['wave','candy','thinking','ok','ponder','phone'];
 const gesturePoses=['ok','ponder','phone'];
 const okList=list.filter(i=>!/^(GazeR|EyelidR)$/.test(model.meshes.ids[i]));
 // The phone, fingers and cuff turn together around the elbow. Blend into the
 // jacket at the sleeve seam, keeping the face rig and original vertices intact.
 const armMeshes=list.filter(i=>['FaceAndLocks','Knit'].includes(model.meshes.ids[i]));
 const posed={drawableVertices:s.drawableVertices.slice(),drawableVisible:s.drawableVisible,drawableOpacity:s.drawableOpacity};
 for(const i of armMeshes)posed.drawableVertices[i]=new Float32Array(s.drawableVertices[i].length);
 function presentPhone(drop){
   for(const i of armMeshes){
     const src=s.drawableVertices[i],dst=posed.drawableVertices[i];
     for(let j=0;j<src.length;j+=2){
       const x=src[j]*1024+512,y=768-src[j+1]*1024;
       const weight=ease(470,548,x)*(1-ease(739,856,x))*ease(544,590,y)*(1-ease(894,1110,y));
       const theta=drop*.105*weight,co=Math.cos(theta),si=Math.sin(theta);
       dst[j]=src[j]+((x-796)*(co-1)-(y-1080)*si)/1024;
       dst[j+1]=src[j+1]-((x-796)*si+(y-1080)*(co-1)+drop*62*weight)/1024;
     }
   }
   return posed;
 }
 const skins={rest:'rest'};
 for(const k of poses)picture(images+k+'.webp').then(t=>{skins[k]=t}).catch(()=>{canvas.dataset.failedPose=k});
 const mq=matchMedia('(prefers-reduced-motion:reduce)');
 const listen=(obj,k,fn)=>obj.addEventListener(k,fn,{signal});
 let t=0,prev=0,tick=0,startT=0,last=-1,display='neutral',mouth=0,tx=0,ty=0;
 const step=createMotion(anime),stage=canvas.closest('.stage'),dock=stage.querySelector('.dialogue-dock'),controls=stage.querySelector('.stage-top');
 let tapAt=-99,touch=false,view=null,drag=null,held=false,raf=0,active=true,lastKey='';
 const track=e=>{
   const r=canvas.getBoundingClientRect();
   touch=e.pointerType!=='mouse';
   if(!view)return;
   const dx=e.clientX-r.left-view.x-(front?514:anime?491:538)*view.scale;
   const dy=e.clientY-r.top-view.y-(front?404:anime?272:391)*view.scale;
   const range=Math.max(75,Math.min(.43*r.width,view.scale*(anime&&!front?310:448)));
   tx=clamp(dx/range);ty=clamp(dy/(range*.92));
   tapAt=t;
 };
 listen(canvas,'pointermove',track);
 listen(canvas,'pointerdown',e=>{
   if(!e.isPrimary)return;
   drag=[e.clientX,e.clientY];held=true;track(e);canvas.setPointerCapture(e.pointerId);
 });
 listen(canvas,'pointercancel',()=>{held=false;drag=null;tapAt=-99});
 listen(canvas,'pointerup',e=>{
   if(!e.isPrimary)return;
   held=false;track(e);
   const d=drag;drag=null;
   if(!d||Math.hypot(e.clientX-d[0],e.clientY-d[1])>12||!view)return;
   const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left-view.x)/view.scale,y=(e.clientY-r.top-view.y)/view.scale;
   if(display==='wave'&&(front?x>790&&y>319&&y<835:anime?x>652&&y>177&&y<496:x>770&&y>472&&y<886))onTap('five');
   else if(front?Math.hypot(x-564,y-553)<108:display==='candy'&&Math.hypot(x-500,y-(anime?345:537))<135)onTap('flavor');
   else if(y<(front?345:anime?205:305)&&x>214&&x<870)onTap('hair');
   else if(x<165||x>911)onTap('look');
   else onTap('greet');
 });
 listen(canvas,'pointerleave',()=>{if(!held&&!touch)tapAt=-99});
 listen(canvas,'keydown',e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();onTap(display==='wave'?'five':'greet')}
   if(!e.key.startsWith('Arrow'))return;
   e.preventDefault();tapAt=t;touch=false;
   tx=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
   ty=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;
 });
 listen(canvas,'webglcontextlost',e=>{e.preventDefault();active=false});
 listen(canvas,'webglcontextrestored',()=>{draw=gpu(gl,tex,model.meshes);active=true;lastKey=''});
 listen(document,'visibilitychange',()=>{prev=0;tick=0;lastKey='';});
 function frame(now){
   if(signal.aborted)return;
   raf=requestAnimationFrame(frame);
   if(!active||document.hidden||now-tick<(gl?15:47))return;
   tick=now;
   const dt=prev?Math.min(.065,(now-prev)/1000):.016;
   prev=now;t+=dt;
   const w=canvas.clientWidth,h=canvas.clientHeight;if(w<1||h<1)return;
   const a=getState(),still=mq.matches||a.level===0, gain=still?0:(a.level===2?1:.66);
   const conversational=gesturePoses.includes(a.action);
   const requestedSkin=!conversational&&poses.includes(a.emotion)?a.emotion:'rest';
   const current=skins[requestedSkin]?a.emotion:'neutral';
   if(last!==a.reactionId||current!==display){
     startT=t;last=a.reactionId;display=current;canvas.dataset.pose=display;
   }
   const elapsed=t-startT;
   const smile=display==='happy',shy=display==='shy',wave=display==='wave',think=display==='thinking',suck=display==='candy',sad=display==='cry',pout=display==='angry';
   const trackWeight=held?1:1-ease(touch?.35:1.6,touch?1.04:2.7,t-tapAt);
   const {lift,zoom,breath,params}=step({t,dt,elapsed,wave,think,suck,smile,pout,sad,shy,action:a.action,speaking:a.speaking,reactionId:a.reactionId,still,gain,tx,ty,trackWeight,held});
   const phone=a.action==='phone';
   const poseTime=a.action==='ok'?3.05:phone?4.26:3.78;
   const gestureTime=elapsed-(still?0:.135);
   const useGesture=conversational&&skins[anime?'wave':a.action]&&gestureTime>=0&&(gestureTime<poseTime||a.speaking);
   // A manual thinking expression stays on until changed. A short conversational
   // gesture takes precedence and can interrupt a wave without drawing two arms.
   const cel=anime&&skins.wave?(useGesture?a.action:think?'thinking':''):'';
   const showingWave=wave||(anime&&!cel&&lift>0);
   const skinName=cel||(useGesture?a.action:showingWave?'wave':skins[requestedSkin]?requestedSkin:'rest');
   if(canvas.dataset.skin!==skinName)canvas.dataset.skin=skinName;
   const spoken=a.speaking&&elapsed>0;
   const voiced=a.mouth?.();
   const amount=voiced!=null?voiced*.68:spoken&&(front||!suck)?(.27+.51*Math.abs(Math.sin(12*elapsed)))*(.68+.23*Math.cos(elapsed*6.21))*(shy||sad?.57:1):0;
   mouth=mix(mouth,amount,spoken?28:35,dt);
   const m=mouth<.074||(suck&&!front)||still?0:Math.min(.82,.15+mouth);
   const raise=still?1:ease(0,.35,think?elapsed:gestureTime);
   const release=still||think||a.speaking?0:ease(poseTime-.32,poseTime,gestureTime);
   const p={...params,MouthOpenY:m,MouthForm:(smile||a.action==='five')?1:0,
     Ponder:+(cel==='ponder'||cel==='thinking'),Phone:+(cel==='phone'),Okay:+(cel==='ok'),GestureLift:raise*(1-release),
     Blush:+shy,Tears:+sad,Pout:+pout,Wave:+showingWave,Candy:+(suck&&!showingWave)};
   const pad=controls?.offsetHeight?(w<720?Math.min(56,h*.18):32):16;
   const caption=dock.offsetTop<1?0:dock.offsetHeight;
   const dpr=gl?Math.min(2,devicePixelRatio,1650/Math.max(w,h)):Math.min(1,530/Math.max(w,h));
   const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
   const key=[display,skinName,cw,ch,a.reactionId,a.wide,pad,caption].join('/');
   if(still&&lastKey===key)return;
   lastKey=still?key:'';
   if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
   for(const [id,i] of ids)s.setParameter(i,p[id]??0);
   s.evaluate();
   view=compose({anime,wide:anime&&a.wide,zoom,w,h,pad,caption,breath});
   const drop=still?0:1-ease(0,.41,gestureTime)+ease(poseTime-.38,poseTime,gestureTime);
   draw(!anime&&skinName==='ok'?okList:list,!anime&&skinName==='phone'&&drop>0?presentPhone(drop):s,view,cel?skins.wave:skins[skinName]||'rest');
   if(!canvas.dataset.engine){canvas.dataset.costume=costume;canvas.dataset.framing=front?'front':wide?'full':'original';canvas.dataset.engine=gl?'MOC3 WebGL':'MOC3 Canvas';canvas.dataset.parts=String(list.length);canvas.dataset.style=anime?'anime':'studio'}
 }
 signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);gl?.getExtension('WEBGL_lose_context')?.loseContext()},{once:true});
 frame(performance.now());
}

