// Sampled from game state only: skipped draws, pauses and trail snapshots are deterministic.
// All coordinates are ground-relative in the 1280 × 720 scene, positive x toward the rival.
const H = 0, C = 1, N = 2, FE = 3, FW = 4, E = 5, W = 6, FK = 7, FA = 8, K = 9, A = 10;
const BASE = [[-8,-128],[6,-210],[21,-255],[47,-167],[91,-211],[-44,-169],[48,-202],[-41,-82],[-55,-17],[44,-74],[49,-17]];
const STANCES = [
  [[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0]],
  [[4,-8],[-4,-2],[-3,-2],[1,-10],[-3,-9],[-5,8],[-2,11],[4,0],[14,0],[-4,0],[2,0]],
  [[-5,-7],[-6,-3],[-8,-4],[1,8],[6,1],[-11,-3],[0,-5],[-10,-3],[-12,0],[13,-1],[13,0]],
  [[-12,13],[18,10],[16,8],[7,-4],[17,20],[5,12],[3,-1],[-14,8],[-15,0],[13,4],[13,0]],
];

const POSES = {
  crouch: { H:[-16,-76], C:[-3,-149], N:[17,-187], FE:[48,-112], FW:[82,-143], E:[-38,-112], W:[59,-150], FK:[-62,-50], K:[66,-52] },
  guard: { H:[-14,-128], C:[-6,-210], N:[7,-251], FE:[47,-179], FW:[66,-249], E:[-33,-170], W:[37,-237], K:[49,-72] },
  lowguard: { H:[-21,-74], C:[-13,-142], N:[5,-181], FE:[39,-88], FW:[59,-162], E:[-40,-101], W:[29,-168], FK:[-70,-47], K:[64,-49] },
  jump: { H:[-4,-133], C:[-8,-215], N:[13,-260], FE:[40,-163], FW:[80,-214], E:[-48,-162], W:[32,-198], FK:[-75,-93], FA:[-53,-34], K:[64,-113], A:[39,-61] },
  dash: { H:[-30,-110], C:[28,-187], N:[60,-222], FE:[82,-162], FW:[90,-205], E:[-47,-181], W:[-84,-152], FK:[-87,-58], FA:[-121,-25], K:[54,-59], A:[48,-17] },
  hurt: { H:[-12,-119], C:[-39,-195], N:[-52,-234], FE:[12,-170], FW:[50,-178], E:[-79,-164], W:[-64,-122], FK:[-35,-68], FA:[-66,-17], K:[54,-76], A:[50,-17] },
  down: { H:[-13,-32], C:[-91,-54], N:[-135,-39], FE:[-106,-34], FW:[-149,-29], E:[-68,-28], W:[-24,-29], FK:[33,-45], FA:[77,-15], K:[48,-36], A:[111,-16] },
  win: { H:[-4,-138], C:[-3,-222], N:[10,-269], FE:[51,-179], FW:[36,-151], E:[-63,-179], W:[-70,-249], FK:[-43,-80], FA:[-49,-17], K:[49,-81], A:[49,-17] },
};
const ATTACKS = {
  punch: [
    { H:[-25,-128], C:[-16,-205], N:[2,-247], E:[-81,-188], W:[-38,-211], FW:[62,-225] },
    { H:[21,-124], C:[54,-205], N:[82,-244], E:[101,-205], W:[174,-209], FE:[91,-172], FW:[72,-198], FK:[-52,-79], FA:[-72,-17], K:[59,-72], A:[68,-17] },
  ],
  heavy: [
    { H:[-30,-117], C:[-36,-197], N:[-20,-239], E:[-91,-199], W:[-111,-251], FE:[17,-162], FW:[53,-188] },
    { H:[34,-121], C:[71,-197], N:[87,-236], E:[124,-197], W:[184,-183], FE:[97,-166], FW:[101,-208], FK:[-41,-69], FA:[-62,-17], K:[67,-68], A:[75,-17] },
  ],
  kick: [
    { H:[-13,-131], C:[-25,-215], N:[-5,-253], E:[-62,-177], W:[-35,-210], FE:[20,-183], FW:[59,-216], K:[60,-141], A:[32,-94] },
    { H:[14,-128], C:[-34,-211], N:[-31,-256], E:[-77,-177], W:[-98,-156], FE:[28,-174], FW:[45,-215], FK:[-22,-72], FA:[-39,-17], K:[101,-141], A:[169,-132] },
  ],
  sweep: [
    { H:[-45,-76], C:[-82,-134], N:[-74,-172], E:[-108,-89], W:[-118,-45], FE:[-37,-97], FW:[-9,-121], FK:[-75,-42], FA:[-81,-17], K:[18,-57], A:[-2,-19] },
    { H:[3,-65], C:[-65,-112], N:[-76,-161], E:[-107,-65], W:[-112,-42], FE:[-35,-69], FW:[10,-74], FK:[-35,-31], FA:[-71,-17], K:[91,-39], A:[161,-18] },
  ],
  uppercut: [
    { H:[-32,-87], C:[-17,-150], N:[-1,-189], E:[-61,-108], W:[-21,-111], FE:[21,-117], FW:[52,-156], FK:[-64,-54], K:[52,-56] },
    { H:[32,-151], C:[61,-228], N:[78,-273], E:[94,-263], W:[143,-326], FE:[84,-189], FW:[58,-182], FK:[-21,-85], FA:[-46,-22], K:[71,-96], A:[66,-27] },
  ],
  airkick: [
    { H:[-9,-139], C:[-40,-214], N:[-23,-253], E:[-76,-187], W:[-61,-212], FE:[8,-186], FW:[47,-221], FK:[-66,-115], FA:[-79,-58], K:[51,-151], A:[14,-94] },
    { H:[-2,-135], C:[-52,-199], N:[-52,-240], E:[-98,-185], W:[-132,-172], FE:[0,-176], FW:[45,-208], FK:[-51,-94], FA:[-103,-54], K:[82,-123], A:[161,-110] },
  ],
  throw: [
    { H:[-20,-116], C:[-15,-194], N:[7,-236], E:[-51,-161], W:[4,-130], FE:[23,-151], FW:[52,-139] },
    { H:[26,-124], C:[65,-199], N:[75,-238], E:[92,-162], W:[139,-181], FE:[111,-226], FW:[150,-210], FK:[-29,-73], FA:[-54,-17], K:[65,-66], A:[76,-17] },
  ],
};
const SIGNATURES = [
  {
    special: {
      ready:{ H:[-27,-103], C:[-17,-185], N:[-4,-225], E:[-71,-151], W:[-32,-130], FE:[23,-146], FW:[-11,-125], FK:[-58,-57], K:[56,-57] },
      hits:[{ H:[20,-115], C:[39,-195], N:[56,-237], E:[47,-136], W:[104,-129], FE:[76,-167], FW:[104,-151], FK:[-45,-64], FA:[-70,-17], K:[65,-65], A:[67,-17] }],
    },
    super: {
      ready:{ H:[-22,-96], C:[-28,-168], N:[-9,-210], E:[-84,-137], W:[-53,-115], FE:[17,-129], FW:[-22,-106], FK:[-62,-52], K:[54,-54] },
      hits:[{ H:[29,-105], C:[49,-183], N:[65,-222], E:[59,-130], W:[136,-125], FE:[97,-151], FW:[139,-146], FK:[-48,-61], FA:[-90,-17], K:[78,-62], A:[88,-17] }],
    },
  },
  {
    special: {
      ready:{ H:[-17,-124], C:[-20,-202], N:[-1,-245], E:[-75,-158], W:[-62,-116], FE:[23,-174], FW:[65,-180], K:[64,-123], A:[15,-65] },
      tilt:[-.1,-.25,-.7],
      hits:[
        { H:[18,-116], C:[-35,-194], N:[-37,-235], E:[-85,-158], W:[-125,-135], FE:[12,-151], FW:[45,-194], FK:[-26,-54], FA:[-59,-17], K:[99,-92], A:[155,-78] },
        { H:[23,-122], C:[-24,-207], N:[-18,-248], E:[-71,-167], W:[-104,-130], FE:[25,-179], FW:[58,-223], FK:[-16,-67], FA:[-53,-17], K:[111,-133], A:[167,-146] },
        { H:[25,-130], C:[-21,-214], N:[-28,-253], E:[-66,-179], W:[-72,-136], FE:[30,-170], FW:[67,-188], FK:[-10,-72], FA:[-42,-17], K:[108,-171], A:[177,-198] },
      ],
    },
    super: {
      ready:{ H:[-30,-91], C:[-49,-172], N:[-29,-215], E:[-91,-136], W:[-67,-100], FE:[2,-140], FW:[45,-133], FK:[-68,-60], K:[61,-55] },
      tilt:[-.35,-.1,-.45,-.7],
      hits:[
        { H:[27,-130], C:[-24,-212], N:[-35,-253], E:[-79,-173], W:[-124,-149], FE:[32,-187], FW:[61,-236], FK:[-9,-70], FA:[-48,-17], K:[113,-164], A:[177,-174] },
        { H:[32,-124], C:[-44,-193], N:[-53,-235], E:[-108,-166], W:[-143,-145], FE:[11,-148], FW:[57,-188], FK:[-21,-85], FA:[-71,-37], K:[115,-110], A:[182,-103] },
        { H:[38,-139], C:[-27,-215], N:[-29,-257], E:[-77,-169], W:[-121,-159], FE:[28,-181], FW:[59,-220], FK:[-21,-100], FA:[-66,-54], K:[116,-148], A:[181,-162] },
        { H:[45,-155], C:[-15,-222], N:[-27,-265], E:[-65,-166], W:[-123,-145], FE:[32,-193], FW:[52,-235], FK:[-10,-98], FA:[-43,-40], K:[115,-188], A:[196,-216] },
      ],
    },
  },
  {
    special: {
      ready:{ H:[-23,-109], C:[-21,-193], N:[-2,-232], E:[-62,-146], W:[-29,-186], FE:[29,-148], FW:[44,-186], FK:[-63,-58], FA:[-77,-17] },
      hits:[{ H:[23,-98], C:[88,-170], N:[103,-198], E:[88,-138], W:[129,-157], FE:[118,-143], FW:[141,-181], FK:[-49,-52], FA:[-115,-17], K:[77,-58], A:[82,-17] }],
    },
    super: {
      ready:{ H:[-23,-92], C:[-23,-166], N:[-9,-210], E:[-68,-126], W:[-27,-171], FE:[20,-115], FW:[37,-164], FK:[-68,-53], K:[62,-52] },
      hits:[{ H:[39,-106], C:[108,-177], N:[130,-208], E:[106,-129], W:[162,-142], FE:[142,-164], FW:[204,-172], FK:[-56,-62], FA:[-117,-17], K:[97,-64], A:[110,-17] }],
    },
  },
  {
    special: {
      ready:{ H:[-42,-101], C:[31,-166], N:[57,-204], E:[-6,-145], W:[-50,-121], FE:[50,-134], FW:[26,-171], FK:[-106,-53], FA:[-140,-23], K:[52,-70], A:[77,-17] },
      hits:[{ H:[31,-104], C:[83,-177], N:[104,-215], E:[116,-156], W:[169,-177], FE:[102,-133], FW:[59,-119], FK:[-32,-60], FA:[-98,-17], K:[93,-63], A:[109,-17] }],
    },
    super: {
      ready:{ H:[-45,-96], C:[35,-167], N:[69,-205], E:[-8,-155], W:[-53,-126], FE:[61,-134], FW:[33,-156], FK:[-110,-49], FA:[-149,-24], K:[52,-60], A:[78,-17] },
      hits:[
        { H:[28,-100], C:[66,-176], N:[92,-216], E:[121,-150], W:[190,-186], FE:[114,-129], FW:[94,-164], FK:[-41,-62], FA:[-106,-17], K:[84,-71], A:[100,-17] },
        { H:[45,-99], C:[81,-174], N:[105,-210], E:[64,-139], W:[123,-126], FE:[143,-183], FW:[201,-160], FK:[-42,-58], FA:[-109,-17], K:[95,-71], A:[111,-17] },
        { H:[48,-120], C:[81,-204], N:[107,-242], E:[133,-182], W:[196,-190], FE:[141,-220], FW:[197,-229], FK:[-25,-62], FA:[-92,-17], K:[109,-64], A:[119,-17] },
      ],
    },
  },
];
const KEYS = ['H', 'C', 'N', 'FE', 'FW', 'E', 'W', 'FK', 'FA', 'K', 'A'];
export function isAttack(pose) {
  return !!ATTACKS[pose] || pose === 'special' || pose === 'super';
}

