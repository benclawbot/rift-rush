// Deterministic contact art; no renderer dependency and no combat state writes.
const KINDS=Object.freeze({
  guard:   {life:15,radius:64, count:10,speed:9,  color:'#4bd5fa',core:'#d8f8ff'},
  hit:     {life:15,radius:65, count:9, speed:12, color:'#ff9964',core:'#fff0cc'},
  heavy:   {life:23,radius:108,count:16,speed:19, color:'#ff694e',core:'#fff0ca'},
  counter: {life:23,radius:96, count:15,speed:18, color:'#ffc250',core:'#fff3b7'},
  super:   {life:28,radius:127,count:19,speed:21, color:'#e18eff',core:'#fff2ff'},
  throw:   {life:21,radius:95, count:13,speed:15, color:'#eeb68c',core:'#fff2dd'},
  clash:   {life:18,radius:80, count:13,speed:14, color:'#b1abff',core:'#eef0ff'},
});
const HEAVY_MOVES=new Set(['heavy','airHeavy','sweep','uppercut','faultLine']);
// One identity for the contact light, reflected glow, ink and fragments.
// Guard and clash deliberately retain their neutral defensive colours.
const INKS=[
  {color:'#ff6228',core:'#fff3c0',edge:'#ffb631',shadow:'#93203b'},
  {color:'#ff328e',core:'#fff1fe',edge:'#ff97df',shadow:'#5d196c'},
  {color:'#ffb523',core:'#fff3cb',edge:'#ffe594',shadow:'#482d35'},
  {color:'#1eeae3',core:'#ebffff',edge:'#8efdff',shadow:'#2253ae'},
];
export const MAX_IMPACT_PARTICLES=48,MAX_IMPACT_SHOTS=8;
const unit=x=>Math.max(0,Math.min(1,x));
const jitter=(seed,i)=>{const x=Math.sin(seed*.73+i*127.1)*43758.5453;return x-Math.floor(x);};
export function impactProfile(e={}){
  const k=e.type==='block'||e.type==='throwtech'?'guard':e.type==='clash'?'clash':
    e.type==='throw'?'throw':e.type!=='hit'?null:e.super?'super':e.counter?'counter':
      e.knockdown||e.launch||e.damage>=10||HEAVY_MOVES.has(e.move)?'heavy':'hit';
  if(!k)return null;
  const ink=e.type==='hit'||e.type==='throw'?INKS[e.fighterId]:null;
  return {impact:k,...KINDS[k],...ink};
}
export function impactParticle(shot,i){
  const seed=shot.seed|0,j=jitter(seed,i),k=jitter(seed,i+214),v=jitter(seed,i+119);
  const speed=shot.speed*(.52+k*.88);
  const reflecting=shot.impact==='guard', radial=['counter','clash','super','throw'].includes(shot.impact);
  const theta=radial?i*2.39996+j*.38:(j-.51)*(reflecting?2.8:1.95);
  return {
    x:shot.x,y:shot.y,shot,age:0,life:Math.floor(shot.life*(.55+v*.4)),
    vx:Math.cos(theta)*speed*shot.direction*(reflecting?-1:1),
    vy:Math.sin(theta)*speed*.69-1.5,color:i%3===0?shot.core:i%3===1&&shot.edge?shot.edge:shot.color,
    fleck:shot.contact==='hit'&&!shot.volumeImpact&&i%3===1?shot.variant:null,
    size:.9+j*(shot.impact==='hit'?1.4:2.3),
  };
}
export function impactFrame(shot,reduced=false){
  if(!Object.hasOwn(KINDS,shot.impact)||!(shot.age>=0&&shot.age<shot.life))return null;
  if(reduced){
    if(shot.age>=10)return null;
    return {u:0,r:shot.impact==='guard'?37:29,gain:.8*(1-shot.age/10),reduced:true};
  }
  const u=unit(shot.age/shot.life);
  return {u,r:shot.radius*(.37+.77*(1-(1-u)**2)),gain:(1-u)**1.38,reduced:false};
}
function diamond(c,x,y,w,h){
  c.beginPath();c.moveTo(x-w,y);c.lineTo(x,y-h);c.lineTo(x+w,y);c.lineTo(x,y+h);c.closePath();c.fill();
}
function rim(c,r,tilt,start,end,sx=1,sy=.65){
  c.beginPath();c.ellipse(0,0,r*sx,r*sy,tilt,start,end);c.stroke();
}
function streak(c,theta,from,to,halfWidth){
  const x=Math.cos(theta),y=Math.sin(theta),gx=-y*halfWidth,gy=x*halfWidth;
  c.beginPath();c.moveTo(from*x-gx,from*y-gy);c.lineTo(to*x,to*y);
  c.lineTo(from*x+gx,from*y+gy);c.lineTo(from*x*.65,from*y*.65);c.closePath();c.fill();
}
const slashAngles=[-1.12,-.72,-.39,-.05,.31,.65,1.11,2.51,3.34,3.87];
// Short-lived pressure wave. Caller has already translated to the authored
// contact and mirrored the canvas. Never create cues from a pose or a swing.
export function drawStrikeEcho(c,shot,signature=false){
  const {variant:id,age,impact,seed}=shot,ink=INKS[id];
  if(!ink||shot.contact!=='hit'||shot.guard||shot.volumeImpact||age<0)return;
  const counter=impact==='counter', heavy=impact!=='hit', life=signature?10:heavy?16:10;
  if(age>=life)return;
  const t=age/life, spread=1-(1-t)**3, base=c.globalAlpha;
  const size=(signature?66:counter?127:heavy?110:67)*(.56+.56*spread);
  const from=size*(.15+.52*spread), width=(heavy?1:.73)*(1-.60*t);
  c.save();
  // A counter cuts across the line of motion. A heavy compresses a split
  // pressure front instead. Leave the centre open for the fist or boot.
  if(counter){
    c.globalAlpha=base*(1-t)**2;
    for(let i=0;i<4;i++){
      const a=-.93+i*Math.PI*.5;
      c.fillStyle='#ff9e1c';streak(c,a,from,size*(i%2?1:1.23),5*width);
      c.fillStyle='#fffbc5';streak(c,a,from,size*(i%2?.95:1.16),2.6*width);
    }
  }else if(heavy){
    c.globalAlpha=base*.9*(1-t);
    c.strokeStyle=ink.color;c.lineWidth=4*width;
    rim(c,size,.22,-1.27,.74,.52,.85);
    c.strokeStyle=ink.core;c.lineWidth=1.7*width;
    rim(c,size,.22,-1.05,.16,.49,.80);
    rim(c,size,.22,1.08,1.48,.52,.85);
  }
  // Animate a small number of hand-shaped accents in local polar space.
  // Fixed seed, no texture downloads, blur filters or per-frame emitters.
  const count=signature?3:heavy?6:4;
  for(let i=0;i<count;i++){
    const j=jitter(seed|0,i+615), k=jitter(seed|0,i+293);
    const a=(i/(count-1)-.5)*2.61+(j-.5)*.39;
    const len=size*(.66+.5*k)*(1-.33*spread), w=width*(4+4*j);
    c.save();c.rotate(a);c.translate(from*(.56+.72*j),0);
    c.globalAlpha=base*(1-t)*(.78+.22*k);
    c.fillStyle=ink.color;
    if(id===0){
      // A double lick of flame breaks away from a hot inner tongue.
      const tip=-len*(.21+.44*t),body=1.46*w;
      c.beginPath();c.moveTo(0,-body*.47);
      c.quadraticCurveTo(.39*len,-body,.46*len,tip*.8-body);
      c.lineTo(.44*len,tip*.26);
      c.bezierCurveTo(.69*len,tip*.1,.88*len,tip*.49,len,tip);
      c.quadraticCurveTo(.89*len,.76*body,.68*len,.6*body);
      c.lineTo(.77*len,1.25*body);
      c.bezierCurveTo(.45*len,.4*body,.30*len,1.46*body,0,body*.44);c.fill();
      c.fillStyle=ink.edge;
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(.28*len,-body,.41*len,tip*.45);
      c.lineTo(.34*len,0);c.quadraticCurveTo(.62*len,.1*body,.81*len,tip*.26);
      c.quadraticCurveTo(.4*len,body*.96,0,0);c.fill();
    }else if(id===1){
      // Tapered folded silk. Curl reverses across the strike.
      const bend=(i%2?-1:1)*len*(.54-.9*t);
      c.beginPath();c.moveTo(0,-w*.33);
      c.bezierCurveTo(.3*len,bend,.66*len,bend,len,-.4*bend);
      c.bezierCurveTo(.65*len,bend-w,.3*len,bend-w,0,w*.3);c.fill();
      c.beginPath();c.moveTo(.18*len,bend*.44);
      c.quadraticCurveTo(.56*len,bend+w*.44,len,-.4*bend);
      c.lineWidth=1.9*width;c.strokeStyle=ink.core;c.stroke();
    }else if(id===2){
      // Faceted dark chips split along bright, gold seams.
      const tip=len*(.52+.23*j);
      c.translate(len*.27,0);c.rotate((j-.52)*1.8*spread);
      c.fillStyle=ink.shadow;c.beginPath();c.moveTo(0,0);c.lineTo(.53*tip,-w*1.68);
      c.lineTo(tip,-w*.31);c.lineTo(.79*tip,w);c.lineTo(.22*tip,w*1.13);c.closePath();c.fill();
      c.fillStyle=ink.color;c.beginPath();c.moveTo(0,0);c.lineTo(.53*tip,-w*1.68);
      c.lineTo(tip,-w*.31);c.lineTo(.48*tip,0);c.closePath();c.fill();
      c.fillStyle=ink.edge;streak(c,-.06,0,tip,2.4*width);
    }else{
      // A fork grows from a stable elbow; no random lightning flicker.
      const sign=i%2?-1:1, bend=w*sign*(1.46+.43*spread);
      c.beginPath();c.moveTo(0,0);c.lineTo(.37*len,-bend);c.lineTo(.48*len,.26*bend);
      c.lineTo(.79*len,-bend);c.lineTo(len,-.45*bend);
      c.moveTo(.37*len,-bend);c.lineTo(.53*len,-bend*2.2);c.lineTo(.68*len,-2.3*bend);
      c.lineWidth=4.7*width;c.strokeStyle=ink.color;c.stroke();
      c.lineWidth=1.56*width;c.strokeStyle=ink.core;c.stroke();
    }
    c.restore();
  }
  c.restore();
}
// Painted contact cells advect away from the blow: a small hot origin,
// irregular torn streaks, then cooler vapor. The silhouette never repeats a ring.
function paintedBlow(c,shot,f,tilt){
  const {u,r}=f,{impact,color,core}=shot;
  const heavy=impact!=='hit', counter=impact==='counter', base=c.globalAlpha;
  const n=counter?12:heavy?10:6, cooler=shot.path==='kick'||shot.path==='sweep';
  c.rotate(tilt);
  const plume=1-(1-u)*(1-u);
  // The first fixed frame is often held during hitstop. Read as a distinct
  // fragmented strike even before the advected paint fans out.
  if(u<.42){
    c.globalAlpha=base*(1-u/.42);
    for(let i=0;i<4;i++){
      const a=(i-1.5)*.67+(jitter(shot.seed,i)-.5)*.24;
      const length=r*(1.45+jitter(shot.seed,i+34)*1.55)*(1-.8*u);
      c.fillStyle=color;streak(c,a,r*.12,length,2.8);
      c.fillStyle=core;streak(c,a,0,length*.86,1.25);
    }
    c.globalAlpha=base;
  }
  if(u>.06){
    c.globalAlpha=base*(.22+.24*Math.sin(Math.PI*u));
    const drift=r*(.32+plume*.46);
    const mist=c.createLinearGradient(-r*.44,0,r*1.35,0);
    mist.addColorStop(0,'#b6a4b000');mist.addColorStop(.33,cooler?'#dfdcf499':'#cc9b8a88');mist.addColorStop(1,'#b6a4b000');
    c.fillStyle=mist;
    for(let i=0;i<(heavy?4:2);i++){
      const z=jitter(shot.seed|0,113+i);
      const y=(i-(heavy?1.5:.5))*r*.24;
      c.beginPath();c.moveTo(-r*.4,y*.3);
      c.bezierCurveTo(drift*.46,y-r*(.24+z*.23),drift*.9,y+r*.14,drift*1.72,y-r*.25);
      c.bezierCurveTo(drift*1.08,y+r*(.24+z*.21),drift*.38,y+r*.11,-r*.4,y*.3);
      c.fill();
    }
  }
  const head=c.createRadialGradient(0,0,0,0,0,r*.61);
  head.addColorStop(0,core);head.addColorStop(.24,core);head.addColorStop(.58,color+'cb');head.addColorStop(1,color+'00');
  c.globalAlpha=base*(1-u)**2*.86;
  c.fillStyle=head;c.fillRect(-r*.62,-r*.62,r*1.24,r*1.24);
  const spray=c.createLinearGradient(-r*.35,0,r*1.56,0);
  spray.addColorStop(0,'#5127365a');spray.addColorStop(.25,core);spray.addColorStop(.52,color);spray.addColorStop(1,color+'12');
  c.fillStyle=spray;
  for(let i=0;i<n;i++){
    const a=jitter(shot.seed|0,i+80), b=jitter(shot.seed|0,i+103), d=jitter(shot.seed|0,i+140);
    const angle=(i/(n-1)-.5)*(counter?3.17:heavy?2.44:1.96)+(a-.5)*.31;
    const x=Math.cos(angle),y=Math.sin(angle), length=r*(.38+.81*b)*(heavy?1.23:1);
    const start=r*(.01+u*.67)*(.49+d*.73), end=start+length*(.9-.39*plume);
    const fat=(2.7+a*7)*(heavy?1.24:1)*(.9-.6*u), k=(b-.48)*length*.48;
    c.globalAlpha=base*(.55+.43*d)*(1-u*.49);
    c.beginPath();c.moveTo(start*x+fat*y,start*y-fat*x);
    c.bezierCurveTo(end*x*.70+fat*y,end*y*.70-fat*x,end*x-y*k,end*y+x*k,end*x,end*y);
    c.quadraticCurveTo(end*x*.74-y*fat*1.6,end*y*.74+x*fat*1.6,start*x,start*y);
    c.closePath();c.fill();
    if(i%3===0 && u<.65){
      c.globalAlpha=base*.62*(1-u);c.fillStyle=core;
      streak(c,angle,start*.78,end*.7,Math.max(.75,fat*.18));
      c.fillStyle=spray;
    }
  }
  c.globalAlpha=base;
  drawStrikeEcho(c,shot);
  if(u<.39){
    c.globalAlpha=base*(1-u*.94);c.fillStyle=core;
    diamond(c,1,0,(heavy?14:9)*(1-u),(heavy?6:4)*(1-u));
  }
}

