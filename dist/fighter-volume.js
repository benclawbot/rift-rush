// Pose-local projection for the painted puppet. +X is always toward the rival:
// the parent canvas mirrors once. No history, combat state or world transforms.
import {isAttack} from './motion.js';

const H = 0, C = 1, N = 2, FE = 3, FW = 4, E = 5, W = 6, FK = 7, FA = 8, K = 9, A = 10;
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
function ease(x) {
  const u = clamp(x,0,1);
  return u*u*(3-2*u);
}

// Calibrated to each fighter's neutral chest lead, glove separation, travel and mass.
// Onyx braces his upper body against his hands; the others roll into the guard.
const STYLES = [
  {lean:14, guard:43, reach:16, twist:1,    girth:.62, arm:1, leg:1},
  {lean: 5, guard:42, reach:22, twist:1.06, girth:.56, arm:.96, leg:1.02},
  {lean:13, guard:56, reach:-17,twist:.84,  girth:.71, arm:1.10, leg:1.04},
  {lean:46, guard:52, reach: 9, twist:1.10, girth:.59, arm:1.01, leg:1.045},
];

// The hips initiate the turn, then the shoulders follow. Peaks use the exact
// authored contacts (including chained moves), never an independent timer.
function strikeArc(action,t,lead) {
  const hits=action?.move?.strikes, frame=action?.frame ?? t;
  const first=hits?.[0]?.frame ?? .4, last=hits?.at(-1)?.frame ?? first;
  if(frame<first) {
    const u=frame/first;
    const coil=ease(u/.43);
    return -.64*coil + 1.64*ease((u-.46+lead)/(.54+lead));
  }
  if(frame<last) {
    for(let i=1;i<hits.length;i++) {
      const a=hits[i-1].frame, b=hits[i].frame;
      if(frame<b) {
        const u=(frame-a)/(b-a), low=.53-lead*.5;
        return 1-1.28*ease(u/low)*(1-ease((u-low)/(1-low)));
      }
    }
  }
  const u=(frame-last)/Math.max(.001,(action?.move?.duration ?? 1)-last);
  return 1-ease((u-.085+lead*.45)/.68) - .16*ease((u-.45)/.23)*(1-ease((u-.68)/.32));
}

// All the visual settle starts well after the final authored contact. Motion
// drives the same interval, so shoulder depth and the guard settle together.
function settleAfterStrike(f) {
  if(!isAttack(f.pose) || !f.action || f.grounded===false)return 0;
  const {frame,move}=f.action;
  const last=move.strikes?.at(-1)?.frame ?? move.duration*.4;
  const start=last+(move.duration-last)*.59;
  return ease((frame-start)/Math.max(1,move.duration-1-start));
}
function poseTurn(f,j,style,time,t,settle) {
  // Derive the idle rotation from the sampled stance, not a second animation
  // clock. This preserves pauses, afterimages and the exact idle loop seam.
  const lean=(j[C][0]-j[H][0]-style.lean)/6;
  const reach=(j[FW][0]-j[W][0]-style.guard)/style.reach;
  let turn=.46*clamp(.54*lean+.46*reach,-1,1);
  let hips=-turn*.56;
  if(isAttack(f.pose)) {
    const leg=f.pose==='kick' || f.pose==='sweep' ||
      (f.pose==='airkick' && !['airPunch','airHeavy'].includes(f.action?.name)) ||
      (f.id===1 && (f.pose==='special'||f.pose==='super'));
    const chestArc=strikeArc(f.action,t,0);
    const hipArc=strikeArc(f.action,t,.15);
    const carry=1-ease((f.action?.frame ?? t)/(f.action ? 3 : .16));
    turn=turn*(carry+settle) + chestArc*(leg ? -.62 : .94)*(1-settle);
    hips=hips*(carry+settle) + hipArc*(leg ? 1 : .55)*(1-settle);
  } else if(f.pose==='walk') {
    const stride=(j[A][0]-j[FA][0]-104)/74;
    hips=clamp(stride,-1,1)*.56;
    turn=-hips*.76;
  } else if(f.pose==='dash') {
    turn=(f.dash?.back ? .56 : -.46)*Math.sin(t*Math.PI);
    hips=-turn*.65;
  } else if(f.pose==='down') {
    turn=-.31*(1-ease(t));
    hips=turn*.6;
  } else if(f.pose==='hurt') {
    turn=-.61*(1-ease(t));
    hips=-turn*.32;
  } else if(f.pose!=='idle' && f.pose) {
    turn=.12*Math.sin(time*4+(f.id || 0))+.32*turn;
    hips=-turn*.54;
  }
  return [clamp(turn*style.twist,-1,1),clamp(hips*style.twist,-1,1)];
}