// Keep the upper body and feet on distinct rhythms. The heavy shifts deliberately;
// the kickboxer bounces on her lead foot; the runner coils close to the floor.
const STYLE = [
  { beat:5.2, bob:4, shift:4, stride:40, lift:19, arc:1, charge:1 },
  { beat:6.5, bob:7, shift:6, stride:38, lift:26, arc:1.12, charge:.93 },
  { beat:3.4, bob:3, shift:2, stride:43, lift:14, arc:.84, charge:1.24 },
  { beat:4.6, bob:4, shift:8, stride:42, lift:18, arc:1.15, charge:.85 },
];
// Four stance keys per fighter, sampled on a seamless loop. Each key offsets the
// pelvis, chest, head, far elbow/fist, near elbow/fist and both knees in that order.
const IDLE_JOINTS = [H,C,N,FE,FW,E,W,FK,K];
const IDLE = [
  {period:1.13, offset:.07, keys:[ // Kai: compact boxing guard, roll and reset.
    [[-15,4],[-20,2],[-16,1],[-16,1],[-21,3],[-12,3],[-7,4],[-12,4],[-6,5]],
    [[-6,-6],[-4,-10],[1,-8],[-1,-6],[-4,-14],[-6,-6],[-12,-19],[-4,-3],[-1,-4]],
    [[11,1],[17,4],[13,1],[13,8],[16,-1],[16,1],[17,-10],[3,0],[11,5]],
    [[2,5],[5,10],[5,5],[7,5],[8,-10],[2,12],[-5,9],[-1,6],[6,5]],
  ]},
  {period:.83, offset:.26, keys:[ // Vesper: spring through the knees, counterweight her hands.
    [[0,10],[-5,12],[-6,8],[-2,7],[-8,-2],[4,11],[12,17],[-7,9],[8,9]],
    [[9,-7],[7,-13],[6,-10],[7,-11],[15,-19],[1,-7],[-4,-11],[1,-7],[11,-3]],
    [[-4,5],[0,7],[3,5],[9,7],[12,13],[-6,-2],[-9,-12],[-8,6],[2,5]],
    [[-10,-4],[-16,-9],[-13,-7],[-13,-6],[-10,-9],[-8,-7],[2,4],[-12,-3],[-5,-1]],
  ]},
  {period:1.49, offset:.18, keys:[ // Onyx: slow, heavy brace and a deliberate opening of the guard.
    [[-12,9],[-16,11],[-11,8],[-9,9],[-12,15],[-14,11],[-10,10],[-10,6],[-4,7]],
    [[-8,3],[-10,-5],[-6,-3],[5,-4],[9,-13],[-20,-7],[-17,-14],[-6,2],[1,2]],
    [[7,-4],[11,-10],[8,-7],[16,-4],[16,-12],[-1,-5],[9,-11],[1,-2],[7,-3]],
    [[11,4],[16,8],[11,6],[16,5],[11,11],[9,8],[15,17],[5,3],[11,8]],
  ]},
  {period:1.31, offset:.43, keys:[ // Rei: low, asymmetric guard; dip, lead, then draw back.
    [[-17,4],[-21,13],[-22,9],[-19,8],[-25,-13],[-16,12],[-14,19],[-14,6],[-6,5]],
    [[-4,12],[-2,21],[-3,12],[-7,12],[-16,-10],[-2,14],[-7,6],[-7,9],[3,10]],
    [[14,4],[21,7],[16,6],[23,7],[19,13],[14,3],[17,-17],[6,2],[12,6]],
    [[0,-4],[3,-6],[6,-6],[1,-5],[4,3],[1,-7],[3,-10],[0,-3],[5,-3]],
  ]},
];

