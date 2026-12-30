import {loadMoc,ModelInstance} from './mochi.mjs';
import {gpu,cpu} from './paint.mjs';

const clamp=(n,a=-1,b=1)=>Math.min(b,Math.max(a,n));
const mix=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const peak=(x,mean,duration)=>Math.exp(-(((x-mean)/duration)**2));
const asset=p=>new URL(p,import.meta.url);
const picture=async file=>{const img=new Image();img.src=asset(file);await img.decode();return img};
async function get(file){const res=await fetch(asset(file));if(!res.ok)throw Error(file);return res;}
export async function start(canvas,getState,onTap,signal){
 const anime=getState().anime,base=anime?'anime/':'';
 const spec=await (await get(base+'Sakurako.model3.json')).json();
 const ref=spec.FileReferences;
 const [bytes,tex]=await Promise.all([get(base+ref.Moc).then(res=>res.arrayBuffer()),picture(base+ref.Textures[0])]);
 if(signal.aborted)return;
 const model=loadMoc(new Uint8Array(bytes)),s=new ModelInstance(model);
 const ids=model.parameters.ids.map(id=>[id.slice(5),s.parameterIndex(id)]);
 const list=model.meshes.ids.map((_,i)=>i);
 let gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
 let draw=gl?gpu(gl,tex,model.meshes):cpu(canvas,tex,model.meshes);
 const skins={rest:'rest'};
 for(const k of (anime?['wave']:['wave','candy','thinking']))picture(base+k+'.webp').then(t=>{skins[k]=t}).catch(()=>{canvas.dataset.failedPose=k});
 const mq=matchMedia('(prefers-reduced-motion:reduce)');
 const listen=(obj,k,fn)=>obj.addEventListener(k,fn,{signal});
 let t=0,prev=0,tick=0,startT=-9,last=-1,blinkAt=2.38,b0=-10,blinkNo=0,display='neutral';
 let tx=0,ty=0,px=0,py=0,gx=0,gy=0,roll=0,tilt=0,turn=0;
 let dest=0,spring=0,vel=0,top=0,mouth=0,breath=0,zoom=0;
 let tapAt=-99,touch=false,view=null,drag=null,held=false,raf=0,active=true,lastKey='';
 const track=e=>{
   const r=canvas.getBoundingClientRect();
   touch=e.pointerType!=='mouse';
   tx=clamp(((e.clientX-r.left)/r.width-.5)*2.6);
   ty=clamp(((e.clientY-r.top)/r.height-.38)*2.4);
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
   if(display==='wave'&&(anime?x>652&&y>177&&y<496:x>770&&y>472&&y<886))onTap('five');
   else if(display==='candy'&&Math.hypot(x-500,y-(anime?345:537))<135)onTap('flavor');
   else if(y<(anime?205:305)&&x>214&&x<870)onTap('hair');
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
   const skinName=(anime?['wave']:['wave','candy','thinking']).includes(a.emotion)?a.emotion:'rest';
   const current=skins[skinName]?a.emotion:'neutral';
   if(last!==a.reactionId||current!==display){
     startT=t;last=a.reactionId;
     if(display!==current&&!still&&current!=='wave'&&current!=='candy'&&a.action!=='wink')blinkAt=t+.045;
     display=current;canvas.dataset.pose=display;
   }
   const elapsed=t-startT;
   const smile=display==='happy',shy=display==='shy',wave=display==='wave',think=display==='thinking',suck=display==='candy',sad=display==='cry',pout=display==='angry';
   const wink=a.action==='wink'?peak(elapsed,.41,.24):0;
   if(t>=blinkAt){b0=t;blinkAt=t+(++blinkNo%6===0?.31:2.85+Math.random()*2.8)}
   const blink=ease(0,.057,t-b0)*(1-ease(.115,.212,t-b0));
   const trackWeight=held?1:1-ease(touch?.35:1.7,touch?1.05:2.95,t-tapAt);
   const glance=(peak(t%13.92,3.6,.58)-peak(t%13.92,9.83,.77))*(a.speaking?.35:1);
   const aside=(think?.84:shy?-.7:suck?.45:0)*peak(elapsed,1.15,1.25);
   const aimX=tx*trackWeight+(1-trackWeight)*(.7*glance+aside);
   const aimY=ty*trackWeight+(1-trackWeight)*((shy||sad?.74:think?-.57:0)*peak(elapsed,1.3,1.77)+Math.sin(t*.89)*.08);
   gx=mix(gx,aimX,22,dt);gy=mix(gy,aimY,20,dt);
   px=mix(px,aimX,5.8,dt);py=mix(py,aimY,5.2,dt);
   const nod=a.action==='nod'?peak(elapsed,.34,.158)+.72*peak(elapsed,.79,.16):0;
   const tap=a.action==='five'?peak(elapsed,.21,.16):0;
   const intro=peak(elapsed,.42,.33)-.31*peak(elapsed,.93,.32);
   const poseScale=suck?.42:think?.60:wave?.8:1;
   const breathing=(Math.sin(t*1.53-.5)+.23*Math.sin(t*3.06-.35))*.39+.51;
   const spoken=a.speaking&&elapsed>0;
   const beat=spoken?Math.sin(elapsed*6.25)*Math.sin(elapsed*2.7):0;
   const tiltGoal=-py*10+1.65*Math.sin(t*1.39)+1.7*beat+(shy||sad?-6:smile?3:0)+intro*(wave?6:-4)-15*nod+6*tap;
   const rollGoal=px*3.1+1.22*Math.sin(t*1.15)+.55*Math.sin(t*.69+.1)
     +(shy?-3.5:think?3.2:sad?1.7:smile?-2:wave?-2.2:0)+intro*(wave?-2.6:2.6)-wink*3;
   turn=mix(turn,clamp(px*17+3.15*Math.sin(.79*t)+intro*(pout?-11:4),-20,20)*poseScale,7,dt);
   tilt=mix(tilt,clamp(tiltGoal,-14,14)*(nod?1:poseScale),nod?15:9,dt);
   roll=mix(roll,clamp(rollGoal,-6,6)*poseScale,8,dt);
   dest=roll*.21+turn*.027;
   vel+=(47*(dest-spring)-8.2*vel)*dt;spring+=vel*dt;
   const hair=clamp((spring-dest)*1.6+.2*Math.sin(t*1.61)+.09*Math.sin(t*2.65));
   top=mix(top,hair,6.8,dt);
   const handPhase=elapsed*5.95+.34*Math.sin(elapsed*2.02);
   const energy=ease(0,.30,elapsed)*(1-.78*ease(2.5,4,elapsed))+.38*peak(elapsed%8.2,6.42,.87);
   const elbow=energy*(1.7*Math.sin(handPhase)+.33*Math.sin(2.96*elapsed))-.8*tap;
   const wrist=energy*(6.2*Math.sin(handPhase-.72)-1.0)-4*tap;
   const amount=spoken&&!suck?(.27+.51*Math.abs(Math.sin(12*elapsed)))*(.68+.23*Math.cos(elapsed*6.21))*(shy||sad?.57:1):0;
   mouth=mix(mouth,amount,spoken?28:35,dt);
   const m=mouth<.074||suck||still?0:Math.min(.82,.15+mouth);
   const p={AngleX:gain*turn,AngleY:gain*tilt,AngleZ:gain*roll,HairSwing:gain*hair,HairTop:gain*clamp(.35*Math.sin(t*2.6)+top*1.9),
     EyeBallX:gain*gx,EyeBallY:gain*gy,EyeLOpen:still?1:1-Math.max(ease(.21,.63,blink),ease(.16,.5,wink)),EyeROpen:still?1:1-ease(.21,.63,blink),
     Breath:gain*breathing,MouthOpenY:m,MouthForm:(smile||a.action==='five')?1:0,
     Blush:+shy,Tears:+sad,Pout:+pout,Wave:+wave,Candy:+suck,WaveElbow:gain*elbow,WaveWrist:gain*wrist};
   const dpr=gl?Math.min(2,devicePixelRatio,1650/Math.max(w,h)):Math.min(1,530/Math.max(w,h));
   const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
   const key=[display,cw,ch,a.reactionId,a.wide].join('/');
   if(still&&lastKey===key)return;
   lastKey=still?key:'';
   if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
   for(const [id,i] of ids)s.setParameter(i,p[id]??0);
   s.evaluate();
   breath=still?0:gain*(breathing*5+1.4*beat+2*intro-6*tap);
   zoom=still?+wave:mix(zoom,+wave,11,dt);
   const pad=h<295?12:w<=570?Math.min(54,h*.125):Math.min(36,h*.061);
   const wide=anime&&a.wide;
   const scale=(anime?Math.min(w/(650+zoom*103),(h-pad)/(wide?1928:659+53*zoom)):
    Math.min(w/(920+zoom*123),(h-pad)/(1050+zoom*40)))*(1+.006*gain*breathing);
   const x=w/2-(anime?470+zoom*60:540+zoom*9)*scale+gain*(3.5*Math.sin(t*.87)+px*5)*scale;
   const y=(anime?pad-50*scale:Math.max(pad,h-1380*scale))-breath*scale;
   view={x,y,scale,w,h};
   draw(list,s,view,skins[skinName]||'rest');
   if(!canvas.dataset.engine){canvas.dataset.engine=gl?'MOC3 WebGL':'MOC3 Canvas';canvas.dataset.parts=String(list.length);canvas.dataset.style=anime?'anime':'studio'}
 }
 signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);gl?.getExtension('WEBGL_lose_context')?.loseContext()},{once:true});
 frame(performance.now());
}

