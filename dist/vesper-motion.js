// Original Vesper performance rig. Unit: Rift Rush stage units. +X points at
// the rival, +Y up, +Z at camera. Model-right (.R) is the near-side limb.
// Combat remains the only source of attack ticks, root motion and contact XY.
const H=0,C=1,N=2,FE=3,FW=4,E=5,W=6,FK=7,FA=8,K=9,A=10;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const ease=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const blend=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
const quiet = new Set(['idle','walk','guard','lowguard','crouch','win']);
const airHands=new Set(['airPunch','airHeavy']);
const NEUTRAL=[
  [-4,170,1],[4,242,1],[14,292,1],
  [37,213,-33],[54,269,-18],[-34,205,39],[19,248,32],
  [-39,103,-23],[-46,17,-31],[48,104,26],[46,17,33],
];
// Vesper puts weight down into the trailing boot before letting the kicking
// knee rise. These are joint-space animation keys, not control instructions.
const CHAMBER=[
  [-17,153,-9],[-6,222,-6],[12,280,-1],
  [42,201,-32],[62,251,-23],[-38,212,49],[14,239,40],
  [-45,92,-24],[-48,17,-31],[59,163,42],[43,124,49],
];
const RECHAMBER=[
  [-12,160,-10],[-9,233,-6],[9,286,-1],
  [34,208,-30],[67,247,-25],[-43,195,49],[11,235,37],
  [-47,98,-25],[-47,17,-31],[66,152,42],[72,113,43],
];
const SNAP_CHARGE=[
  [-12,162,-6],[-12,233,-7],[1,283,-3],
  [32,215,-28],[60,261,-19],[-48,209,42],[-7,244,31],
  [-43,101,-23],[-48,17,-31],[44,103,24],[47,17,33],
];
const AIR=[
  [-6,163,0],[-7,236,-2],[12,286,0],
  [36,209,-28],[51,253,-18],[-35,191,42],[23,239,33],
  [-50,102,-19],[-59,46,-29],[56,122,27],[39,62,32],
];
const copy=a=>a.map(p=>p.slice());
const mix=(a,b,n)=>a.map((p,i)=>p.map((x,k)=>blend(x,b[i][k],n)));
function shift(j,i,x,y,z=0){j[i][0]+=x;j[i][1]+=y;j[i][2]+=z;}
const ankleY=y=> y>17 ? 17+(y-17)*1.28 : y;

function isKick(f) {
  return ['kick','sweep','special','super'].includes(f.pose) ||
    (f.pose==='airkick'&&!airHands.has(f.action?.name));
}
function asStage(motion,depth){
  if(!motion?.j?.every?.(p=>p?.length>=2))return null;
  return motion.j.map(([x,y],i)=>[x,ankleY(-y),depth[i][2]]);
}
function stance(f,time){
  const pose=f.pose??'idle', cycle=TAU*(time/1.14+.18), speed=(f.vx??0)*(f.facing??1);
  const swing=Math.sin(cycle), chest=Math.sin(cycle-.58), breath=Math.sin(cycle*2-.32);
  const j=copy(NEUTRAL);
  const low=pose==='crouch'||pose==='lowguard', guard=pose==='guard'||pose==='lowguard';
  const set=ease((f.poseFrames??7)/7);
  const tuck=low ? set : 0, shield=guard ? set : 0;
  shift(j,H,5*swing,2*breath-40*tuck,4*swing);
  shift(j,C,3*chest,2.7*breath-50*tuck,2*swing);
  shift(j,N,2*chest,1.2*breath-53*tuck,1*swing);
  shift(j,E,-3*swing,2*breath+7*shield-40*tuck,2*chest);
  shift(j,FE,1*chest,-2*breath+5*shield-43*tuck,-2*swing);
  shift(j,W,3*chest,2.7*breath+22*shield-40*tuck,3*swing);
  shift(j,FW,-2*swing,-2*breath+13*shield-43*tuck,-2*chest);
  shift(j,K,10*tuck+3*swing,-20*tuck,-2*swing);
  shift(j,FK,-8*tuck+2*swing,-21*tuck,1*swing);
  let phase=0;
  if(pose==='walk'&&Math.abs(speed)>.05){
    // The support arc reverses along the arena at exactly the fighter's
    // linear step speed. Swing lift and depth are independent hinged cues.
    phase=(f.poseFrames??0)*Math.abs(speed)/(4*32);
    const w=Math.cos(phase*TAU), left=Math.max(0,w),right=Math.max(0,-w);
    const q=(phase+.25)%1;
    const reach=(q<.5 ? 1-4*q : 4*q-3)*32*Math.sign(speed);
    j[A][0]-=reach;j[FA][0]+=reach;
    j[A][1]=17+16*ease(left); j[FA][1]=17+15*ease(right);
    j[A][2]+=7*ease(left);j[FA][2]-=5*ease(right);
    const shiftWeight=clamp(-w,-1,1), dir=Math.sign(speed);
    shift(j,H,9*dir+5*shiftWeight,(-2+4*w*w),11*shiftWeight);
    shift(j,C,5*dir,1.5,5*shiftWeight);
    shift(j,N,3*dir,.65,3*shiftWeight);
    shift(j,K,(j[A][0]-46)*.47+left*6,9*left,4*left);
    shift(j,FK,(j[FA][0]+46)*.47+right*5,7*right,-3*right);
    shift(j,E,5*w*dir,0,-2*w);
    shift(j,FE,-7*w*dir,0,2*w);
  } else if (pose==='win') {
    const proud=ease((f.t??0)/.38);
    shift(j,N,-8*proud,8*proud,0);shift(j,C,-3*proud,6*proud,0);
    shift(j,W,-10*proud,-72*proud,10*proud);shift(j,FW,-7*proud,-58*proud,-3*proud);
    shift(j,E,-3*proud,-29*proud,10*proud);shift(j,FE,-7*proud,-16*proud,-8*proud);
  }
  const turn=pose==='walk'?.12*Math.sin(phase*TAU):.065*chest;
  return {j,torso:1.03+turn+.05*shield,hip:1.53-turn*.62,head:1.04+turn*.21,charge:0,weight:0,lift:0,shock:0};
}