// A circular Catmull-Rom curve keeps both position and velocity continuous across
// the four keys. Ankles never enter the curve: only the knees and weight move.
function idleStance(id,time,amount=1) {
  const j=neutralStance(id);
  const {period,offset,keys}=IDLE[id];
  const beat=((time/period+offset)%1+1)%1*4;
  const index=Math.floor(beat);
  const u=beat-index, u2=u*u, u3=u2*u;
  const weights=[(-u3+2*u2-u)*.5,(3*u3-5*u2)*.5+1,(-3*u3+4*u2+u)*.5,(u3-u2)*.5];
  for(let i=0;i<IDLE_JOINTS.length;i++) {
    const target=j[IDLE_JOINTS[i]];
    for(let k=0;k<4;k++) {
      const point=keys[(index+k+3)%4][i], w=weights[k]*amount;
      add(target,point[0]*w,point[1]*w);
    }
  }
  return j;
}
const WIN = [
  { ...POSES.win, E:[-54,-250], W:[-37,-311] },
  { H:[-5,-137],C:[-21,-220],N:[-8,-265],FE:[39,-175],FW:[14,-137],E:[-66,-244],W:[-12,-289],K:[56,-81],A:[80,-17] },
  { H:[-3,-137],C:[-6,-223],N:[3,-270],FE:[72,-207],FW:[59,-269],E:[-95,-210],W:[-86,-271],FA:[-76,-17],A:[71,-17] },
  { H:[-19,-110],C:[27,-181],N:[45,-218],FE:[75,-145],FW:[27,-154],E:[-50,-133],W:[17,-158],FK:[-80,-70],FA:[-99,-17],K:[59,-58],A:[67,-17] },
];
const RETREAT = {
  H:[-23,-127],C:[-54,-201],N:[-54,-246],FE:[23,-168],FW:[56,-213],
  E:[-70,-157],W:[6,-184],FK:[-81,-86],FA:[-109,-16],K:[40,-95],A:[91,-46],
};
// Air punch, kick and heavy share a gameplay pose. Give the drawn moves different arcs.
const AIR_STRIKES = {
  airPunch:[
    { ...ATTACKS.airkick[0], E:[-82,-150], W:[-67,-214] },
    { H:[-12,-133],C:[44,-193],N:[70,-221],FE:[63,-121],FW:[95,-152],E:[76,-132],W:[127,-78],
      FK:[-77,-93],FA:[-119,-60],K:[59,-136],A:[42,-70] },
  ],
  airHeavy:[
    { ...ATTACKS.airkick[0], E:[-89,-249],W:[-32,-285],FE:[20,-269],FW:[-26,-288] },
    { H:[-21,-129],C:[36,-176],N:[62,-215],FE:[114,-134],FW:[136,-63],E:[73,-121],W:[123,-54],
      FK:[-83,-91],FA:[-121,-50],K:[53,-132],A:[34,-62] },
  ],
};
const square = x => x * x;
function smooth(x) {
  x = Math.max(0, Math.min(1, x));
  return x*x*(3-2*x);
}
function at(t, lo, hi) { return smooth((t-lo)/(hi-lo)); }
function add(p, dx, dy) { p[0] += dx; p[1] += dy; }
function blend(p, point, t) {
  if (!point) return;
  p[0] += (point[0] - p[0]) * t;
  p[1] += (point[1] - p[1]) * t;
}
function toward(j, pose, t) {
  for (let i=0; i<j.length; i++) blend(j[i], pose[KEYS[i]], t);
}
function sway(j, x, y) {
  add(j[H],x*.58,y*.76);
  add(j[N],x*1.18,y*.92);
  for (const i of [C,E,W,FE,FW]) add(j[i],x,y);
  add(j[K],x*.5+y*.33,y*.5);
  add(j[FK],x*.5-y*.33,y*.5);
}
function neutralStance(id) {
  return BASE.map(([x,y],i)=>[x+STANCES[id][i][0],y+STANCES[id][i][1]]);
}
function stance(id, time, style) {
  const j = neutralStance(id);
  const phase = style.beat*time+id*1.74;
  const rock = Math.sin(phase);
  const breath = Math.cos(phase*.46);
  const bounce = Math.cos(phase*2)*style.bob;
  sway(j,style.shift*rock,bounce+breath*2);
  add(j[N],-rock*1.7,-bounce*.35-breath*1.5);
  add(j[FW],rock*7,breath*4-bounce*.66);
  add(j[W],-rock*5,-breath*4+bounce*.42);
  add(j[E],-rock*2,breath*3);
  if (id===1) add(j[A],0,-Math.max(0,rock)*6);
  return j;
}

