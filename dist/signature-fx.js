import {drawSignatureArt} from './signature-art.js';
import {drawStrikeEcho} from './impact-fx.js';

const PALETTES=[
  ['#fd4c23','#ffad57','#fff1ca'],
  ['#d83d8f','#fb9dd2','#fff0fd'],
  ['#c57432','#ffc573','#fff0d3'],
  ['#159192','#72f1e9','#e3fffa'],
];
const FALLBACK_MARKS=[[93,-225],[76,-151],[105,-42],[120,-188]];
const tau=Math.PI*2;
const unit=x=>Math.max(0,Math.min(1,x));
const isSignature=a=>a&&['special','super'].includes(a.move?.pose)&&a.move?.strikes?.length&&Number.isFinite(a.frame);
const CAP=4;
const MOVES=new Set(['riftBurst','riftStorm','afterimage','neonCyclone','faultLine','faultBreaker','mirageStep','phantomRush']);
const FLAMES=new Set(['riftBurst','riftStorm']);
export const isSignatureHit=e=>(e.contact??e.type)==='hit'&&MOVES.has(e.move);
const COST={low:16,medium:23,high:28};

// Stable envelope for UI/tests and the fighter-ground charge layer. Actual
// emitted marks also live on a fixed-tick timeline independent of culling.
export function signatureEnvelope(action){
  if(!isSignature(action))return {charge:0,pulse:0};
  const frame=action.frame;
  const first=action.move.projectile??action.move.strikes[0].frame;
  const charge=frame<first?Math.sin(Math.PI*.5*unit((frame-first+9)/9)):0;
  let pulse=0;
  for(const {frame:key} of action.move.strikes){
    const a=frame-key;
    if(a>=0)pulse=Math.max(pulse,(1-unit(a/11))**1.7);
  }
  return {charge,pulse};
}
function mark(id,cell){
  const [x,y]=cell?.rect?.contact??[];
  return Number.isFinite(x)&&Number.isFinite(y)?[Math.max(-20,Math.min(240,x)),-Math.max(0,Math.min(420,y))]:FALLBACK_MARKS[id];
}
function diamond(c,x,y,w,h){
  c.beginPath();c.moveTo(x-w,y);c.lineTo(x,y-h);c.lineTo(x+w,y);c.lineTo(x,y+h);c.closePath();c.fill();
}
const hash=(s)=>Math.abs(Math.sin(s*4.417+.64))*1;
export class SignatureTimeline{
  constructor(){this.cues=[];this.action=[null,null];this.frame=[-1,-1];}
  advance(){
    // One capped collection persists through hitstop and attack cancels.
    let j=0;
    for(const cue of this.cues)if(++cue.age<cue.life)this.cues[j++]=cue;
    this.cues.length=j;
  }
  observe(slot,f,cell,tick,ground,{quality='medium',reduced=false}={},raster=false){
    const a=f?.action??f?.finishPose;
    if(!isSignature(a)||!PALETTES[f.id]){
      this.action[slot]=null;this.frame[slot]=-1;return;
    }
    const same=this.action[slot]===a,last=same?this.frame[slot]:-1;
    this.action[slot]=a;this.frame[slot]=a.frame;
    if(last>=a.frame||(raster&&a.name==='riftStorm'))return;
    const powerful=a.move.pose==='super',launch=a.move.projectile;
    // Projectile launch and melee strikes remain distinct. A later impact
    // uses the existing combat event FX; there is no fabricated second hit.
    const beats=Number.isFinite(launch)?[{frame:launch}]:a.move.strikes;
    for(const {frame} of beats){
      if(frame<=last||frame>a.frame)continue;
      const gap=a.frame-frame, life=reduced?9:(COST[quality]??COST.medium)+(powerful?4:0);
      if(gap>=life)continue;
      const [lx,ly]=mark(f.id,cell);
      // Phase moves turn after crossing. The authored contact mark is local to
      // the displayed pose, not the side from which Rei started the move.
      const dir=(a.move.phase?f.facing:a.facing??f.facing)<0?-1:1;
      const launchMark=Number.isFinite(launch);
      // Start on the committed boot/hand if the asset supplies its mark.
      // At a cast launch, the curtain is placed between the caster and
      // projectile, without tracing a floating hit marker on the opponent.
      const x=f.x+dir*(launchMark?90:lx), y=ground-(f.y||0)+(launchMark?-146:ly);
      const cue={id:f.id,name:a.name,kind:'release',super:powerful,age:gap,life,
        x,y,groundY:ground,facing:dir,seed:tick*13+slot*573,airborne:!f.grounded,
        intensity:powerful?1:.76};
      if(this.cues.length>=CAP)this.cues.shift();
      this.cues.push(cue);
    }
  }
  land(shot,tick,ground,{quality='medium',reduced=false}={}){
    // A returned projectile may hit hundreds of units away, long after its
    // casting frames. Land from the confirmed contact, never caster position.
    if(reduced||!isSignatureHit(shot)||shot.projectile==null||shot.projectile===false||!FLAMES.has(shot.move))return false;
    if(this.cues.length>=CAP)this.cues.shift();
    const powerful=shot.move==='riftStorm';
    this.cues.push({id:0,name:shot.move,kind:'release',origin:'contact',super:powerful,age:0,
      life:(COST[quality]??COST.medium)+(powerful?3:0),
      x:shot.x,y:shot.y,groundY:ground,facing:shot.direction,seed:tick*17+905,airborne:true,
      intensity:powerful?1:.9});
    return true;
  }
  draw(c,{quality='medium',reduced=false}={}){
    for(const cue of this.cues){
      if(reduced){
        if(cue.origin==='contact')continue; // reduced contact already has its compact hit mark
        // Persist a single understated mark; no screen veil, shake, sparks
        // train or expansion when the OS asks for reduced motion.
        if(cue.age>=9)continue;
        c.save();c.globalAlpha*=.69*(1-cue.age/9);
        c.fillStyle=PALETTES[cue.id][1];diamond(c,cue.x,cue.y,16,9);
        c.restore();continue;
      }
      drawSignatureArt(c,{...cue,quality,reduced:false});
    }
  }
}