// Grounded kick: concrete keys put the entire body over the rear supporting
// boot first. Hip track leads, knee unfolds next, and only then the toe reaches.
function groundedKick(s,f,motion,track){
  const a=f.action, tick=a.frame, hit=a.move.strikes[0], first=hit.frame;
  const last=first+(hit.active??1)-1, low=f.pose==='sweep';
  const rest=s.j, original=asStage(motion,rest);
  const timing=clamp(tick/Math.max(1,first),0,1);
  const load=ease(timing/.38), hipDrive=ease((timing-.43)/.57);
  const kneeDrive=ease((timing-.55)/.45), toeDrive=ease((timing-.69)/.31);
  const tail=clamp((tick-last)/Math.max(1,a.move.duration-last-1),0,1);
  const contact=tick>=first&&tick<=last;
  const launch=tick<=last, release=ease(tail/.33), settle=ease((tail-.43)/.57);
  const face=f.facing<0?-1:1,x=f.x??0;
  if(track){
    if(track.kickAction!==a||track.kickFighter!==f||track.kickFace!==face){
      // Carry the last planted sole when coming out of a step. For a new
      // stationary action, use exactly its own rear boot on the floor.
      const known=track.fighter===f&&track.facing===face?track.feet?.[1]:null;
      track.kickSole=known&&Math.abs(known[0]-x)<105?known[0]:x+face*rest[FA][0];
      Object.assign(track,{kickAction:a,kickFighter:f,kickFace:face});
    }
  }
  const sole=track?face*(track.kickSole-x):
    contact&&original ? original[FA][0]:rest[FA][0];
  const support=blend(sole,rest[FA][0],ease((tail-.87)/.13));
  const chamber=copy(rest), extend=copy(rest), recoil=copy(rest);
  // x values are measured from the supporting shoe, not world origin:
  // the torso counterleans away from the reaching leg and never stays
  // vertically stacked over the old standing center.
  const set=(key,i,x,y,z)=>{key[i]=[x+support,y,z];};
  set(chamber, H,17,low?102:147,-13);
  set(chamber, C,19,low?169:220,-14);
  set(chamber, N,33,low?220:272,-9);
  set(chamber, FK,8,low?70:87,-31);
  set(chamber, K,104,low?64:163,33);
  set(chamber, A,83,low?26:117,50);
  set(chamber, E,-19,low?140:200,44);
  set(chamber, W,-10,low?175:213,53);
  set(chamber, FE,42,low?150:208,-23);
  set(chamber, FW,56,low?192:258,-17);
  set(extend, H,41,low?91:170,-10);
  set(extend, C,15,low?152:239,-12);
  set(extend, N,31,low?212:288,-9);
  set(extend, FK,26,low?59:88,-31);
  set(extend, K,126,low?47:163,23);
  set(extend, A,207,low?20:163,30);
  set(extend, E,-18,low?121:193,47);
  set(extend, W,-7,low?151:219,55);
  set(extend, FE,37,low?151:209,-26);
  set(extend, FW,58,low?190:268,-14);
  set(recoil, H,27,low?120:151,-9);
  set(recoil, C,23,low?197:225,-10);
  set(recoil, N,33,low?246:277,-5);
  set(recoil, FK,16,low?69:87,-28);
  set(recoil, K,111,low?67:156,37);
  set(recoil, A,103,low?28:112,42);
  set(recoil, E,-12,low?164:204,42);
  set(recoil, W,9,low?204:236,52);
  set(recoil, FE,38,low?186:217,-22);
  set(recoil, FW,58,low?221:264,-16);
  if(original){
    for(const i of [A,W,FW]){extend[i][0]=original[i][0];extend[i][1]=original[i][1];}
    // Keep the pure, non-stateful sample backward-compatible at contact.
    // In the rendered match only the *support* foot is world-locked.
    if(!track&&contact){extend[FA][0]=original[FA][0];extend[FA][1]=original[FA][1];}
  }
  for(const key of [chamber,extend,recoil])key[FA]=[support,17,-31];
  if(launch){
    const legs=[K,A], end=i=>i===A?toeDrive:legs.includes(i)?kneeDrive:hipDrive;
    s.j=rest.map((p,i)=>p.map((v,k)=>blend(blend(v,chamber[i][k],load),extend[i][k],end(i))));
  }else s.j=mix(mix(extend,recoil,release),rest,settle);
  s.j[FA]=[support,17,-31];
  s.torso-=.18*hipDrive*(1-tail);s.hip+=.39*hipDrive*(1-tail);
  s.head-=.038*hipDrive*(1-tail);s.charge=load*(1-hipDrive);s.weight=hipDrive*(1-tail);
  s.lift=release*(1-settle);s.headFollow=.23;s.pelvisFollow=.28;
  s.nearToeCurl=low?.13*toeDrive*(1-settle):-.24*toeDrive*(1-settle);
  s.farToeCurl=.06*hipDrive*(1-settle);s.artDirectedKick=!low;
  return s;
}

