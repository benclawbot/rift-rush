// Pure 3D render-space bridge. +X points toward the rival, +Y is up, +Z is
// toward the fixed side camera. A caller mirrors X once with fighter.facing.
// Authored ankle and hand X/Y are copied from motion, never written back.
import {sampleMotion,isAttack} from './motion.js';
import {retargetArtPose} from './fighter-proportions.js';
import {applyFightPerformance} from './fight-performance.js';

const H=0,C=1,N=2,FE=3,FW=4,E=5,W=6,FK=7,FA=8,K=9,A=10;
const styles=[
  {shoulder:38,waist:23,spread:31,arm:1,leg:1,stance:.48,lean:16,torsoYaw:1.03,hipYaw:1.71,toe:[-.31,.48],neck:15},
  {shoulder:32,waist:21,spread:28,arm:.96,leg:1.02,stance:.53,lean:13,torsoYaw:1.13,hipYaw:1.66,toe:[-.38,.39],neck:19},
  {shoulder:43,waist:27,spread:37,arm:1.11,leg:1.06,stance:.44,lean:18,torsoYaw:.96,hipYaw:1.62,toe:[-.36,.56],neck:18},
  {shoulder:34,waist:22,spread:32,arm:1.01,leg:1.04,stance:.50,lean:24,torsoYaw:1.17,hipYaw:1.72,toe:[-.24,.48],neck:16},
];
// Drawn from the character sheets as separate full-depth stances. These are
// not the painted puppet poses: each has its own height, fist placement,
// support span and forward shoulder/pelvis stack.
const neutral=[
  [[-7,166],[8,269],[18,301],[40,218],[62,268],[-39,203],[23,255],[-34,95],[-49,17],[51,99],[47,17]], // Kai
  [[-4,174],[2,267],[12,299],[37,230],[61,282],[-38,211],[25,249],[-36,95],[-46,17],[48,102],[47,17]], // Vesper
  [[-11,171],[0,279],[15,309],[47,226],[77,278],[-48,213],[16,242],[-45,94],[-64,17],[55,98],[56,17]], // Onyx
  [[-16,157],[15,258],[28,293],[40,211],[70,239],[-37,196],[14,235],[-44,91],[-55,17],[50,92],[53,17]], // Rei
];
// Keyed frames retain exact hand and foot positions. The interior spine
// and joints carry enough of each character's height correction that the
// body does not shrink hard into the shared original silhouettes on attacks.
const interiorLift=[
  [8,4,3,3,0,3,0,5,0,5,0],
  [12,6,6,4,0,4,0,8,0,8,0],
  [16,20,23,10,0,10,0,10,0,10,0],
  [10,5,6,4,0,4,0,7,0,7,0],
];
const reach=[
  {arm:[73,70],leg:[84,80],socket:21},
  {arm:[69,67],leg:[86,83],socket:25},
  {arm:[76,72],leg:[93,88],socket:18},
  {arm:[71,68],leg:[85,82],socket:25},
];
const frequency=[.92,1.20,.67,.79], amplitude=[5.8,5.0,3.8,6.4];
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function ease(x){const t=clamp(x,0,1);return t*t*(3-2*t);}
function lerp(a,b,t){return a+(b-a)*t;}

function rhythm(f,t) {
  const a=f.action, strikes=a?.move?.strikes, frame=a?.frame ?? t;
  const first=strikes?.[0]?.frame ?? .4, last=strikes?.at(-1)?.frame ?? first;
  const end=a?.move?.duration ?? 1;
  if(frame<first) {
    const u=frame/first;
    return {load:-.46*ease(u/.36)+1.46*ease((u-.34)/.66),reset:0};
  }
  for(let i=1;strikes && i<strikes.length;i++){
    if(frame>=strikes[i].frame)continue;
    const u=(frame-strikes[i-1].frame)/(strikes[i].frame-strikes[i-1].frame);
    return {load:1-1.27*Math.sin(Math.PI*u)**2,reset:0};
  }
  const u=(frame-last)/Math.max(1e-3,end-last);
  return {load:1-ease(u/.87),reset:ease((u-.36)/.64)};
}