export function drawSignatureFx(c,f,cell,time,{reduced=false,quality='medium'}={}){
  if(reduced||!PALETTES[f.id]||!isSignature(f.action))return;
  const {charge}=signatureEnvelope(f.action);
  if(charge<.01)return;
  const [x0,y0]=mark(f.id,cell),[dark,lit,core]=PALETTES[f.id],base=c.globalAlpha;
  // Distinct silhouettes in the anticipation: Kai flame, Vesper crystal,
  // Onyx planted fissure, Rei side-cut wind. All converge before the release.
  const x=x0,y=f.id===2?-18:Math.min(-94,y0),p=f.action.frame;
  const strength=f.action.move?.pose==='super'?1:.74;
  c.save();c.translate(x,y);
  c.globalAlpha=base*charge*strength*.62;
  c.lineCap='round';c.lineJoin='round';c.strokeStyle=dark;c.lineWidth=4;
  const r=16+charge*21;
  if(f.id===0){
    c.fillStyle=dark;
    c.beginPath();c.moveTo(-r*.48,r*.55);c.quadraticCurveTo(-r*.67,-r*.18,4,-r*1.23);
    c.quadraticCurveTo(2,-r*.40,r*.55,r*.42);c.quadraticCurveTo(3,r*.8,-r*.48,r*.55);c.fill();
    c.fillStyle=core;diamond(c,1,-4,8*charge,r*.52);
  }else if(f.id===1){
    c.strokeStyle=lit;c.rotate(-.25+charge*.35);c.fillStyle=dark;
    diamond(c,0,0,r*.58,r*.75);
    c.fillStyle=core;diamond(c,0,0,r*.24,r*.54);
  }else if(f.id===2){
    c.beginPath();c.moveTo(-r*1.7,10);c.lineTo(-r*.7,5);c.lineTo(-8,13);c.lineTo(r*.36,1);c.lineTo(r*1.9,8);c.stroke();
    c.strokeStyle=lit;c.lineWidth=1.6;c.stroke();
  }else{
    c.strokeStyle=lit;c.lineWidth=2.5;c.beginPath();
    c.moveTo(-r*1.38,r*.35);c.quadraticCurveTo(0,-r*.38,r*1.10,r*.04);
    c.moveTo(-r*.8,r*.57);c.quadraticCurveTo(r*.15,-r*.26,r*.97,r*.23);c.stroke();
  }
  if(quality!=='low'){
    c.fillStyle=lit;
    for(let i=0;i<5;i++){
      const a=i*2.39996+p*.05, out=(1-charge*.64)*r*(1.1+hash(i+p*.2));
      diamond(c,Math.cos(a)*out,Math.sin(a)*out*.7,2.2,1.4);
    }
  }
  c.restore();
}