export function drawImpact(c,shot,reduced=false,ornament=null){
  const f=impactFrame(shot,reduced);
  if(!f)return false;
  const {u,r,gain}=f,{impact,color,core,direction}=shot;
  c.save();c.translate(shot.x,shot.y);c.scale(direction<0?-1:1,1);
  c.globalAlpha*=gain;
  c.lineCap='round';c.lineJoin='round';
  if(reduced){
    // A small stationary mark gives contact feedback without flying particles,
    // rapid white flashes, camera displacement, or expanding rings.
    if(impact==='guard'){
      c.strokeStyle=color;c.lineWidth=4;rim(c,r,0,-1.18,1.18,.62,.75);
    }else{
      c.fillStyle=color;diamond(c,0,0,13,8);
      c.strokeStyle=color;c.lineWidth=3;rim(c,r,-.33,-1.04,1.04,.83,.63);
    }
    c.restore();return true;
  }
  const boost=impact==='super'||impact==='counter'||impact==='heavy';
  let tilt=shot.path==='rise'?-.78:shot.path==='sweep'?.18:shot.path==='kick'?-.24:-.13;
  if(impact==='guard'){
    // The defense silhouette faces the blow; fragments travel back at the attacker.
    c.strokeStyle='#173552';c.lineWidth=10.2*(1-.6*u);
    rim(c,r,0,-1.13,1.13,.55,.82);
    c.strokeStyle=color;c.lineWidth=4.5*(1-.6*u);
    rim(c,r,0,-1.13,1.13,.55,.82);
    c.strokeStyle=core;c.lineWidth=1.9;
    rim(c,r*.78,0,-.88,.77,.55,.82);
    c.fillStyle=color;
    for(const y of [-.55,.55])diamond(c,r*.39,y*r,5.5,3.3);
    c.restore();return true;
  }
  if(impact==='hit'||impact==='heavy'||impact==='counter'){
    paintedBlow(c,shot,f,tilt);
    c.restore();return true;
  }
  if(impact==='throw'||impact==='clash'){
    c.strokeStyle=color;c.lineWidth=(impact==='clash'?5:4)*(1-.52*u);
    const a=impact==='throw'?-1.07+u*.6:-.63;
    rim(c,r,0,a,a+1.32,.99,.52);
    rim(c,r,0,a+Math.PI,a+Math.PI+1.32,.99,.52);
    c.strokeStyle=core;c.lineWidth=1.5;
    rim(c,r*.82,-.35,a+.27,a+.82,.99,.52);
    rim(c,r*.82,-.35,a+Math.PI+.27,a+Math.PI+.82,.99,.52);
  }else{
    // Ink-colored cut beneath the luminous edges means the symbol reads
    // against both sunrise and wet neon without covering the fighter.
    const reserve=c.globalAlpha;
    c.rotate(tilt);
    if(boost){
      c.globalAlpha=reserve*.77;
      c.strokeStyle='#37202d';c.lineWidth=8*(1-.55*u);
      rim(c,r,-.15,-1.58,.71,1.04,.54);
      c.strokeStyle=color;c.lineWidth=4.8*(1-.55*u);
      rim(c,r,-.15,-1.58,.71,1.04,.54);
      c.strokeStyle=core;c.lineWidth=1.55;
      rim(c,r*.89,-.15,-1.43,.36,1.07,.53);
      if(impact==='super'){
        c.strokeStyle=color;c.lineWidth=2.1;
        rim(c,r*1.09,-.15,-1.12,.42,1.04,.54);
        rim(c,r*.98,-.15,1.95,3.4,1.04,.54);
      }
    }
    const scores=impact==='counter'?[-2.5,-.91,.64,2.09]:slashAngles;
    const count=impact==='counter'?4:impact==='super'?10:impact==='heavy'?8:5;
    for(let i=0;i<count;i++){
      const j=jitter(shot.seed|0,i+48);
      const from=r*(.22+j*.38),to=r*(.72+j*.53)*(boost?1.16:1);
      c.globalAlpha=reserve*(.68+j*.32);c.fillStyle=color;
      streak(c,scores[i],from,to,(boost?5.8:3.3)*(1-.64*u)*(j+.54));
      if(i%2===0){
        c.fillStyle=core;streak(c,scores[i],from,to*.84,(boost?1.9:1.4)*(1-.4*u));
      }
    }
    c.rotate(-tilt);
    c.globalAlpha=reserve;
    if(impact==='super'&&ornament)ornament(c,shot,f);
  }
  c.fillStyle=color;
  diamond(c,0,0,(boost?19:13)*(1-.55*u),(boost?11:7)*(1-.52*u));
  c.fillStyle=core;
  diamond(c,0,0,(boost?11:7)*(1-.6*u),(boost?6:4)*(1-.56*u));
  c.restore();return true;
}
export function drawImpactParticle(c,p){
  const u=unit(p.age/p.life),dx=p.vx*.84,dy=p.vy*.84;
  c.globalAlpha=(1-u)**1.7;c.fillStyle=p.color;
  if(p.fleck!=null){
    const w=p.size*(1-.54*u);
    if(p.fleck===1){
      diamond(c,p.x,p.y,2*w,3.4*w);return;
    }
    if(p.fleck===2){
      c.beginPath();c.moveTo(p.x-2*w,p.y-w);c.lineTo(p.x+w,p.y-w*1.6);
      c.lineTo(p.x+w*2,p.y);c.lineTo(p.x-w,p.y+2*w);c.fill();return;
    }
    // Fast cinders or static-charge trails, tapering to the previous tick.
    c.beginPath();c.moveTo(p.x,p.y);
    c.quadraticCurveTo(p.x-dx-w,p.y-dy-3*w,p.x-1.9*dx,p.y-1.9*dy);
    c.quadraticCurveTo(p.x-dx+w,p.y-dy+2*w,p.x,p.y);c.fill();return;
  }
  c.beginPath();
  c.moveTo(p.x-p.size,p.y+p.size*.7);c.lineTo(p.x+p.size,p.y-p.size*.7);
  c.lineTo(p.x-dx,p.y-dy);c.closePath();c.fill();
}