function sideAnchor(joint,rad,yaw,side,drop=0) {
  return [joint[0]-side*Math.cos(yaw)*rad,joint[1]-drop,joint[2]+side*Math.sin(yaw)*rad];
}

// Analytic two-bone solve in the plane of the authored bend plus a subtle
// anatomical bias. Exactly retain the tip. Only genuinely unreachable keys
// translate the socket, then use a small distributed presentation stretch.
function solveLimb(root,joint,tip,lengths,pole,socket=0) {
  let x=tip[0]-root[0],y=tip[1]-root[1],z=tip[2]-root[2];
  let d=Math.hypot(x,y,z);
  if(d<1e-5){joint[0]=root[0]+pole[0]*lengths[0];joint[1]=root[1]+pole[1]*lengths[0];joint[2]=root[2]+pole[2]*lengths[0];return;}
  x/=d;y/=d;z/=d;
  let [a,b]=lengths;
  const shift=clamp(d-(a+b)*.985,0,socket);
  root[0]+=x*shift;root[1]+=y*shift;root[2]+=z*shift;d-=shift;
  if(d>a+b-.1){const f=(d+.1)/(a+b);a*=f;b*=f;}
  if(d<=Math.abs(a-b)+.1){a=(a+b)/2;b=a;}
  const u=joint[0]-root[0],v=joint[1]-root[1],w=joint[2]-root[2];
  const q=u*x+v*y+w*z,r=pole[0]*x+pole[1]*y+pole[2]*z;
  let bx=u-q*x+(pole[0]-r*x)*15,by=v-q*y+(pole[1]-r*y)*15,bz=w-q*z+(pole[2]-r*z)*15;
  let len=Math.hypot(bx,by,bz);
  if(len<1e-4){bx=0;by=-z;bz=y;len=Math.hypot(bx,by,bz)||1;}
  const along=(d*d+a*a-b*b)/(2*d),offset=Math.sqrt(Math.max(0,a*a-along*along))/len;
  joint[0]=root[0]+x*along+bx*offset;
  joint[1]=root[1]+y*along+by*offset;
  joint[2]=root[2]+z*along+bz*offset;
}

// Presentation-only support lock. Do not touch fighter records or any keyed
// strikes. Lock a real world point, not an anchor relative to fighter.x.
function stabilizeFeet(state,f,t,j,feet,allow){
  if(!state)return;
  const frame=Math.round(t*60), facing=f.facing<0?-1:1,x=f.x||0,height=f.y||0;
  const reset=state.fighter!==f||frame<state.frame||frame-state.frame>5||facing!==state.facing||Math.abs(x-state.x)>44;
  if(reset||!allow){state.anchors=[null,null];state.last=null;}
  // The simulator keeps input velocity when pushed against its game bounds.
  // Keep both feet quiet there instead of walking or paging them in place.
  const wall=!!state.last&&f.pose==='walk'&&state.pose==='walk'&&Math.abs(x-state.x)<1e-5&&Math.abs(f.vx||0)>.1;
  state.wall=wall;
  const delta=frame-state.frame;
  state.fighter=f;state.frame=frame;state.facing=facing;state.x=x;state.pose=f.pose;
  if(!allow)return;
  const previous=state.last;
  state.last=[];
  for(let i=0;i<2;i++){
    const foot=feet[i], ankle=j[i?FA:A], world=x+facing*ankle[0];
    let a=state.anchors[i],hold=foot.plant>=.995;
    if(wall){
      const last=previous[i];
      ankle[0]=facing*(last.x-x);ankle[2]=last.z;
      ankle[1]=Math.max(17,last.y-height-3.5*Math.max(0,delta));
      foot.pitch=lerp(last.pitch,0,Math.min(1,Math.max(0,delta)*.27));
      foot.yaw=last.yaw;
      foot.plant=ease((37-ankle[1])/20);
      state.anchors[i]=null;
    }else{
      if(a&&!hold&&foot.plant<.54)state.anchors[i]=a=null;
      if(hold&&!a)state.anchors[i]=a={x:world,y:height+17,z:ankle[2]};
      if(a){
        const settle=hold?1:ease((foot.plant-.55)/.445);
        const dx=a.x-world;
        const lock=settle*(1-ease((Math.abs(dx)-62)/50));
        ankle[0]+=facing*dx*lock;
        ankle[2]=lerp(ankle[2],a.z,lock);
        if(hold)ankle[1]=a.y-height;
      }
    }
    state.last.push({x:x+facing*ankle[0],y:height+ankle[1],z:ankle[2],pitch:foot.pitch,yaw:foot.yaw});
  }
}