export function drawSignatureProjectile(c,p,t,ground,{quality='medium',reduced=false}={}){
  const {facing=1}=p,isSuper=Boolean(p.super),r=isSuper?59:27; // sprite extent, not collision
  const [dark,lit,core]=PALETTES[p.fighterId]||PALETTES[0];
  c.save();c.translate(p.x,ground);c.scale(facing<0?-1:1,1);
  const base=c.globalAlpha;
  c.fillStyle=dark;c.globalAlpha=base*.72;
  c.beginPath();c.moveTo(-r*2.25,0);c.bezierCurveTo(-r,-r*.58,r*.39,-r*.81,r*.9,-r*.15);
  c.quadraticCurveTo(r*1.22,r*.36,r*.35,r*.59);
  c.quadraticCurveTo(-r*.81,r*.59,-r*2.25,0);c.fill();
  c.fillStyle=lit;c.globalAlpha=base*.9;
  c.beginPath();c.moveTo(-r*1.55,r*.02);c.quadraticCurveTo(-r*.18,-r*.71,r*.64,-r*.32);
  c.quadraticCurveTo(r*.98,r*.15,r*.43,r*.42);c.quadraticCurveTo(-r*.35,r*.27,-r*1.55,r*.02);c.fill();
  c.fillStyle=core;c.globalAlpha=base*.9;diamond(c,r*.31,-r*.05,r*.44,r*.27);
  if(!reduced&&quality!=='low'){
    const limit=isSuper?8:5;
    for(let i=0;i<limit;i++){
      const u=((t*(i%2?.13:.08)+i*.41)%1);
      const side=i%2?-1:1,x=-r*(.67+u*2.7),y=side*r*(.16+u*.48)*hash(i*73);
      c.globalAlpha=base*.60*(1-u);c.fillStyle=i%3?lit:core;
      diamond(c,x,y,3+r*.18*(1-u),1.2+r*.036*(1-u));
    }
  }
  c.restore();
}

// Themed art creates the volume. Keep confirmed melee & projectile hit marks
// tight around the actual touched point instead of layering another full arc.
export function drawSignatureContactCore(c,shot,reduced=false){
  if(!isSignatureHit(shot)||shot.age>=12)return false;
  const [dark,lit,core]=PALETTES[shot.variant]??PALETTES[0],u=unit(shot.age/12),w=shot.heavy?26:20;
  c.save();c.translate(shot.x,shot.y);c.scale(shot.direction<0?-1:1,1);
  c.globalAlpha*=((1-u)**1.45);
  c.fillStyle=lit;
  if(reduced){diamond(c,0,0,12,7);c.restore();return true;}
  if((shot.path==='rise'))c.rotate(-.85);
  drawStrikeEcho(c,shot,true);
  c.fillStyle=dark;diamond(c,0,0,w*.92,11*(1-u*.65));
  c.fillStyle=lit;diamond(c,2,-1,w*.68,7.5*(1-u*.62));
  c.fillStyle=core;diamond(c,1,-2,w*.37,4.5*(1-u*.69));
  if(u<.42){
    c.fillStyle=core;
    diamond(c,w*.75,-8,4,1.5);diamond(c,-w*.58,6,3,1.4);
  }
  c.restore();return true;
}