// Separate the launch, roll and ground catch instead of holding two folded
// knees directly below the torso. Writes only model-local joints; the match's
// physics still owns height, direction, time of flight, and get-up timing.
const THROW_HOLD=[
  [8,157,1],[-10,239,-3],[-17,288,-9],[28,215,-30],[45,244,-15],
  [-31,209,40],[27,251,29],[-36,95,-25],[-50,17,-32],[54,101,29],[57,17,34],
];
const THROW_LIFT=[
  [19,158,3],[-25,230,-9],[-39,264,-12],[21,220,-29],[63,240,-9],
  [-41,205,43],[13,229,38],[-8,86,-25],[-29,14,-37],[107,112,32],[118,55,37],
];
const THROW_ROLL=[
  [12,129,9],[-64,163,-9],[-110,181,-13],[2,161,-32],[38,140,-19],
  [-71,195,39],[-30,242,25],[57,66,-22],[77,20,-26],[102,148,33],[177,115,41],
];
const THROW_DESCEND=[
  [28,68,7],[-65,83,-6],[-111,103,-9],[-18,96,-34],[31,72,-27],
  [-68,111,38],[-55,161,37],[84,56,-24],[153,17,-28],[115,85,32],[188,53,46],
];
const THROW_FLOOR=[
  [24,39,7],[-70,35,-6],[-118,41,-12],[-26,42,-30],[29,28,-24],
  [-71,60,38],[-49,94,33],[98,30,-23],[166,17,-26],[127,58,33],[182,33,43],
];
const THROW_SETTLED=[
  [21,35,6],[-72,35,-5],[-121,39,-10],[-27,39,-29],[22,22,-23],
  [-71,49,39],[-17,47,30],[83,25,-24],[153,17,-27],[112,39,31],[177,17,40],
];
const THROW_RISE=[
  [-11,89,-7],[-28,163,-8],[-14,207,0],[1,149,-27],[24,179,-16],
  [-56,123,30],[-43,76,41],[-35,52,-24],[-52,17,-31],[52,59,27],[44,17,33],
];
function thrown(s,f,p){
  const r=f.reaction;
  if(f.grounded===false){
    const u=clamp((8.4-(f.vy??8.4))/16.9,0,1);
    // Short braced lift, long tilted roll, then rear boot leads the catch.
    if(u<.24)s.j=mix(THROW_HOLD,THROW_LIFT,ease(u/.24));
    else if(u<.56)s.j=mix(THROW_LIFT,THROW_ROLL,ease((u-.24)/.32));
    else if(u<.89)s.j=mix(THROW_ROLL,THROW_DESCEND,ease((u-.56)/.33));
    else s.j=mix(THROW_DESCEND,THROW_FLOOR,ease((u-.89)/.11));
    s.torso=1.02+.51*ease(u/.63);s.hip=1.47+.46*ease(u/.57);s.head=1.14+.36*ease(u/.75);
    s.headFollow=.90;s.pelvisFollow=.92;
    s.nearToeCurl=.27*Math.sin(Math.PI*u);s.farToeCurl=-.17*Math.sin(Math.PI*u);
    s.shock=.85*(1-ease(u/.68));s.lift=u;s.throwProgress=u;
  }else{
    const u=clamp((18-(r?.remaining??0))/18,0,1);
    const settle=ease(u/.26),rise=f.hp>0?ease((u-.47)/.27):0,stand=f.hp>0?ease((u-.76)/.24):0;
    s.j=mix(mix(mix(THROW_FLOOR,THROW_SETTLED,settle),THROW_RISE,rise),NEUTRAL,stand);
    s.torso=1.53-.50*rise;s.hip=1.93-.40*rise;s.head=1.50-.46*rise;
    s.headFollow=1-.75*rise;s.pelvisFollow=1-.65*rise;
    s.nearToeCurl=.18*(1-settle);s.farToeCurl=0;
    s.shock=.55*(1-settle);s.lift=1-rise;s.throwProgress=1+u;
  }
  return s;
}
function strike(s,f,motion,t){
  const action=f.action;
  if(!action||!action.move?.strikes?.length)return s;
  const leg=isKick(f), hits=action.move.strikes, frame=action.frame;
  const first=hits[0].frame,last=hits.at(-1).frame+(hits.at(-1).active??1)-1;
  const type=f.pose, low=type==='sweep', airborne=f.grounded===false;
  const chamber=copy(leg?CHAMBER:SNAP_CHARGE), snap=copy(leg?RECHAMBER:SNAP_CHARGE);
  const close=copy(NEUTRAL);
  if(low){
    for(const i of [H,C,N,E,FE])shift(chamber,i,-10,-50);
    shift(chamber,K,6,-71);shift(chamber,A,0,-101);
  }
  if(type==='heavy' || type==='uppercut'){
    for(const i of [H,C,N,E,W])shift(chamber,i,-8,type==='uppercut'?-36:-16);
  }
  const tip=asStage(motion,s.j)??copy(s.j);
  // This middle key is authored around a pelvis pivot. Keep contact endpoints
  // from the actual resolved tick; the rest of the figure acts around them.
  const contact=copy(tip);
  const drift=leg?[-17,12]:[9,2];
  shift(contact,H,drift[0],low?-4:drift[1],-5);
  shift(contact,C,leg?-15:8,-8,3);
  shift(contact,N,leg?-11:6,-10,2);
  shift(contact,FE,leg?4:-5,3,-5);
  shift(contact,E,leg?-13:3,-2,8);
  shift(contact,FK,-5,-2,0);
  shift(contact,K,leg?8:3,leg?6:0,5);
  contact[A][2]=leg?41:33;contact[FA][2]=-31;
  contact[W][2]=leg?32:38;contact[FW][2]=-21;
  if(airborne){
    for(const i of [A,FA,K,FK]){snap[i][1]+=18;chamber[i][1]+=20;}
  }
  let wind=0,drive=0,release=0;
  if(frame<first){
    const u=frame/Math.max(1,first);
    wind=ease(u/.51)*(1-ease((u-.56)/.44));
    drive=ease((u-.53)/.47);
    s.j=mix(mix(s.j,chamber,ease(u/.51)),contact,drive);
  }else if(frame<=last){
    let tuck=0;
    for(let i=0;i<hits.length-1;i++){
      const a=hits[i].frame+(hits[i].active??1)-1,b=hits[i+1].frame;
      if(frame>a&&frame<b){
        tuck=Math.sin(Math.PI*ease((frame-a)/(b-a)));
        break;
      }
    }
    wind=tuck*.60;drive=1-tuck;
    s.j=tuck>0?mix(contact,snap,tuck*.53):contact;
  }else{
    const u=clamp((frame-last)/Math.max(1,action.move.duration-last-1),0,1);
    drive=1-ease(u/.52);release=ease(u/.39)*(1-ease((u-.38)/.62));
    const returnPose=airborne?AIR:close;
    s.j=mix(mix(contact,snap,ease(u/.38)),returnPose,ease((u-.34)/.66));
  }
  if(leg){
    s.torso+=.16*wind-.16*drive+.08*release;s.hip-=.19*wind-.40*drive+.17*release;
  }else{
    s.torso-=.16*wind-.35*drive+.07*release;s.hip-=.12*wind-.23*drive;
  }
  s.head+=.05*wind-.06*drive;s.charge=wind;s.weight=drive;s.lift=release;
  return s;
}
function react(s,f,m,p={},track){
  const pose=f.pose, r=f.reaction, u=r ? clamp(1-r.remaining/Math.max(1,r.duration),0,1) : clamp(f.t??0,0,1);
  if(track && (pose!=='down'||track.throwReaction!==r))track.throwReaction=null;
  if(track && r&&p.contact?.type==='throw')track.throwReaction=r;
  if(pose==='down'&&(p.contact?.type==='throw'||(r&&track?.throwReaction===r)))return thrown(s,f,p);
  if(!r && pose!=='hurt' && pose!=='down')return s;
  const recoil=(1-ease(u/.82))*(p.contact?.damage>=10?1:.76);
  const localY=(p.contact?.y??(pose==='lowguard'?61:155))-(f.y??0);
  const high=ease((localY-157)/64),low=1-ease((localY-70)/65);
  if(pose==='down'){
    const authored=asStage(m,s.j);
    if(authored)s.j=authored;
    s.torso-=.27*recoil;s.hip-=.24*recoil;s.head-=.12*recoil;
  }else if(pose==='hurt'){
    shift(s.j,H,-9*recoil,-12*low*recoil,-4*recoil);
    shift(s.j,C,(-24+19*low)*recoil,-(7+8*low)*recoil,-14*recoil);
    shift(s.j,N,(-27-17*high+22*low)*recoil,(10*high-15*low)*recoil,-14*recoil);
    shift(s.j,FE,9*recoil,-7*recoil,-10*recoil);shift(s.j,E,-12*recoil,-7*recoil,10*recoil);
    shift(s.j,FW,8*recoil,-17*recoil,-12*recoil);shift(s.j,W,-17*recoil,-19*recoil,10*recoil);
    if(f.grounded===false){
      const a=asStage(m,s.j);
      if(a)for(const i of [K,A,FK,FA])s.j[i]=a[i];
    }
    s.torso-=.28*recoil;s.hip+=.075*recoil;s.head-=.16*high*recoil;
  }else if(pose==='guard'||pose==='lowguard'){
    shift(s.j,H,-6*recoil,-8*recoil);
    shift(s.j,C,-12*recoil,-9*recoil,-4*recoil);
    shift(s.j,N,-15*recoil,-8*recoil,-3*recoil);
    shift(s.j,W,-8*recoil,4*recoil,5*recoil);shift(s.j,FW,-11*recoil,3*recoil,3*recoil);
    s.torso-=.12*recoil;
  }
  s.shock=recoil;
  return s;
}
function followFoot(f,time,j,plant,track){
  if(!track)return;
  const now=Math.round(time*60),x=f.x??0,y=f.y??0,face=f.facing<0?-1:1;
  const continuous=track.fighter===f&&face===track.facing&&now>=track.frame&&
    now-track.frame<=6&&Math.abs(x-track.x)<42;
  const canLock=f.grounded!==false&&quiet.has(f.pose??'idle')&&!f.action&&!f.reaction;
  if(!continuous||!canLock)track.feet=[null,null];
  if(canLock)for(const [k,i] of [A,FA].entries()){
    if(plant[k]<.87){track.feet[k]=null;continue;}
    const a=j[i],world=x+face*a[0];
    if(!track.feet[k]&&plant[k]>=.995)track.feet[k]=[world,y+17,a[2]];
    const anchor=track.feet[k];
    if(anchor){
      const dx=anchor[0]-world,hold=ease((plant[k]-.87)/.13)*(1-ease((Math.abs(dx)-48)/48));
      a[0]+=dx*face*hold;a[1]=blend(a[1],anchor[1]-y,hold);a[2]=blend(a[2],anchor[2],hold);
    }
  }
  Object.assign(track,{fighter:f,frame:now,x,facing:face});
}
function hair(f,s,time,pitch) {
  const v=clamp((f.vx??0)*(f.facing??1),-12,12);
  // Staggered lag down the three links; immutable sampling is important for
  // hit-freeze and replay. These are additive local [pitch,yaw,roll] radians.
  return [0,1,2].map(i=>{
    const q=i/2,r=1+q*.6,w=time*6-i*.8;
    return [
      clamp(.018*v*r-.21*s.shock*r+.17*s.lift*r+.085*Math.cos(w),-.65,.65),
      clamp((s.torso-1.03)*.48*r+.08*Math.sin(w*.61),-.48,.48),
      clamp(-pitch*.26*r+.14*s.charge*r+.065*Math.sin(w),-.4,.4),
    ];
  });
}
const side=(a,r,yaw,k,y)=>[a[0]-k*Math.cos(yaw)*r,a[1]+y,a[2]+k*Math.sin(yaw)*r];