function expressiveBase(f,pose,t,time,art) {
  const id=Number.isInteger(f.id) && neutral[f.id] ? f.id : 0, stance=neutral[id], input=art;
  const cycle=time*Math.PI*2*frequency[id]+id*.57;
  const weight=Math.sin(cycle)*amplitude[id];
  const breath=Math.sin(cycle*2-.6)*[1.8,2.8,1.35,2.1][id];
  const flex=pose==='crouch'||pose==='lowguard' ? ease((f.poseFrames??6)/6) : 0;
  const guard=pose==='guard'||pose==='lowguard' ? ease((f.poseFrames??5)/5) : 0;
  const step=pose==='walk';
  const base=stance.map(([x,y],i)=>{
    if(i===A || i===FA) return step ? [input[i][0]+.60*(x-neutral[0][i][0]),input[i][1],0] : [x,y,0];
    const low=(i===K||i===FK) ? 20 : [47,61,62,60,59,60,57][i] ?? 51;
    const dx=(i===H ? .78 : i===C ? .52 : i===N ? .37 : .73)*weight;
    const guardLift=i===W?24:i===FW?17:i===E?8:i===FE?10:0;
    const strideY=step ? .18*(input[i][1]-stance[i][1]) : 0;
    return [x+dx+(step?.20*(input[i][0]-x):0),y+breath*(i===N?.4:1)-flex*low+guard*guardLift+strideY,0];
  });
  if(step) {
    // Take foot travel from the reversible game's walk clock, but bend around
    // the raised toe in 3D instead of copying a scaled silhouette.
    for(const [k,a] of [[K,A],[FK,FA]]) {
      base[k][0]+=(base[a][0]-stance[a][0])*.55;
      base[k][1]+=(base[a][1]-17)*.53;
    }
  }
  return base;
}

function mixAnchoredPose(f,motion,pose,t,time) {
  const input=retargetArtPose(motion.j).map(([x,y])=>[x,-y,0]);
  input[N][1]-=Math.min((styles[f.id]||styles[0]).neck,Math.max(0,(input[N][1]-input[C][1])*.37));
  const a=f.action;
  if(pose!=='down'){
    const lift=interiorLift[f.id]||interiorLift[0];
    // A vertical pose lets the key retain full stature. Blend out the
    // extra length for ground sweeps/falls and strong horizontal lunges.
    const spineUp=clamp((input[C][1]-input[H][1])/Math.max(1,Math.hypot(input[C][1]-input[H][1],input[C][0]-input[H][0])),0,1);
    const heightBlend=clamp((input[C][1]-96)/134,0,1);
    for(let i=0;i<input.length;i++)input[i][1]+=lift[i]*spineUp*heightBlend;
  }
  let keyed=1;
  if(isAttack(pose) && f.grounded!==false) {
    const frame=a?.frame ?? t;
    const first=a?.move?.strikes?.[0]?.frame ?? .4,last=a?.move?.strikes?.at(-1)?.frame ?? first;
    const end=a?.move?.duration??1;
    keyed=ease(frame/(first*.72))* (1-ease((frame-last-(end-last)*.37)/Math.max(.001,(end-last)*.57)));
  } else if(['idle','walk','guard','lowguard','crouch'].includes(pose)) {
    keyed=f.reaction ? .42 : 0;
  }
  if(keyed===1)return input;
  const base=expressiveBase(f,pose,t,time,input);
  if(keyed===0)return base;
  return input.map(([x,y],i)=>[lerp(base[i][0],x,keyed),lerp(base[i][1],y,keyed),0]);
}

