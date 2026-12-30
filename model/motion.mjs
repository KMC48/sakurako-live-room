const limit=(n,lo=-1,hi=1)=>Math.min(hi,Math.max(lo,n));
const approach=(from,to,k,dt)=>from+(to-from)*-Math.expm1(-k*dt);
const bell=(t,mu,width)=>Math.exp(-(((t-mu)/width)**2));
const smooth=t=>{const q=limit(t,0,1);return q*q*(3-2*q)};
const ease=(a,b,t)=>smooth((t-a)/(b-a));

// A bounded time step keeps the springs stable at 20fps and after a background tab resumes.
function spring(frequency,damping){
 let x=0,velocity=0;
 return (target,dt)=>{
   for(let left=dt;left>0;left-=1/120){
     const h=Math.min(left,1/120);
     velocity+=(frequency*frequency*(target-x)-2*damping*frequency*velocity)*h;
     x+=velocity*h;
   }
   return x;
 };
}
const sway=[
 [0,0],[.26,-.74],[.58,.92],[.91,-1],[1.26,.81],[1.61,-.68],[1.98,.40],
 [2.40,-.16],[2.89,.04],[3.26,0]
];
function greeting(t){
 for(let i=1;i<sway.length;i++){
   const [at,end]=sway[i],[before,start]=sway[i-1];
   if(t<=at)return start+(end-start)*ease(before,at,t);
 }
 return 0;
}