// A boxing shuffle: each foot slides backwards at world speed while planted,
// then lifts during the return stroke. No crossed feet or wall-clock phase jumps.
function walk(m, frames, speed, style) {
  const j=m.j, dir=speed<0?-1:1;
  const cycle=frames*Math.abs(speed)/(4*style.stride);
  const swing=((cycle+.25)%1);
  const reach=(swing<.5 ? 1-4*swing : 4*swing-3) * style.stride;
  const lift=Math.cos(cycle*Math.PI*2);
  const amount=at(frames,0,4);
  const lead=Math.max(0,lift)*amount, rear=Math.max(0,-lift)*amount;
  j[A][1]=BASE[A][1];
  const step=style.lift*.73;
  add(j[A],-reach*dir*amount,-lead*step);
  add(j[FA],reach*dir*amount,-rear*step);
  add(j[K],-reach*dir*.67*amount+lead*12,-lead*step*.65);
  add(j[FK],reach*dir*.67*amount+rear*13,-rear*step*.63);
  // Hold the horizon while pelvis catches weight; the head shouldn't pogo
  // from raised foot to raised foot. No changes to the planted x derivative.
  const compression=(2.9-6.5*square(lift))*amount;
  sway(j,dir*amount*8,compression);
  add(j[N],0,-compression*.48);
  add(j[W],reach*dir*.27*amount,-lead*6);
  add(j[FW],-reach*dir*.24*amount,-rear*8);
  m.footTilt=lead*.21*dir;
  m.backTilt=rear*.26*dir;
}
function dash(m, back) {
  const {j,t}=m;
  const drive=at(t,-.08,.31)*(1-at(t,.63,1));
  const catchFoot=at(t,.3,.8)*(1-at(t,.8,1));
  toward(j,back?RETREAT:POSES.dash,drive);
  sway(j,0,13*(1-at(t,0,.27))+13*catchFoot);
  if (back) {
    add(j[FA],-22*catchFoot,0);
    add(j[A],-28*catchFoot,-17*drive);
    m.footTilt=-.27*drive;
  } else {
    add(j[A],36*catchFoot,-27*drive*(1-at(t,.33,.68)));
    add(j[K],27*catchFoot,-17*drive);
    add(j[FA],29*catchFoot,-16*drive);
    add(j[W],-22*drive,24*drive);
    m.backTilt=.39*drive;
  }
}
function jump(m) {
  const {j,t}=m;
  const tuck=Math.sin(Math.PI*t);
  toward(j,POSES.jump,.24+.76*tuck);
  add(j[K],7*tuck,-20*tuck);
  add(j[A],-6*tuck,-13*tuck);
  add(j[FA],-18*tuck,-8*tuck);
  const reach=Math.sin(2*Math.PI*t);
  add(j[E],0,-reach*20); add(j[W],0,-reach*32);
  add(j[FW],-reach*14,reach*9);
  m.footTilt=.36*tuck;
  m.backTilt=.55*tuck;
}

