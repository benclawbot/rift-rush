// Offline supplemental Vesper poses. The six master clips supply their own
// authored pose and markers; all clips use one head/neck profile at bake time.
import {sample as original} from './offline-neutral.js';
const mix=(a,b,t)=>a+(b-a)*t;
const cl=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=cl(x);return t*t*(3-2*t)};
const [H,C,N,FE,FW,E,W,FK,FA,K,A]=[0,1,2,3,4,5,6,7,8,9,10];
const quiet=new Set(['crouch','guard','lowguard']);
const stages={
 // Per-beat target ankle x/y, rear shoulder tilt, knee depth;
 // positive y is above ground. Each authored attack has different timings.
 afterimage:[[118,162,-.21,42],[141,184,-.32,44],[164,211,-.42,45]],
 neonCyclone:[[108,128,-.24,44],[119,202,-.49,42],[151,176,-.38,38],[158,237,-.53,52]],
};
function offsets(f,p){
 const {action:a,clip,clipFrame:k}=f,j=p.j;
 if(!a)return;
 const move=a.move,beats=move.strikes;
 let closest=beats.reduce((n,beat,i)=>Math.abs(beat.frame-k)<Math.abs(beats[n].frame-k)?i:n,0);
 const beat=beats[closest],u=k-beat.frame,T=u<0?4:k>=beats.at(-1).frame?7:2.9;
 const peak=1-ease(Math.abs(u)/T);
 if(stages[clip]){
   const [x,y,turn,depth]=stages[clip][closest],heel=j[A], knee=j[K],socket=p.nearHip;
   heel[0]=mix(heel[0],x,peak);
   heel[1]=mix(heel[1],y,peak);
   heel[2]=mix(heel[2],depth,peak);
   // Keep the upper body counterweighted away from the hip at contact.
   p.torsoYaw+=turn*peak;
   j[N][0]-=12*peak;j[C][0]-=8*peak;
   knee[1]=mix(knee[1],(heel[1]+socket[1])*.5+11,peak);
   knee[2]=mix(knee[2],32+10*peak,peak);
   p.nearFoot.pitch=mix(p.nearFoot.pitch,.87-closest*.045,peak);
 }else if(clip==='sweep'){
   j[A][1]=mix(j[A][1],22,peak);p.nearFoot.pitch=mix(p.nearFoot.pitch,0,peak);
   j[K][1]=mix(j[K][1],33,peak);j[K][2]+=4*peak;j[W][0]-=18*peak;
 }else if(clip==='airKick'){
   p.nearFoot.pitch=mix(p.nearFoot.pitch,.92,peak);
   j[FA][2]-=14*peak;j[FK][2]-=12*peak;
 }else if(clip==='throw'){
   // Both hands float clear of the torso, bracing out of the reach.
   j[W][2]+=12*peak;j[FW][2]-=13*peak;
   j[FW][1]+=11*peak; j[E][1]-=3*peak;
 }else if(clip==='heavy'||clip==='airHeavy'){
   p.torsoYaw-=.12*peak;j[FW][2]-=7*peak;j[W][2]+=13*peak;
 }else if(clip==='uppercut'){
   p.torsoYaw+=.15*peak;j[E][0]-=12*peak;j[W][1]+=12*peak;j[N][0]-=6*peak;
 }
}
function clampLimb(root,tip,limit){
 let d=Math.hypot(...tip.map((v,i)=>v-root[i]));
 if(d>limit)for(let i=0;i<3;i++)tip[i]=mix(root[i],tip[i],limit/d);
}
export function sampleRosterPose(T,f,m,time,p){
 const {j,nearShoulder,farShoulder,nearHip,farHip}=p;
 offsets(f,p);
 if(f.clip==='walkBack'){
   const phase=f.clipFrame*Math.PI/8,s=Math.cos(phase),w=(f.clipFrame+8)%16;
   // The foot that moves back is airborne. The other travels toward the
   // rival relative to the retreating body, leaving its world sole still.
   function leg(one){
      const v=(one?f.clipFrame:w)%16;
      if(v<=8)return [-15+30*v/8,17];
      const t=(v-8)/8;return [15-30*t,17+17*Math.sin(t*Math.PI)];
   }
   const [a,b]=leg(true),[c,d]=leg(false);j[A][0]=44+a;j[A][1]=b;j[FA][0]=-57+c;j[FA][1]=d;
   j[C][0]-=5;j[N][0]-=6;j[W][0]-=4*s;j[FW][0]+=4*s;
 }
 if(quiet.has(f.clip)){
   const weight=ease(f.clipFrame/4);
   j[A][1]=j[FA][1]=17;
   if(f.clip==='guard'){
     // Keep a visible diagonal between the two wrists, not one fused block.
     j[FW][1]+=11*weight;j[FW][2]-=7*weight;
     j[W][0]+=6*weight;j[W][1]+=17*weight;
   }
 }
 if(f.clip==='dash'||f.clip==='dashBack'){
   const u=f.t,drift=ease(u/.32)*(1-ease((u-.68)/.32));
   p.torsoYaw-=.15*drift;
   j[N][0]+=(f.clip==='dash'?-9:12)*drift;
 }
 if(!quiet.has(f.clip)){
   clampLimb(nearShoulder,j[W],94);
   clampLimb(farShoulder,j[FW],94);
 }
 if(f.grounded===false||f.action||f.clip==='down'){
   clampLimb(nearHip,j[A],157);
   clampLimb(farHip,j[FA],157);
 }
 // Match the already-approved stand and step silhouettes at action boundaries.
 if(!['walkBack','down','win','airHurt','jump'].includes(f.clip)&&f.grounded){
   const v=original('idle',0)?.pose,n=f.action?.move?.duration??0;
   const lock=f.action?Math.max(1-ease(f.clipFrame/3),ease((f.clipFrame-(n-6))/5)):
       f.clip==='dash'||f.clip==='dashBack'?Math.max(1-ease(f.clipFrame/3),ease((f.clipFrame-12)/3)):
       quiet.has(f.clip)?1-ease(f.clipFrame/4):0;
   if(v&&lock>0){
     for(let i=0;i<11;i++)for(let k=0;k<3;k++)j[i][k]=mix(j[i][k],v.j[i][k],lock);
     for(const n of ['nearHip','farHip','nearShoulder','farShoulder'])for(let k=0;k<3;k++)p[n][k]=mix(p[n][k],v[n][k],lock);
     for(const n of ['torsoYaw','hipYaw','headYaw','headFollow','pelvisFollow'])p[n]=mix(p[n]??v[n],v[n],lock);
     for(const n of ['nearFoot','farFoot'])for(const ch of ['pitch','yaw'])p[n][ch]=mix(p[n][ch],v[n][ch],lock);
   }
 }
 return p;
}