// Contact data for a baked Vesper kick is an art marker, not a collision test.
// No live joints are needed and an estimated marker is never used for a whiff,
// an unrelated clip, or a late, already-separated blow.
export function bakedImpactAnchor(shot,fighters,motions,ground){
  if(!shot||shot.projectile!=null&&shot.projectile!==false||
    !['hit','block','throw'].includes(shot.contact||shot.kind)||shot.age>5)return null;
  const a=fighters[shot.owner],b=fighters[shot.target],cell=motions[shot.owner];
  if(!a||!b||!cell?.baked||(a.action??a.finishPose)?.name!==shot.move)return null;
  const legacyKick=['closeKick','kick'].includes(cell.clip)&&['kick','sweep','afterimage','neonCyclone'].includes(shot.move);
  const legacyPunch=cell.clip==='punch'&&['punch','heavy','airPunch','airHeavy'].includes(shot.move);
  const [x0,y0]=cell.rect?.contact??((legacyKick||legacyPunch)?cell.rect?.tip:null)??[];
  if(!Number.isFinite(x0)||!Number.isFinite(y0))return null;
  const dir=a.facing<0?-1:1, raw=a.x+dir*x0;
  const height=(a.y||0)+y0,y=ground-height;
  if(Math.abs(raw-shot.x)>145||Math.abs(y-shot.y)>184||
    (raw-b.x)*dir>100)return null;
  // When a keyed strike reaches past the defender, keep the event inside
  // the outline's camera-side shoulder/hip instead of behind the defender.
  const x=(raw-b.x)*dir>18?b.x-dir*15:raw;
  const strike=shot.move==='sweep'?'sweep':shot.move==='uppercut'?'rise':
    (shot.contact||shot.kind)==='throw'?'throw':
      legacyKick||['kick','airKick','afterimage','neonCyclone'].includes(shot.move)?'kick':'punch';
  return {x,y,height,z:shot.owner===0?-2:2,strike,source:'baked'};
}