// A hit-stop frame must show the *actual* strike, not an approximation based
// on one universal attack duration. Between multi-hits use a shortened chamber.
function attack(m, f, pose, style, id) {
  const {j,t}=m;
  const action=f.action;
  const signature=SIGNATURES[id][pose];
  const [ready,impact] = signature ? [signature.ready,signature.hits[0]] :
    AIR_STRIKES[action?.name] || ATTACKS[pose];
  const hits=action?.move?.strikes;
  const frame=action?.frame ?? t;
  const first=hits?.[0].frame ?? .4;
  const last=hits?.at(-1).frame ?? first;
  const duration=action?.move?.duration ?? 1;
  const kicking = pose==='kick'||pose==='sweep'||(pose==='airkick'&&!AIR_STRIKES[action?.name])||(id===1&&signature);
  const legArc = pose==='sweep'?9:34;
  const highArc = pose==='uppercut'?30:pose==='heavy'?-33:pose==='airkick'?-25:-14;
  let footAngle=signature?.tilt?.[0] ?? (pose==='sweep'?-.12:-.38);
  let extension;
  if (frame<first) {
    const phase = frame/first;
    const anticipate = at(phase,0,.52);
    const wind = at(phase, .44,1);
    toward(j,ready,anticipate);
    const torque=Math.sin(Math.PI*wind)*style.arc;
    for (let i=0; i<j.length; i++) {
      // Hips start the turn; elbow and wrist arrive just after the shoulder.
      const delay=(i===W||i===FW||i===A)?.69:(i===K||i===E||i===FE)?.61:i===H?.36:.47;
      blend(j[i],impact[KEYS[i]],at(phase,delay,1));
    }
    if (kicking) {
      add(j[A],-torque*23,-torque*legArc);
      add(j[K],torque*11,-torque*legArc*.4);
    } else {
      add(j[W],-torque*14,torque*highArc);
      add(j[E],torque*11,torque*highArc*.42);
    }
    sway(j,-4*style.charge*Math.sin(Math.PI*phase),4*style.charge*Math.sin(Math.PI*phase));
    extension=wind;
  } else if (frame<last) {
    const next = hits.findIndex(hit=>hit.frame>frame);
    const left=hits[next-1].frame;
    const u=(frame-left)/(hits[next].frame-left);
    const coil=at(u,.06,.55)*(1-at(u,.55,1));
    const blendBeat=at(u,.15,.92);
    toward(j,signature.hits[next-1],1);
    toward(j,signature.hits[next],blendBeat);
    if (kicking) {
      add(j[A],-88*coil,21*coil); add(j[K],-34*coil,-17*coil);
      add(j[W],38*coil,-42*coil); add(j[FW],13*coil,-8*coil);
      footAngle=signature.tilt[next-1]*(1-blendBeat)+signature.tilt[next]*blendBeat;
    } else {
      add(j[E],-38*coil,-16*coil); add(j[W],-60*coil,-29*coil);
      add(j[FE],-22*coil,12*coil); add(j[FW],-28*coil,18*coil);
    }
    sway(j,-12*coil,9*coil);
    extension=1-.86*coil;
  } else {
    const finish=last+(hits?.at(-1).active??1)-1;
    const u=Math.max(0,frame-finish)/Math.max(1,duration-finish);
    const recoil=at(u,0,.18)*(1-at(u,.18,.56));
    const pull=at(u,.08,.44)*(1-at(u,.44,.95));
    const end=signature?.hits.at(-1) || impact;
    extension=1-at(u,.12,.89);
    for (let i=0; i<j.length; i++) {
      const fade=i===W||i===FW||i===A?1-at(u,.1,.8):extension;
      blend(j[i],end[KEYS[i]],fade);
    }
    if (kicking) {
      add(j[A],-39*pull,-legArc*pull);
      add(j[K],-11*pull,-legArc*.6*pull);
      footAngle=signature?.tilt?.at(-1) ?? footAngle;
    } else if (pose==='throw') {
      add(j[W],-58*pull,-54*pull); add(j[E],-64*pull,-14*pull);
      add(j[FW],-44*pull,-58*pull);
    } else {
      add(j[W],-21*pull,17*recoil-17*pull);
      // The elbow falls back under the glove on an uppercut follow-through.
      // It doesn't collapse into the shoulder as the bent arm comes home.
      add(j[E],-38*pull,(pose==='uppercut'?58:9)*pull);
      add(j[FW],9*recoil,9*recoil);
    }
    const weight=style.charge;
    sway(j,(id===0&&signature?-13:8)*recoil*weight-7*pull,6*pull-5*recoil);
  }
  if (kicking) m.footTilt=footAngle*extension;
  if (f.grounded===false) {
    add(j[FK],-8,-11); add(j[FA],-7,-25);
    if (!kicking) add(j[A],-8,-22);
    m.backTilt=.32;
  }
}