export function sampleVesper(f,motion,time=0,track,presentation={}){
  const pose=f.pose??'idle',t=motion?.t??f.t??0,local=asStage(motion,NEUTRAL);
  let s=stance(f,time);
  if(f.action&&f.grounded!==false&&['kick','sweep'].includes(pose))s=groundedKick(s,f,motion,track);
  else if(f.action)s=strike(s,f,motion,t);
  else if(pose==='jump'){
    const a=copy(AIR), u=clamp(f.t??t,0,1), open=ease((u-.64)/.36);
    for(const i of [A,FA,K,FK])shift(a,i,0,-17*open,0);
    s.j=mix(s.j,a,.62+.38*ease(Math.sin(Math.PI*u)));
    s.torso-=.075*Math.sin(Math.PI*u);s.lift=open;
  }else if(pose==='dash' && local){
    s.j=mix(s.j,local,ease(t/.30)*(1-ease((t-.58)/.42)));
  }
  s=react(s,f,motion,presentation,track);
  const j=s.j,aerial=f.grounded===false||pose==='jump'||pose==='airkick';
  const land=Number.isFinite(presentation.landAge)?presentation.landAge:99;
  if(land>=0&&land<12&&!aerial&&!f.reaction&&!f.action){
    const settle=1-ease(land/12);
    shift(j,H,4*settle,-11*settle);shift(j,C,6*settle,-15*settle);shift(j,N,5*settle,-14*settle);
  }
  const foot=(i,isNear)=>{
    const plant=aerial||pose==='down'?0:ease((37-j[i][1])/20);
    const kick=isKick(f)&&isNear, tilt=isNear?motion?.footTilt:motion?.backTilt;
    const fling=s.throwProgress!=null&&s.throwProgress<1
      ? (isNear?.42:-.24)*Math.sin(Math.PI*s.throwProgress) : 0;
    return {plant, yaw:blend(kick?.06:isNear?-.34:.41,isNear?-.33:.46,plant),
      pitch:plant>=.995?0:-(tilt??(aerial?-.11:0))*(1-plant)+fling,
      toeCurl:(isNear?s.nearToeCurl:s.farToeCurl)??0};
  };
  const nearFoot=foot(A,true),farFoot=foot(FA,false);
  followFoot(f,time,j,[nearFoot.plant,farFoot.plant],track);
  const open=clamp(presentation.cameraOpen??0,0,1);
  const rawHip=clamp(s.hip,1.15,2.16),rawChest=clamp(s.torso,.57,1.65);
  const hip=blend(rawHip,Math.PI-rawHip,open*.63),back=blend(rawChest,Math.PI-rawChest,open*.86);
  const headYaw=blend(s.head,Math.PI-s.head,open*.95);
  return {j,nearShoulder:side(j[C],34,back,1,16),farShoulder:side(j[C],34,back,-1,16),
    nearHip:side(j[H],19,hip,1,-3),farHip:side(j[H],19,hip,-1,-3),nearFoot,farFoot,
    torsoYaw:back,hipYaw:hip,headYaw,scale:1,t,drive:s.weight,recoil:s.shock,reaction:f.reaction?.pose||'',
    ponytail:hair(f,s,time,nearFoot.pitch),rigFootOffset:7.3,
    headFollow:s.headFollow,pelvisFollow:s.pelvisFollow,throwProgress:s.throwProgress,artDirectedKick:s.artDirectedKick};
}