// Unit of depth is roughly one shoulder span; positive is nearer the camera.
// Width combines perspective with the silhouette of a turning elliptical shell.
function part(z,silhouette=1,shear=0,turn=0) {
  const depth=clamp(z,-1,1);
  return {width:silhouette/(1-depth*.108),depth,shear,turn};
}
function bend(joint,end,shift,depth) {
  // Project the bend, but lock the authored glove, ankle and attack contacts.
  // Fade displacement out when a limb is already tightly foreshortened.
  const weight=ease(Math.hypot(end[0]-joint[0],end[1]-joint[1])/46);
  return [joint[0]+shift[0]*weight, joint[1]+(shift[1]+depth*2.1)*weight];
}

// Local pose fitting, not a new solve of the game movement. The chain's end
// stays at its authored contact. Tendons yield when a pose approaches its
// length budget, instead of stretching the costume into a telescoping sleeve.
function easeChain(start,bend,end,upper,lower,min,biasX,biasY) {
  const span=Math.hypot(end[0]-start[0],end[1]-start[1]);
  const budget=Math.max(1,(span+4)/(upper+lower));
  upper*=budget;lower*=budget;
  const ux=bend[0]-start[0],uy=bend[1]-start[1];
  const lx=bend[0]-end[0],ly=bend[1]-end[1];
  const a=Math.hypot(ux,uy), b=Math.hypot(lx,ly);
  const ua=(Math.max(0,a-upper)*ease((a-upper)/18))/(a||1);
  const la=(Math.max(0,b-lower)*ease((b-lower)/18))/(b||1);
  const ar=ease((min-a)/min),br=ease((min-b)/min);
  // The fallback direction is deliberately stronger than the degenerate
  // segment. This avoids a sudden 180-degree flip when two joints coincide.
  bend[0]+=-ux*ua-lx*la + biasX*(ar+br) + .30*(ux*ar+lx*br);
  bend[1]+=-uy*ua-ly*la + biasY*(ar+br) + .30*(uy*ar+ly*br);
  // A final elastic give keeps the turn visible through an extreme fold.
  // Deliberately use a shared direction instead of normalizing tiny deltas.
  const residual=Math.min(Math.hypot(bend[0]-start[0],bend[1]-start[1]),
    Math.hypot(bend[0]-end[0],bend[1]-end[1]));
  const pinch=ease((20-residual)/18);
  bend[0]+=biasX*pinch;
  bend[1]+=biasY*pinch;
}
export function projectVolume(f,joints,dims,time=0,poseT=f.t || 0) {
  const j=joints.slice(), style=STYLES[f.id] || STYLES[0];
  const recovery=settleAfterStrike(f);
  const [turn,hips]=poseTurn(f,j,style,time,poseT,recovery);
  const support=f.grounded===false ? 0 :
    isAttack(f.pose) ? recovery : ['idle','walk','guard','lowguard','crouch','win'].includes(f.pose) ? 1 : 0;
  if(support>0) {
    // Conserve body mass as the real stance rolls: slight pelvic travel first,
    // shoulders and head follow. Driven by planted-foot support, never by dt.
    const rear=ease((j[FA][1]+44)/27), lead=ease((j[A][1]+44)/27);
    const x=(j[FA][0]*rear+j[A][0]*lead)/(rear+lead||1)+13;
    const massX=.63*j[H][0]+.37*j[C][0];
    const shift=clamp((x-massX)*.17,-9,9)*ease(rear+lead)*support;
    j[H]=[j[H][0]+shift,j[H][1]];
    j[C]=[j[C][0]+shift*.62,j[C][1]];
    j[N]=[j[N][0]+shift*.44,j[N][1]];
  }
  const dx=j[H][0]-j[C][0], dy=j[H][1]-j[C][1];
  const len=Math.hypot(dx,dy)||1, right=dy/len, down=dx/len;
  const point=(o,x,y)=>[o[0]+right*x+down*y,o[1]-down*x+right*y];

  // Local ellipses pivot independently at the shoulder belt and pelvis.
  const yaw=.62+turn*.54, hipYaw=.53+hips*.39;
  const armZ=Math.sin(yaw), legZ=Math.sin(hipYaw);
  const spread=f.pose==='down' ? 1-ease(poseT)*.37 : 1;
  const shoulder=dims.shoulder*spread;
  const span=shoulder*Math.cos(yaw)/Math.cos(.62);
  const pelvis=dims.waist*Math.cos(hipYaw)/Math.cos(.53);
  const farShoulder=point(j[C],span*.71,-2+turn*3);
  const nearShoulder=point(j[C],-span*.86,1-turn*4);
  const farHip=point(j[H],-pelvis*.46,2+hips*2);
  const nearHip=point(j[H],pelvis*.43,6-hips*2);

  const nearArm=part(.42+.61*armZ), farArm=part(-.39-.62*armZ);
  const nearLeg=part(.37+.66*legZ), farLeg=part(-.37-.66*legZ);
  const chestWidth=Math.hypot(Math.cos(yaw),style.girth*armZ) /
    Math.hypot(Math.cos(.62),style.girth*Math.sin(.62));
  const torso=part(.05-.14*turn,chestWidth,(hips-turn)*.031,turn);
  const head=part(.16-.16*turn,1-.022*turn,-.049*turn);

  // Shared endpoints at every joint. At full extension the biceps roll
  // forward across the vest while the far arm recedes behind the ribcage.
  const elbowShift=(shoulder-span)*.44;
  const kneeShift=(dims.waist-pelvis)*.32;
  j[E]=bend(j[E],j[W],point([0,0],elbowShift,-turn*3.4),nearArm.depth);
  j[FE]=bend(j[FE],j[FW],point([0,0],-elbowShift,turn*2.5),farArm.depth);
  // As a kick extends, the counterbalancing arm opens behind the body.
  const open=isAttack(f.pose) ? ease(-turn/.52)*ease(hips/.62) : 0;
  j[E][0]-=open*22;
  j[E][1]-=open*(f.pose==='airkick' ? 44 : 25);
  j[K]=bend(j[K],j[A],point([0,0],-kneeShift,-hips*3),nearLeg.depth);
  j[FK]=bend(j[FK],j[FA],point([0,0],kneeShift,hips*2),farLeg.depth);
  const settle=f.pose==='down' ? 1-ease(poseT) : 1;
  const raised=f.pose==='uppercut' ? .09*ease((nearShoulder[1]-j[W][1]-25)/65) : 0;
  easeChain(nearShoulder,j[E],j[W],78*style.arm,79*style.arm*(1+raised),32,-14*settle,11*settle);
  easeChain(farShoulder,j[FE],j[FW],77*style.arm,79*style.arm,32,10*settle,14*settle);
  easeChain(nearHip,j[K],j[A],89*style.leg,85*style.leg,30,16*settle,-2*settle);
  easeChain(farHip,j[FK],j[FA],89*style.leg,85*style.leg,30,-13*settle,7*settle);
  // The head looks level while the torso turns underneath it.
  j[N]=point(j[N],2.8*turn,.85*turn);
  return {j,nearShoulder,farShoulder,nearHip,farHip,head,torso,nearArm,farArm,nearLeg,farLeg};
}
// Wrap the painted front of the chest around its curved shell. The projected
// sternum moves with yaw; the two silhouette edges remain pinned. Six spans
// suffice at game scale. A subpixel overlap prevents seams on rotated limbs.
export function drawTurned(ctx,image,rect,dx,dy,dw,dh,turn=0) {
  if(!dw || !dh)return;
  const [sx,sy,sw,sh]=rect;
  const bend=.095*clamp(turn,-1,1);
  const slices=6;
  const pad=Math.min(.65,Math.abs(dw)*.008);
  let left=0;
  for(let i=1;i<=slices;i++) {
    const u=i/slices;
    const right=u+4*bend*u*(1-u);
    const w=dw*(right-left);
    const extra=i<slices ? pad : 0;
    ctx.drawImage(image,sx+sw*(i-1)/slices,sy,sw/slices*(1+extra/w),sh,
      dx+dw*left,dy,w+extra,dh);
    left=right;
  }
}