function collapse(m,f) {
  const {j,t}=m;
  const rise=f.hp>0 && f.reaction?.pose==='down' && f.grounded &&
    Math.abs(1-f.reaction.remaining/f.reaction.duration-t)<.0001;
  const getUp = rise ? at(t,.65,.98) : 0;
  const airborne=f.grounded===false;
  const fall=airborne ? at(t,0,1)*.86 : at(t,0,.5);
  const bounce=airborne ? 0 : at(t,.48,.56)*(1-at(t,.56,.67));
  toward(j,POSES.hurt,.85);
  toward(j,POSES.down,fall);
  const arc=Math.sin(fall*Math.PI);
  add(j[N],-15*arc,-13*arc-14*bounce);
  add(j[C],-12*arc,-8*bounce);
  add(j[H],0,16*arc);
  add(j[FA],6*arc,-56*arc-9*bounce);
  add(j[A],-3*arc,-38*arc-21*bounce);
  add(j[W],-14*arc,-49*arc-3*bounce);
  add(j[FW],-16*arc,-68*arc-6*bounce);
  if (rise) {
    toward(j,POSES.crouch,at(t,.64,.84));
    blend(j[FA],BASE[FA],at(t,.64,.84));
    blend(j[A],BASE[A],at(t,.64,.84));
    for (let i=0;i<j.length;i++) blend(j[i],BASE[i],at(t,.83,.99));
    add(j[N],25*Math.sin(getUp*Math.PI),0);
  }
  m.t=fall*(1-getUp);
  m.backTilt=.4*m.t;
  m.footTilt=-.36*m.t;
}