// Pose-only performance. The object passed by the renderer is optional:
// gameplay events can deepen the reaction, but the simulation owns timing.
function moveActing(f,j,pose,t,strike,legAttack,p,landAge,time) {
  const out={twist:0,hip:0,chin:0,roll:0,recoil:0,armDepth:0};
  const id=f.id??0, mass=[.96,1.07,.79,1.1][id]??1;
  const add=(k,x,y)=>{j[k][0]+=x;j[k][1]+=y;};
  const spine=(hipX,hipY,chestX,chestY,faceX,faceY)=>{
    add(H,hipX,hipY);add(C,chestX,chestY);add(N,faceX,faceY);
  };
  if(strike && pose!=='throw'){
    const move=f.action?.move, frame=f.action?.frame??t;
    const first=move?.strikes?.[0]?.frame??.4, end=move?.strikes?.at(-1);
    const last=(end?.frame??first)+(end?.active??1)-1;
    const duration=move?.duration??1,u=clamp(frame/Math.max(.001,first),0,1);
    // A quick directional load before the hit, and a separate trailing settle.
    // Keep the action's exact wrist/ankle keys, including extended active windows.
    const coil=frame<first ? Math.sin(Math.PI*ease(u))**1.18*mass : 0;
    const recovery=frame>last ? clamp((frame-last)/Math.max(.01,duration-last),0,1):0;
    const follow=Math.sin(Math.PI*ease(recovery/.77))*mass;
    const extending=1-ease((first-frame)/Math.max(.001,first*.41));
    const drive=extending*(1-ease(recovery/.25));
    if(legAttack){
      spine(-9*coil+6*drive,-8*coil,-16*drive-6*coil,-7*coil, -12*drive,2*drive);
      add(E,-8*coil+5*follow,-6*follow);
      add(K,-5*coil,7*coil);
      out.twist=-.11*drive+.08*follow;out.hip=.12*drive;out.roll=6*drive;
    }else if(pose==='uppercut'){
      spine(-7*coil+3*drive,-11*coil+6*drive,-9*coil+2*drive,-13*coil+9*drive,
        -6*coil-2*follow,-11*coil+5*drive);
      add(E,0,5*drive-7*follow);
      out.twist=.12*drive-.06*coil;out.hip=-.045*coil;out.roll=-5*drive;
    }else if(pose==='heavy'||pose==='special'||pose==='super'){
      const per=[1,.9,1.18,1.09][id]??1, jumpHeavy=f.action?.name==='airHeavy';
      spine(-11*coil+4*drive,-11*coil,-14*coil+8*drive,-12*coil+4*drive,
        -7*coil+3*drive,-7*coil+2*drive);
      add(E,-6*coil,2*drive);add(FE,3*coil,-6*drive);
      out.twist=(.13*drive-.17*coil)*per;out.hip=-.10*coil;
      out.roll=(jumpHeavy?4:7)*drive-4*coil;
      if(id===0 && (pose==='special'||pose==='super'))out.armDepth=6*(coil+follow);
    }else{
      spine(-5*coil+3*drive,-4*coil,-8*coil+6*drive,-4*coil,-4*coil+3*drive,2*drive);
      out.twist=.08*drive-.08*coil;out.hip=-.045*coil;out.roll=3*drive;
    }
    if(p.contact?.armored && f.action?.armorSpent){
      const age=p.contact.age??(Number.isFinite(p.contact.tick)?Math.round(time*60)-p.contact.tick:0);
      const pulse=(1-ease(age/8))*.73;
      add(C,-8*pulse,-4*pulse);add(N,-11*pulse,3*pulse);out.recoil=pulse;
    }
  } else if (pose==='jump'){
    const lift=ease((f.vy??0)/7),lower=ease(-(f.vy??0)/9),landPrep=ease((t-.62)/.32);
    const tip=(f.vx??0)*(f.facing??1);
    spine(lift*2,2*lift,clamp(tip,-7,7)*.7,4*lift-6*lower,clamp(tip,-7,7)*.34,1*lift-3*lower);
    // Open the legs before the event, allowing the boots to meet the floor
    // rather than holding the same tucked shape from lift-off to contact.
    add(A,2*landPrep,-Math.min(12,j[A][1]-17)*landPrep);
    add(FA,-4*landPrep,-Math.min(14,j[FA][1]-17)*landPrep);
    add(K,4*landPrep,-5*lower);add(FK,-2*landPrep,-4*lower);
    out.hip=.08*lift-.06*lower;out.roll=5*lift-3*lower;
  } else if (f.reaction && p.contact?.type!=='throw') {
    const rx=f.reaction, k=clamp(1-rx.remaining/Math.max(1,rx.duration),0,1);
    const power=clamp((p.contact?.damage??(rx.duration>22?11:6))/12,.56,1.2);
    const hit=(1-ease(k/.78))*power, recover=Math.sin(Math.PI*ease((k-.51)/.49));
    const h=Number.isFinite(p.contact?.y) ? p.contact.y-(f.y??0) : rx.pose==='lowguard'?70:142;
    const high=Math.max(ease((h-142)/69),p.contact?.move==='uppercut'?.78:0),low=1-ease((h-75)/54);
    if(pose==='guard'||pose==='lowguard'){
      const duck=pose==='lowguard'?1:.38;
      spine(-5*hit,-8*duck*hit,-12*hit,-9*duck*hit,-13*hit,-8*hit);
      add(W,-7*hit,-4*hit);add(FW,-12*hit,-2*hit);
      add(E,-5*hit,-3*hit);add(FE,-8*hit,-2*hit);
      out.twist=-.12*hit;out.hip=-.045*hit;out.roll=5*hit;out.recoil=.51*hit;
    } else if(pose==='hurt'){
      const launch=!!p.contact?.launch || f.grounded===false;
      spine(-7*hit,-8*low*hit,(-13+25*low)*hit,-(7+4*low)*hit+launch*4*hit,
        (-17*high+20*low-6)*hit+3*recover,(6*high-18*low-3)*hit);
      add(W,-7*hit,-8*hit);add(FW,9*hit,-9*hit);
      add(E,-8*hit,-3*hit);add(FE,6*hit,-3*hit);
      out.twist=(-.15-.10*high)*hit;out.hip=.085*hit;out.chin=-.20*high*hit+.16*low*hit;
      out.roll=(5+7*high)*hit;out.armDepth=-7*hit;out.recoil=hit;
    } else if(pose==='down'){
      const fall=1-ease(t/.77),slide=fall*hit;
      spine(-4*slide,-3*slide,-7*slide,-4*slide,-9*slide,-6*slide);
      out.twist=.08*slide;out.hip=-.06*slide;out.recoil=.62*hit;
    }
  }
  if(landAge>=0 && landAge<13 && f.grounded!==false &&
    !strike && !f.reaction && pose!=='down'){
    const knee=1-ease(landAge/12);
    const weight=(id===2?1.16:id===1?.80:1)*knee;
    spine(4*weight,-11*weight,6*weight,-16*weight,4*weight,-14*weight);
    add(K,6*weight,-6*weight);add(FK,5*weight,-5*weight);
    add(W,2*weight,-7*weight);add(FW,2*weight,-6*weight);
    out.roll+=5*weight;out.recoil=Math.max(out.recoil,.28*weight);
  }
  return out;
}