export function createMotion(anime){
 const headX=spring(anime?10:8,.96),headY=spring(anime?11:9,.95),headZ=spring(anime?10:7,.99);
 const hair=spring(6.9,.59), fringe=spring(11.8,.68), tip=spring(9,.50);
 const forearm=spring(16,.89),wrist=spring(20,.76);
 let px=0,py=0,eyeX=0,eyeY=0,raised=0,oldWave=false,handAt=-100,zoom=0;
 let scanAt=3.65,lookUntil=0,sx=0,sy=0,blinkAt=2.34,b0=-1,blinkCount=0,reaction=-1;
 const step=({t,dt,elapsed,wave,think,suck,smile,pout,sad,shy,action,speaking,reactionId,still,gain,tx,ty,trackWeight,held})=>{
   const phone=action==='phone', ponder=action==='ponder';
   const wink=action==='wink'&&elapsed<.88;
   const hit=action==='five'?bell(elapsed,.22,.136):0;
   if(reaction!==reactionId){
     reaction=reactionId;
     if(wink){blinkAt=t+2.42;b0=-1}
     else if(t>.35&&t-b0>1.2&&(shy||think||sad||phone||ponder||action==='ok'))blinkAt=t+.09;
     if(wave&&(!oldWave||action!=='five'))handAt=t+(anime&&!oldWave?.56:0);
   }
   if(wave!==oldWave){
     if(wave&&!oldWave)handAt=t+(anime?.56:0);
     oldWave=wave;
   }
   if(t>blinkAt){
     b0=t;blinkAt=t+(++blinkCount%7===0?.32:2.9+Math.random()*2.7);
   }
   // Shallow, brief fixations at irregular intervals, with a neutral resting gaze.
   if(t>scanAt){
     if(trackWeight<.04&&!speaking&&!wink){
       sx=(Math.random()<.5?-1:1)*(.28+.26*Math.random());
       sy=.08+Math.random()*.24;lookUntil=t+.40+Math.random()*.38;
       if(t-b0>2.2&&Math.random()<.55)blinkAt=t+.005;
     }
     scanAt=t+3.4+Math.random()*3.55;
   }
   if(trackWeight>.02||speaking)lookUntil=0;
   const attention=ease(.13,.40,elapsed)*(1-ease(1.05,1.72,elapsed));
   const reading=phone?ease(.095,.43,elapsed)*(1-ease(2.55,3.23,elapsed)):0;
   if(!held)trackWeight*=1-reading;
   const gazeX=(anime?.73:.4)*reading+(t<lookUntil?sx:0)+attention*(think||ponder?.65:shy?-.51:suck?.27:0);
   const gazeY=.98*reading+(t<lookUntil?sy:0)+attention*(shy||sad?.56:think||ponder?-.46:suck?.33:0);
   const targetX=limit(gazeX+(tx-gazeX)*trackWeight), targetY=limit(gazeY+(ty-gazeY)*trackWeight);
   // Eyes settle first. As the head catches up, release some ocular rotation.
   px=approach(px,targetX,7,dt);py=approach(py,targetY,6.6,dt);
   eyeX=approach(eyeX,targetX,29,dt);eyeY=approach(eyeY,targetY,26,dt);
   const nod=action==='nod'?bell(elapsed,.315,.148)+.56*bell(elapsed,.79,.17):0;
   const intro=reactionId===0?0:bell(elapsed,.39,.31)-.28*bell(elapsed,.88,.32);
   const breathTime=t*1.41+.19*Math.sin(t*.54);
   const breath=.5+.42*Math.sin(breathTime)+.065*Math.sin(2*breathTime-.57);
   const beat=speaking?Math.sin(elapsed*5.52)*Math.sin(elapsed*2.51):0;
   // The anime drawings have a hand braced against the head or mouth.
   // Don't orbit the skull around the pointer, stretch the jacket, or bounce
   // the whole canvas with every syllable. Only an explicit nod moves the head.
   const body=(think||ponder?.7:suck?.59:wave?.85:1)*.54;
   const yaw=anime?0:headX(limit(15.4*px+1.65*Math.sin(t*.79)+intro*(pout?-9:3.1),-19,19)*body,dt);
   const pitch=anime?headY(-5.3*nod,dt):headY(limit(-9.7*py-4*reading+1.22*Math.sin(breathTime-.34)+beat*1.2+(shy||sad?-4.7:smile?2.1:0)+intro*(wave?4:-3)-15*nod+5*hit,-14,14)*Math.max(body,nod*.73),dt);
   const tilt=anime?0:headZ(limit((px*2.8+.82*Math.sin(t*.91)+.41*Math.sin(t*.61+.21)+(shy?-3.2:think?3.4:sad?1.6:smile?-1.9:wave?-1.72:0)+intro*(wave?-1.3:1.86)-(wink?bell(elapsed,.35,.19)*2.9:0))*body*.54,-6,6),dt);
   // The root moves with the skull. Long locks, bangs and the top tuft have
   // different mass and return speeds. Their offsets vanish as the head rests.
   const root=tilt*.16+yaw*.045+pitch*.017;
   const lag=hair(root,dt)-root,front=fringe(root,dt)-root;
   const tail=tip(tilt*.22+yaw*.047-pitch*.016,dt)-(tilt*.22+yaw*.047-pitch*.016);
   const drift=anime?0:.074*Math.sin(breathTime-.8)+.033*Math.sin(t*2.63);
   const touch=action==='hair'?Math.sin(elapsed*13)*Math.exp(-elapsed*2.7):0;

   raised=still?+wave:limit(raised+(wave?1:-1)*dt/(anime?.66:.54),0,1);
   // Ease the camera out slightly ahead of the wrist. Wait to move in until
   // the hand is clear, so the fingertips never leave the mobile frame.
   zoom=still?+wave:(anime?ease(.0,.60,raised):wave?1:approach(zoom,0,14,dt));
   const u=t-handAt;
   const gesture=at=>greeting(at)+.39*greeting((at-5.1)%8.65)*(at>=5.1?1:0);
   const elbow=forearm(gesture(u)*(anime?2.45:2.26)-.64*hit+(anime?0:.62-.26*Math.sin(breathTime+.2)),dt);
   const palm=wrist(gesture(u-.088)*(anime?8.3:8.65)-(anime?1.4:.58)-5.8*hit-(anime?0:.6*Math.sin(breathTime-.42)),dt);
   const lift=smooth(raised);
   const since=t-b0;
   const blink=ease(.005,.086,since)*(1-ease(.121,.242,since));
   const eyeClose=wink?ease(.135,.275,elapsed)*(1-ease(.48,.66,elapsed)):0;
   const open=c=>still?1:anime?Math.round((1-c)*2)/2:+(c<.54);
   const hairGain=gain*(anime?.17:.58);
   const gazeGain=gain*(anime?.76:1);
   return {lift,zoom,breath:anime?0:gain*(1.45*breath-2*hit),
     params:{
       AngleX:gain*yaw,AngleY:gain*pitch,AngleZ:gain*tilt,
       EyeBallX:gazeGain*limit(eyeX-.019*yaw),EyeBallY:gazeGain*limit(eyeY+.022*pitch),
       EyeLOpen:open(Math.max(blink,eyeClose)),EyeROpen:open(blink),
       HairSwing:hairGain*limit(1.55*lag+drift+.3*touch),HairFront:(anime?hairGain:gain)*limit(2.35*front+.37*drift+.8*touch),
       HairTop:hairGain*limit(2.3*tail+.59*drift+touch),
       Breath:anime?0:gain*breath*.43,ArmLift:lift,WaveElbow:gain*limit(elbow,-4.6,4.6)*lift,
       WaveWrist:gain*limit(palm,-14.5,11)*lift
     }
   };
 };
 return step;
}

// Fit the camera to usable space, excluding the caption and the top controls.
// The canvas itself extends under the translucent caption to hide the art edge.
export function compose({anime,wide,zoom,w,h,pad,caption,breath}){
 const visible=Math.max(h*.49,h-caption);
 const available=Math.max(1,visible-pad);
 let scale,x,y;
 if(anime){
   // Keep the lens still when the raised palm already fits on screen.
   const close=Math.min(w/829,available/1004);
   const waving=Math.min(close,w/1000);
   scale=wide?Math.min(w/807,available/1910):close+(waving-close)*zoom;
   const center=wide?523:517+Math.max(0,1126-w/(2*waving)-517)*zoom;
   x=w/2-center*scale;
   y=(wide?pad-43*scale:Math.max(pad,visible-1470*scale))-breath*scale;
 }else{
   scale=Math.min(w/(850+zoom*202),available/(996+zoom*35));
   x=w/2-(539+zoom*47)*scale;
   y=Math.max(pad,visible-1400*scale)-breath*scale;
 }
 return {scale,x,y,w,h};
}