// t returned here also drives the head roll and trailing cloth on a fall.
export function sampleMotion(f, time=0) {
  const id = Number.isInteger(f.id) && f.id>=0 && f.id<4 ? f.id : 0;
  const style=STYLE[id], pose=f.pose || 'idle';
  const speed=(f.vx||0)*(f.facing||1);
  const t=Number.isFinite(f.t) ? Math.max(0,Math.min(1,f.t)) : 0;
  const frames=f.poseFrames ?? t*36;
  const j=pose==='idle'
    ? idleStance(id,time,f.poseFrames==null ? 1 : .35+.65*at(frames,0,8))
    : stance(id,time,style);
  const m={j,t,footTilt:0,backTilt:0};
  if (isAttack(pose)) {
    // Use the same neutral guard when settling out of a grounded attack. A
    // visible recovery doesn't snap between the old stance and the idle keys.
    // Blends start/stay outside authored contact frames, including multi-hits.
    const frame=f.action?.frame;
    if(f.grounded && frame>=0 && frame<3) {
      const idle=idleStance(id,time);
      for(let i=0;i<j.length;i++) blend(j[i],idle[i],1-at(frame,0,3));
    }
    attack(m,f,pose,style,id);
    if(f.grounded && f.action) {
      const {strikes,duration}=f.action.move;
      const end=strikes.at(-1);
      const last=end.frame+(end.active??1)-1;
      const recovery=at(frame,last+(duration-last)*.59,duration-1);
      if(recovery>0){
        const resting=idleStance(id,time,.35);
        for(let i=0;i<j.length;i++) blend(j[i],resting[i],recovery);
        m.footTilt*=1-recovery;
        m.backTilt*=1-recovery;
      }
    }
  }
  else if (pose==='walk') walk(m,frames,speed,style);
  else if (pose==='dash') dash(m,f.dash?.back ?? speed<0);
  else if (pose==='jump') jump(m);
  else if (pose==='down') collapse(m,f);
  else if (pose==='hurt') {
    const recoil=(.72+.28*at(t,0,.16))*(1-at(t,.28,.98));
    toward(j,POSES.hurt,recoil);
    add(j[N],-14*recoil,-7*recoil);
    add(j[FW],8*recoil,-Math.sin(2*Math.PI*t)*22);
    add(j[W],-13*recoil,Math.sin(Math.PI*t)*17);
    if (f.grounded===false) {
      add(j[A],20,-38); add(j[FA],8,-48); add(j[FK],10,-18);
      m.footTilt=.41; m.backTilt=.6;
    }
  } else if (pose==='guard'||pose==='lowguard'||pose==='crouch') {
    // A held guard transfers weight above planted support, not on floating feet.
    j[FA][1]=j[A][1]=BASE[A][1];
    toward(j,POSES[pose],f.reaction?1:at(frames,-2,3));
    const block=f.reaction?(1-at(t,0,.75)) * Math.cos(t*7):0;
    sway(j,-10*block,5*block+Math.cos(time*style.beat)*2);
    add(j[FW],-7*block,Math.sin(time*style.beat)*3);
    add(j[W],-5*block,-Math.sin(time*style.beat)*2);
  } else if (pose==='win') {
    const flourish=at(t,.1,.36)*(1-at(t,.36,.7));
    toward(j,WIN[id],at(t,.02,.53));
    sway(j,0,-flourish*8+Math.cos(time*3)*1.7);
    add(j[W],-23*flourish,-17*flourish);
    add(j[FW],17*flourish,-11*flourish);
  }
  return m;
}