function landingAge(state,f,time,override) {
  if(Number.isFinite(override))return override;
  if(!state)return -1;
  const frame=Math.round(time*60), airborne=f.grounded===false;
  const continuous=state.fighter===f && frame>=state.frame && frame-state.frame<=5
    && Math.abs((f.x??0)-(state.x??0))<45;
  if(!continuous)state.landed=-Infinity;
  else if(state.airborne&&!airborne)state.landed=frame;
  state.airborne=airborne;
  return frame-(state.landed??-Infinity);
}

export function pose3D(f,motion,time=0,plantState,presentation={}) {
  motion ||= sampleMotion(f,time);
  const s=styles[f.id]||styles[0], lengths=reach[f.id]||reach[0], pose=f.pose||'idle', t=motion.t??0;
  const j=mixAnchoredPose(f,motion,pose,t,time);
  const strike=isAttack(pose);
  const aerial=f.grounded===false || pose==='jump'||pose==='airkick';
  const legAttack=pose==='kick'||pose==='sweep'||
    (pose==='airkick'&&!['airPunch','airHeavy'].includes(f.action?.name))||
    (f.id===1&&(pose==='special'||pose==='super'));
  const land=landingAge(plantState,f,time,presentation.landAge);
  const acting=moveActing(f,j,pose,t,strike,legAttack,presentation,land,time);
  const performance=applyFightPerformance(f,j,t);
  for(const channel of Object.keys(performance))acting[channel]+=performance[channel];
  const contact=foot=>aerial||pose==='down'?0:ease((37-foot[1])/20);
  const plantN=contact(j[A]), plantF=contact(j[FA]);
  const {load,reset}=strike ? rhythm(f,t) : {load:0,reset:1};
  const stride=pose==='walk' ? clamp((j[A][0]-j[FA][0]-104)/64,-1,1) : 0;
  const sway=clamp((j[C][0]-j[H][0]-s.lean)/28,-1,1);
  const aimTorso=(strike ? (legAttack?-.30:.37)*load : 0)+(.16*sway-.12*stride)*reset;
  const aimHip=(strike ? (legAttack?.43:.22)*load : 0)+(-.11*sway+.16*stride)*reset;
  // A fighter changes which shoulder leads on the far stance. This is
  // a counter-turn of the chest/eyes (not a reflection of the whole model)
  // so the face and guard remain legible from either screen side.
  const open=clamp(presentation.cameraOpen||0,0,1);
  const torso=clamp(s.torsoYaw+aimTorso+acting.twist,.46,1.61);
  const hips=clamp(s.hipYaw+aimHip+acting.hip,1.24,2.22);
  const torsoYaw=lerp(torso,Math.PI-torso,open*.86);
  const hipYaw=lerp(hips,Math.PI-hips,open*.63);
  const headYaw=s.torsoYaw+aimTorso*.32+acting.chin+open*([.93,.86,1.02,1.14][f.id]??.93);

  // During a stance the mass moves between real sole centers. During a
  // strike blend the correction out until follow-through; don't drag a
  // silhouette off its authored impact and don't move any endpoint.
  const supportN=plantN*s.stance,supportF=plantF*(1-s.stance);
  const sum=supportN+supportF;
  // Appearance-only pitch/yaw. Both ankle and forefoot remain held
  // during a fully planted beat, toe rolls during lift/recovery.
  const frontToe=legAttack?.06:s.toe[0]+.19*stride;
  const nearFoot={yaw:lerp(frontToe,s.toe[0],plantN),pitch:-(motion.footTilt||0)*(1-plantN)||0,plant:plantN};
  const farFoot={yaw:lerp(s.toe[1]+.20*aimHip,s.toe[1],plantF),pitch:-(motion.backTilt||0)*(1-plantF)||0,plant:plantF};
  j[A][2]=s.spread+(1-plantN)*(10*aimHip+(legAttack?13*load:0));
  j[FA][2]=-s.spread+(1-plantF)*(10*aimHip-3*stride);
  stabilizeFeet(plantState,f,time,j,[nearFoot,farFoot],!aerial&&['idle','walk','guard','lowguard','crouch'].includes(pose)&&!f.reaction&&!f.action);
  const centerX=((j[A][0]+10)*supportN+(j[FA][0]+7)*supportF)/(sum||1);
  const centerZ=s.spread*(supportN-supportF)/(sum||1);
  const supportPower=ease(sum*1.7)*(strike?.17+.83*reset:pose==='dash'?.49:1);
  const massX=.68*j[H][0]+.32*j[C][0];
  const x=clamp((centerX-massX)*.34,-16,16)*supportPower;
  const z=clamp(centerZ*.41,-14,14)*supportPower;
  const straight=pose==='idle'||pose==='guard'||pose==='lowguard'||pose==='walk';
  const excess=straight?(j[C][0]-j[H][0]-clamp(j[C][0]-j[H][0],-s.lean,s.lean))*.55:0;
  j[H][0]+=x; j[H][2]=z;
  j[C][0]+=.72*x-excess;j[C][2]=.79*z+6*aimTorso;
  j[N][0]+=.45*x-.86*excess;j[N][2]=j[C][2]+2;

  const drop=pose==='down'?1-.52*ease(t):1;
  const nearShoulder=sideAnchor(j[C],s.shoulder*drop,torsoYaw,1,4-acting.roll*.5);
  const farShoulder=sideAnchor(j[C],s.shoulder*drop,torsoYaw,-1,3+acting.roll*.5);
  const nearHip=sideAnchor(j[H],s.waist,hipYaw,1,6);
  const farHip=sideAnchor(j[H],s.waist,hipYaw,-1,6);

  j[K][2]=lerp(nearHip[2],j[A][2],.68)+4;
  j[FK][2]=lerp(farHip[2],j[FA][2],.68)-4;
  const crouch=pose==='crouch'||pose==='lowguard';
  const track=crouch?15:9;
  const kneeTrack=(k,foot,weight)=>{j[k][0]+=clamp(j[foot][0]+track-j[k][0],-22,24)*weight;};
  kneeTrack(K,A,.55*plantN*(strike?.28+.72*reset:1));
  kneeTrack(FK,FA,.53*plantF*(strike?.28+.72*reset:1));
  solveLimb(nearHip,j[K],j[A],lengths.leg,[.79,.19,.25],8);
  solveLimb(farHip,j[FK],j[FA],lengths.leg,[.79,.19,-.25],8);

  j[E][2]=nearShoulder[2]+12+aimTorso*16;
  j[FE][2]=farShoulder[2]-9+aimTorso*13;
  j[W][2]=j[C][2]+s.shoulder*.87+(strike&&!legAttack?16*load:0)+acting.armDepth;
  j[FW][2]=j[C][2]-s.shoulder*.63+(strike&&!legAttack?11*load:0);
  const mark=presentation.guardMark;
  if(mark&&pose==='guard'){
    // Lower the camera-side glove, keeping the rear glove high. Work before
    // the ordinary arm solve so both forearm lengths remain constrained.
    const wrist=open>.5?FW:W;
    j[wrist][0]=lerp(j[wrist][0],mark.x,mark.weight);
    j[wrist][1]=lerp(j[wrist][1],mark.y,mark.weight);
  }
  solveLimb(nearShoulder,j[E],j[W],lengths.arm,[.08,-.92,.35],lengths.socket);
  solveLimb(farShoulder,j[FE],j[FW],lengths.arm,[.08,-.92,-.35],lengths.socket);

  // Drive secondary action off the same fixed simulation tick.
  const reaction=f.reaction, recoil=clamp(Math.max(acting.recoil,pose==='down'?Math.sin(Math.PI*clamp(t,0,1))*.52:0),0,1);
  const drive=strike?load:0;
  return {j,nearShoulder,farShoulder,nearHip,farHip,nearFoot,farFoot,torsoYaw,hipYaw,headYaw,scale:1,t,drive,recoil,reaction:reaction?.pose || ''};
}
