import {contactCamera,contactGrade,contactImpulse} from './contact-presentation.js';
import {MAX_IMPACT_PARTICLES,MAX_IMPACT_SHOTS,impactProfile,impactParticle,drawImpact,drawImpactParticle,bakedImpactAnchor} from './impact-fx.js';
import {drawVesperFinisher} from './vesper-impact-art.js';
import {cutStage, cutStageBackdrop, drawStageBackdrop, depthForFrame, drawDepthPlates, drawStageLights} from './stage-depth.js';
import {StageGrounding} from './stage-grounding.js';
import {LitFrame,drawContactReturn,stageInk} from './fighter-light.js';
import {SignatureTimeline,drawSignatureFx,drawSignatureProjectile,isSignatureHit,drawSignatureContactCore} from './signature-fx.js';
import {RiftStormVolume,drawStormSample,preloadStorm} from './rift-storm-volume.js';
import {drawStormFloorBounce,stormLightEnergy} from './rift-storm-light.js';
import {warmRoster,matchFrameStatus,rosterFrame,drawRosterFrame,contactFeet} from './roster-frames.js';
import {renderHeight} from './fighter-proportions.js';
import {roster,stages} from './catalog.js';
import {drawGauge, newGauge} from './health-gauge.js';

const ground=607, TAU=Math.PI*2;
const img=src=>{const i=new Image();i.src='assets/'+src+'.webp';return i};
const ready=i=>i.complete && i.naturalWidth>0;
function poly(c,points,color){
  c.beginPath();c.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.closePath();c.fillStyle=color;c.fill();
}
function text(c,s,x,y,size,color='#fff',align='center',stroke=0,plain=false){
  c.font=plain?'700 '+size+'px Barlow, sans-serif':'italic 800 '+size+'px Title, Impact, sans-serif';
  c.textAlign=align;c.textBaseline='middle';
  if(stroke){c.lineWidth=stroke;c.lineJoin='round';c.strokeStyle='#080711';c.strokeText(s,x,y)}
  c.fillStyle=color;c.fillText(s,x,y);
}
function ellipse(c,x,y,w,h,col){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fill();
}
function glow(c,x,y,r,color){
  const b=c.createRadialGradient(x,y,0,x,y,r);b.addColorStop(0,color);b.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=b;c.fillRect(x-r,y-r,r*2,r*2);
}
function gradient(c,x,y,x2,y2,a,b){const g=c.createLinearGradient(x,y,x2,y2);g.addColorStop(0,a);g.addColorStop(1,b);return g}
function portrait(c,atlas,id,x,y,w,h,flip=false){
  if(!ready(atlas))return;
  const s=atlas.naturalWidth/2;
  c.save();c.translate(x+(flip?w:0),y);c.scale(flip?-1:1,1);
  c.drawImage(atlas,(id%2)*s+2,Math.floor(id/2)*s+2,s-4,s-4,0,0,w,h);c.restore();
}
const mod=(x,m)=>((x%m)+m)%m;
const smooth=value=>{
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
};

// A world-space lens only. The HUD, controls, hitboxes and frame clock never zoom.
// Use positions, not draw count, so catch-up frames and pauses cannot move the lens.
export function fightFrame(a,b){
  const near=smooth((530-Math.abs(a.x-b.x))/330);
  const air=smooth((Math.max(a.y,b.y)-16)/194);
  const push=.14*near*(1-air);
  const scale=1+push-.1*air;
  // Anchor to the near stage edge in the corners. Keep both sets of feet visible
  // and leave headroom under the life bars at the apex of a jump.
  const anchor=1280*smooth(((a.x+b.x)/2-175)/930);
  return {scale,x:(1-scale)*anchor,y:(1-scale)*ground+push*100+39*air};
}

// Match framing is independent of rig and simulation scale. Reserve headroom for
// raised hands, tall hair and simultaneous jumps, and reserve a body-width on
// either side so the zoom does not squeeze someone against the screen edge.
function keepInFrame(x,left,right,scale){
  // Reserve room for the backswing and trailing leg before the move starts.
  // Base the inset on separation, not the current animation cell.
  const margin=Math.min(106+290*smooth((790-(right-left))/490),(1280-(right-left)*scale)/2);
  return Math.max(margin-left*scale,Math.min(1280-margin-right*scale,x));
}
export function fightFrame3D(a,b){
  const left=Math.min(a.x,b.x), right=Math.max(a.x,b.x);
  const separation=right-left, midpoint=(left+right)*.5;
  const ext=f=>Math.max(0,f.y)+(f.pose==='uppercut'?452:408);
  const airborne=Math.max(ext(a),ext(b));
  const near=smooth((760-separation)/560);
  const floor=632+16*near;
  const scale=Math.min(1.16+.15*near,1068/Math.max(1,separation),(floor-116)/airborne);
  const center=1280*smooth((midpoint-175)/930);
  const x=keepInFrame(center*(1-scale),left,right,scale);
  return {scale,x,y:floor-ground*scale};
}

// Bracket the match with a modest camera move; live inputs use the base
// framing. Reuse its margins so a two-player corner KO never loses a fighter.
export function presentationFrame(frame,fighters,state,reduced=false){
  if(reduced||state.mode==='training')return frame;
  const intro=state.frame<0?smooth(-state.frame/52):0;
  const ending=state.finish>0?smooth(state.finish/16)*(1-smooth((state.finish-43)/36)):0;
  if(!intro&&!ending)return frame;
  const [a,b]=fighters,sep=Math.abs(a.x-b.x),apex=Math.max(...fighters.map(f=>Math.max(0,f.y)+(f.pose==='uppercut'?452:408)));
  const floor=ground*frame.scale+frame.y;
  const scale=Math.min(frame.scale*(1+.055*intro+.065*ending),1068/Math.max(1,sep),(floor-116)/apex);
  const anchor=ending&&state.winner<2?fighters[state.winner].x:(a.x+b.x)*.5;
  const ideal=frame.x+(frame.scale-scale)*anchor+ending*Math.max(-43,Math.min(43,(640-anchor)*.17));
  return {scale,x:keepInFrame(ideal,Math.min(a.x,b.x),Math.max(a.x,b.x),scale),y:floor-ground*scale};
}

export function settleMatchFrame(prior,target,tick,fighters,reduced){
  if(!prior||reduced||tick<prior.tick||tick-prior.tick>8)return {...target,tick};
  const dt=tick-prior.tick;
  if(!dt)return prior; // DOM redraws and pause cannot move the camera.
  const scale=Math.min(target.scale,prior.scale+(target.scale-prior.scale)*(1-.71**dt));
  const floor=target.y+target.scale*ground;
  const left=Math.min(...fighters.map(f=>f.x)),right=Math.max(...fighters.map(f=>f.x));
  const x=prior.x+(target.x-prior.x)*(1-.62**dt)+(target.scale-scale)*(left+right)*.5;
  return {x:keepInFrame(x,left,right,scale),y:floor-ground*scale,scale,tick};
}

export function openingCue(mode,frame){
  if(mode==='training'||!Number.isFinite(frame)||frame<-85||frame>=12)return null;
  if(frame<0)return {kind:'round',alpha:Math.min(1,(frame+85)/10,-frame/10)};
  return {kind:'fight',alpha:1-frame/12};
}

// Only body-local offsets change with the taller rig. Projectiles retain their
// launch altitude even after their owner lands, and ground dust stays at zero.
const projectileLift=renderHeight(126)-126;
export function effectHeight(e,owner){
  if(e.type==='clash'||e.type==='projectile'||e.projectile!=null)return e.y+projectileLift;
  const local=e.type==='super' ? 124 : e.type==='throwtech' ? 110 : e.y-(owner?.y||0);
  return e.y-local+renderHeight(local);
}

function shade(c,x,y,width,height,opacity){
  if(opacity<=0)return;
  c.save();c.translate(x,y);c.scale(width,height);c.globalAlpha*=opacity;
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,'#050311');g.addColorStop(.46,'#050311bb');g.addColorStop(1,'#05031100');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function contactShadow(c,f,motion){
  const air=smooth(f.y/212);
  const down=f.pose==='down'?(f.t??motion.t??0):0;
  shade(c,f.x-15*f.facing*down,ground+3,135+51*down+18*air,19+5*air,.69-.45*air);
  // Independent heel/toe contact follows the same pose as the visible boots.
  for(const ankle of [8,10]){
    const [x,y]=contactFeet(motion).j[ankle];
    const lift=f.y+y-17;
    const weight=1-smooth(lift/40);
    shade(c,f.x+f.facing*(x+11),ground+2,53,8,.95*weight);
  }
}
export class Arena {
  constructor(canvas){
    this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:false});
    this.bg=[0,1,2].map(i=>img('arena'+i));this.portraits=img('portraits');
    this.grounding=new StageGrounding();
    this.lit=[new LitFrame(),new LitFrame()];
    this.reduce=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
    this.weather=Array.from({length:152},()=>[Math.random()*1360,Math.random()*760,Math.random(),Math.random()]);
    this.three=null;
    this.graphicsTicket=0;
    const query=new URLSearchParams(typeof location==='undefined'?'':location.search);
    const profile=query.get('render')==='2d'?'canvas':query.get('quality')||'auto';
    this.setGraphics(profile);
    this.reset(0);
  }
  setGraphics(mode='auto'){
    const profile=['auto','low','medium','high','canvas'].includes(mode)?mode:'auto';
    if(this.graphicsProfile===profile&&(this.three||this.canvas.dataset.renderer==='loading-3d'||profile==='canvas'))return this.threeReady;
    const seq=++this.graphicsTicket;
    this.graphicsProfile=profile;
    this.three?.dispose();this.three=null;
    this.canvas.dataset.rendererProfile=profile;
    delete this.canvas.dataset.fighterArt;
    if(profile==='canvas'){
      this.canvas.dataset.renderer='canvas-2d';
      this.canvas.dataset.rendererReason='selected';
      return this.threeReady=Promise.resolve(false);
    }
    this.canvas.dataset.renderer='loading-3d';
    this.canvas.dataset.rendererReason='';
    return this.threeReady=import('./fight-3d.js').then(({Fight3D})=>{
      if(seq!==this.graphicsTicket)return false;
      this.three=new Fight3D(this.bg,{quality:profile});
      this.canvas.dataset.renderer='ready-3d';
      return true;
    }).catch(error=>{
      if(seq!==this.graphicsTicket)return false;
      this.canvas.dataset.renderer='canvas-fallback';
      this.canvas.dataset.rendererReason=error?.code||'renderer-load-error';
      return false;
    });
  }
  prewarm(p1,p2,stage){
    if(![p1,p2,stage].every(Number.isInteger))return Promise.resolve([]);
    const loaded=warmRoster([p1,p2]);
    if(!this.reduce?.matches&&(p1===0||p2===0))void preloadStorm();
    // Compile a stage in the background; this isn't needed by the frame pack.
    void Promise.resolve(this.threeReady).then(()=>this.three?.prewarm(stage)).catch(()=>{});
    return loaded;
  }
  reset(stage){
    if(this.stage!==stage){this.plates=null;this.worldBackdrop=null;}
    this.cameraFrame=null;this.reactions=[null,null];this.landings=[-999,-999];this.warnings=[null,null];
    this.stage=stage;this.fighters=null;this.shots=[];this.combos=[null,null];this.sparks=[];
    this.signature=new SignatureTimeline();
    this.storm=new RiftStormVolume();
    this.jolt={tick:0,strength:0,direction:1};this.clock=0;this.superFx=null;this.trails=[[],[]];this.gauges=[newGauge(),newGauge()];this.flinch=[0,0];this.trainingDamage=0;this.chain=0;this.chainTimer=0;
  }
  tick(){
    this.clock++;
    this.signature.advance();
    this.storm.advance(this.clock);
    if(this.chainTimer>0 && --this.chainTimer===0)this.chain=0;
    this.shots=this.shots.filter(p=>++p.age<p.life);
    this.sparks=this.sparks.filter(p=>{
      p.x+=p.vx;p.y+=p.vy;p.vx*=.945;p.vy=p.vy*.951+.46;
      return ++p.age<p.life;
    });
    this.flinch=this.flinch.map(v=>Math.max(0,v-1));
    if(this.superFx && ++this.superFx.age>34)this.superFx=null;
    this.combos=this.combos.map(v=>v&&++v.age<64?v:null);
  }
  effect(e){
    const x=e.x,owner=e.owner,y=ground-effectHeight(e,this.fighters?.[owner]),col=roster[e.fighterId]?.color||'#fff0ae';
    const fx=impactProfile(e);
    if(owner===0 && e.combo && (e.type==='hit'||e.type==='throw')){
      this.trainingDamage=e.damage+(e.combo===1?0:this.trainingDamage);
      const character=roster[e.fighterId];
      const labels=['punch','kick','heavy',character.special.replaceAll(' ','').toLowerCase(),character.super.replaceAll(' ','').toLowerCase()];
      const index=labels.indexOf(e.move.toLowerCase());
      if(e.combo===1)this.chain=0;
      if(index===this.chain)this.chain++;
      else if(index!==this.chain-1)this.chain=0;
      this.chainTimer=100;
    }
    const direction=Math.sign(e.facing||this.fighters?.[owner]?.facing||1);
    if(e.type==='telegraph'&&owner!=null&&Number.isFinite(e.duration)){
      this.warnings[owner]={start:this.clock,span:Math.max(1,e.duration),move:e.move};
    }
    if(e.type==='super')this.superFx={...e,y:ground-y,age:0,col};
    if(e.type==='projectile'&&e.move==='riftStorm'){
      this.storm.projectile(e,this.fighters?.[owner],this.clock,{reduced:this.reduce?.matches??false});
    }
    const impulse=contactImpulse(e);
    if(impulse>0&&(this.jolt.tick!==this.clock||this.jolt.strength<=impulse))
      this.jolt={tick:this.clock,strength:impulse,direction};
    if(e.type==='land'&&owner!=null)this.landings[owner]=this.clock;
    if(fx){
      if(e.target!=null)this.reactions[e.target]={...e,tick:this.clock};
      const guard=fx.impact==='guard',heavy=['heavy','throw','super','counter'].includes(fx.impact);
      const color=fx.impact==='super'?(roster[e.fighterId]?.color||fx.color):e.armored&&!guard?'#c4a5ff':fx.color;
      if(!guard && e.target!=null)this.flinch[e.target]=5;
      if(!guard && e.combo && (e.combo>1||e.counter||e.armored))this.combos[owner]={count:e.combo,age:0,counter:e.counter,armor:e.armored};
      const shot={type:'burst',x,y,age:0,...fx,
        direction,heavy,guard,color,target:e.target,owner,contact:e.type,
        projectile:e.projectile,move:e.move,knockdown:e.knockdown===true,variant:e.fighterId??0,
        path:['kick','airKick','afterimage','neonCyclone'].includes(e.move)?'kick':
          e.move==='sweep'?'sweep':e.move==='uppercut'?'rise':null,
        seed:this.clock*13+Math.round(x+y)+(owner??0)*109};
      this.shots.push(shot);
      const reduced=this.reduce?.matches??false;
      shot.volumeImpact=this.storm.contact(shot,x,y,this.clock,{reduced});
      if(!shot.volumeImpact)this.signature.land(shot,this.clock,ground,{quality:this.three?.quality??'low',reduced});
      if(this.shots.length>MAX_IMPACT_SHOTS)this.shots.shift();
      if(!this.reduce?.matches){
        const count=Math.min(shot.volumeImpact?6:fx.count,MAX_IMPACT_PARTICLES-this.sparks.length);
        for(let j=0;j<count;j++)this.sparks.push(impactParticle(shot,j));
      }
    }else if(['dash','jump','land'].includes(e.type)){
      if(!this.reduce?.matches&&this.shots.length<MAX_IMPACT_SHOTS)this.shots.push({type:'dust',x,y:ground-3,age:0,life:15,
        direction,contact:e.type, color:['#b090b0','#dca784','#83c5ce'][this.stage]||'#b090b0'});
    }
  }
  atmosphere(c,lens){
    const t=this.clock;
    const drift=lens[2].x-lens[0].x;
    if(this.stage===1){
      for(let i=0;i<39;i++){
        const [x0,y0,d,z]=this.weather[i];
        const x=mod(x0+t*(1+d*2)+drift*(.46+d),1340)-30,y=mod(y0+t*(.75+z*1.5)+10*Math.sin(t*.06+d*70),775)-38;
        c.save();c.translate(x,y);c.rotate(t*.048+z*11);c.globalAlpha=.4+d*.53;
        poly(c,[-8,0,0,-4,7,0,-2,3],d>.5?'#ff4815':'#ffac29');c.restore();
      }
      return;
    }
    const splash=this.stage===2;
    for(const near of [false,true]){
      c.lineWidth=near?1.6:.8;
      c.strokeStyle=near?(splash?'#b3faff64':'#ffd7ff4f'):(splash?'#b3faff25':'#ffd7ff21');
      c.beginPath();
      for(const [x0,y0,d,z] of this.weather){
        if((d>.69)!==near)continue;
        if(this.three&&!this.three.failed&&near&&d>.91)continue;
        const y=mod(y0+t*(near?15+z*12:5+z*8),780)-35;
        const x=mod(x0-t*(2+d*3)+drift*(near?1.45:.32),1340)-22;
        c.moveTo(x,y);c.lineTo(x-3-d*(near?7:2),y+(near?15:8)+z*17);
      }
      c.stroke();
    }
    const flash=mod(t+198,430);
    if(splash&&flash<12){
      c.globalAlpha=.105*(1-flash/12);c.fillStyle='#a9f3ff';c.fillRect(0,0,1280,720);c.globalAlpha=1;
    }
  }
  draw(battle,state){
    const c=this.c, t=this.clock, bg=this.bg[this.stage],fighters=battle.fighters;
    c.fillStyle='#211431';c.fillRect(0,0,1280,720);
    this.fighters=fighters;
    const reduced=this.reduce?.matches??false;
    const targetFrame=presentationFrame(fightFrame3D(...fighters),fighters,{...state,winner:battle.winner},reduced);
    const frame=this.cameraFrame=settleMatchFrame(this.cameraFrame,targetFrame,t,fighters,reduced);
    const motions=fighters.map((f,i)=>rosterFrame(f,t/60,fighters[1-i],{
      portraits:this.portraits,reduced,contact:this.reactions[i]}));
    const packsReady=motions.every(m=>m.rect&&!['still','portrait'].includes(m.clip));
    const status=this.canvas.dataset;
    const art=packsReady?'baked':matchFrameStatus(fighters.map(f=>f.id)).done?'still':'loading';
    if(status.fighterArt!==art)status.fighterArt=art;
    const fxBudget={quality:this.three?.quality??'low',reduced};
    if(fighters.some(f=>f.id===0)&&!reduced)void preloadStorm();
    const rear=fighters.map(f=>this.storm.rear(f,t,ground,fxBudget));
    let layer=null;
    const burst=this.shots.findLast(p=>p.type==='burst'&&p.age<
      (p.contact==='throw'?20:p.contact==='hit'&&p.move==='riftStorm'&&p.projectile!=null?14:8));
    const hit=burst&&{x:burst.x,y:burst.y,color:burst.color,target:burst.target,owner:burst.owner,kind:burst.contact,
      projectile:burst.projectile!=null,volumeImpact:burst.volumeImpact,move:burst.move,age:burst.age,
      energy:Math.max(0,1-burst.age/7)**2*(burst.heavy?1:burst.guard?.36:.55)};
    if(this.three){
      try{
        layer=this.three.render(fighters,motions,this.stage,t/60,ground,frame,hit,rear.some(Boolean)?rear:[]);
        const anchor=this.three.lastContact;
        if(layer&&burst&&anchor&&!burst.anchored)this.anchorImpact(burst,anchor);
        const mode=layer?'webgl3d':'canvas-fallback',reason=layer?'':(this.three.reason||'render-error');
        if(status.renderer!==mode)status.renderer=mode;
        if(status.rendererReason!==reason)status.rendererReason=reason;
      }catch{
        this.three.dispose?.();this.three=null;
        this.canvas.dataset.renderer='canvas-fallback';
        this.canvas.dataset.rendererReason='render-error';
      }
    }
    // A second simultaneous strike may not own the one 3D contact light.
    for(const p of this.shots)if(p.type==='burst'&&!p.anchored){
      const anchor=bakedImpactAnchor(p,fighters,motions,ground);
      if(anchor)this.anchorImpact(p,anchor);
    }
    const midpoint=(fighters[0].x+fighters[1].x)/2;
    const {tick,strength,direction}=this.jolt;
    const shift=state.shake?contactCamera(t-tick,strength,direction,reduced):[0,0];
    c.save();c.translate(...shift);
    const depth=depthForFrame(midpoint,frame,reduced);
    if(ready(bg)){
      if(layer){
        this.worldBackdrop??=cutStageBackdrop(bg,this.stage);
        if(this.worldBackdrop)drawStageBackdrop(c,this.worldBackdrop,depth);
        else drawDepthPlates(c,bg,null,depth);
      }else{
        if(!reduced&&!this.plates)this.plates=cutStage(bg,this.stage);
        drawDepthPlates(c,bg,reduced?null:this.plates,depth);
      }
      if(!reduced)drawStageLights(c,this.stage,depth,t,{floor:!layer});
    }
    c.fillStyle=gradient(c,0,20,0,610,'#09061735','#08061768');c.fillRect(-25,-25,1330,780);
    c.fillStyle=gradient(c,0,550,0,723,'#04041100','#050311a8');c.fillRect(-20,550,1320,196);
    // Soften busy rows of windows and railings behind the fighters. Leave
    // the skyline, floor artwork, foreground sprites and HUD untouched.
    const veil=c.createLinearGradient(0,102,0,566);
    const ink=stageInk[this.stage].shade;
    veil.addColorStop(0,ink+'00');veil.addColorStop(.46,ink+'72');
    veil.addColorStop(.77,ink+'90');veil.addColorStop(1,ink+'00');
    c.fillStyle=veil;c.fillRect(-25,102,1330,464);
    if(!reduced)this.atmosphere(c,depth);
    c.translate(frame.x,frame.y);c.scale(frame.scale,frame.scale);
    const raster=fighters.map(f=>!reduced&&this.storm.use(f,t,fxBudget));
    for(let i=0;i<fighters.length;i++)this.signature.observe(i,fighters[i],motions[i],t,ground,fxBudget,raster[i]);
    const rendered3D=!!layer;
    if(layer){
      const w=this.three.paddedWidth,h=this.three.paddedHeight;
      c.drawImage(layer,((1280-w)/2-frame.x)/frame.scale,((720-h)/2-frame.y)/frame.scale,w/frame.scale,h/frame.scale);
    }
    if(burst?.anchored&&hit){hit.x=burst.x;hit.y=burst.y;}
    if(!rendered3D){
      for(let i=0;i<fighters.length;i++)this.grounding.draw(c,this.stage,fighters[i],motions[i],ground,t,reduced);
      fighters.forEach((f,i)=>contactShadow(c,f,motions[i]));
      drawStormFloorBounce(c,hit,ground,reduced);
      const stormEnergy=stormLightEnergy(hit,reduced);
      for(const sample of rear)drawStormSample(c,sample); // it is hidden by the later real fighter pixels
      for(const i of (fighters[0].action?[1,0]:[0,1])){
        const f=fighters[i];
        if(this.trails[i].at(-1)?.stamp!==t){
          this.trails[i]=this.trails[i].filter(v=>v.stamp>t-7);
          if(!reduced&&f.pose==='dash'&&t%2===0)this.trails[i].push({...f,stamp:t});
        }
        for(const ghost of this.trails[i]){
          if(ghost.stamp===t)continue;
          c.save();c.globalAlpha=(7-t+ghost.stamp)*.045;c.translate(ghost.x,ground-ghost.y);c.scale(ghost.facing,1);
          drawRosterFrame(c,rosterFrame(ghost,ghost.stamp/60,fighters[1-i],{portraits:this.portraits,reduced}),ghost.alt);
          c.restore();
        }
        c.save();c.translate(f.x,ground-f.y);c.scale(f.facing,1);
        const grade=contactGrade(this.flinch[i],reduced);
        const lift=stormEnergy?stormEnergy*Math.max(0,1-Math.hypot(f.x-hit.x,ground-(f.y||0)-165-hit.y)/250)**2:0;
        if(grade||lift)c.filter='brightness('+((grade?.brightness??1)+.22*lift).toFixed(3)+
          ') saturate('+((grade?.saturation??1)+.35*lift).toFixed(3)+')';
        if(this.graphicsProfile==='low'||!this.lit[i].draw(c,motions[i],f,this.stage,hit,reduced))
          drawRosterFrame(c,motions[i],f.alt);
        c.restore();
      }
    }
    drawContactReturn(c,burst,this.stage,ground,reduced);
    // The same camera-space passes are used in WebGL and Canvas: charge touches
    // the caster, projectile travels in the world, and release persists in place.
    for(let i=0;i<fighters.length;i++){
      const f=fighters[i];
      c.save();c.translate(f.x,ground-f.y);c.scale(f.facing,1);
      if(!raster[i])drawSignatureFx(c,f,motions[i],t/60,fxBudget);
      c.restore();
    }
    for(const p of battle.projectiles){
      const y=ground-p.y-projectileLift;
      if(!this.storm.drawProjectile(c,p,t,y,fxBudget))drawSignatureProjectile(c,p,t,y,fxBudget);
    }
    this.signature.draw(c,fxBudget);
    this.storm.draw(c,t,fxBudget);
    this.drawEffects(c);
    // Beginner opponents advertise their decision before the actual active
    // frames. Keep the cue close to the body so it can't be confused with HUD.
    for(let i=0;i<fighters.length;i++){
      const warning=this.warnings[i],f=fighters[i];
      if(!warning)continue;
      const elapsed=t-warning.start;
      if(elapsed<0||elapsed>=warning.span||f.reaction)continue;
      const x=f.x,y=ground-(f.y||0)-357;
      const a=elapsed/warning.span;
      c.save();
      c.globalAlpha=.96;
      poly(c,[x-24,y-17,x+24,y-17,x+20,y+15,x-20,y+15],'#171521');
      text(c,'!',x,y-2,25,'#ffd371','center',0,true);
      c.fillStyle='#f9bd5d';c.fillRect(x-18,y+13,36*(1-a),2.5);
      c.restore();
    }
    c.restore();
    this.hud(c,battle,state);
    if(this.superFx&&this.superFx.age<23){
      const s=this.superFx,h=roster[s.fighterId];
      const side=s.owner?1:0,x=side?1238:42;
      c.save();c.globalAlpha=Math.min(1,(23-s.age)/7);
      c.fillStyle='#0c0b17e6';c.fillRect(side?1002:26,104,252,33);
      c.fillStyle=s.col;c.fillRect(side?1250:26,104,4,33);
      text(c,h.super.toUpperCase(),x,120,21,'#fff',side?'right':'left',2,true);
      c.restore();
    }
    const opening=openingCue(state.mode,state.frame);
    if(opening?.kind==='round'){
      this.splash(c,'ROUND '+state.round,'#fff',opening.alpha,state.mode==='arcade'?'ARCADE  '+(state.bout+1)+' / 3  ·  '+stages[this.stage].toUpperCase():stages[this.stage].toUpperCase());
    }else if(opening?.kind==='fight'){
      c.save();c.globalAlpha=opening.alpha;
      c.fillStyle='#080711e9';c.fillRect(594,108,92,30);
      text(c,'FIGHT!',640,123,25,'#ff7e42','center',2);c.restore();
    }
    if(state.finish>0&&state.finish<127){
      const label=battle.winner===2?'DRAW':battle.time===0?'TIME UP':'K.O.!';
      c.save();c.globalAlpha=Math.min(1,state.finish/5,(127-state.finish)/14);
      // Keep the fall and victory pose readable all the way to the next round.
      const result=state.finish>40&&Number.isInteger(battle.winner)&&battle.winner<2?
        roster[fighters[battle.winner].id].name.toUpperCase()+' WINS':label;
      c.fillStyle='#0d0b17e6';c.fillRect(525,146,230,40);
      text(c,result,640,165,31,'#ff8d50','center',2);c.restore();
    }
  }
  anchorImpact(burst,anchor){
    const dx=anchor.x-burst.x,dy=anchor.y-burst.y;
    burst.x=anchor.x;burst.y=anchor.y;burst.path=anchor.strike||burst.path;
    burst.anchored=true;burst.anchorSource=anchor.source||'contact';
    for(const spark of this.sparks)if(spark.shot===burst){spark.x+=dx;spark.y+=dy;}
  }
  drawEffects(c){
    const reduced=this.reduce?.matches??false;
    // Both sides of a trade get full contact art. At combo speed older
    // punches leave only their falling flecks rather than stacking bursts.
    let first=this.shots.length, budget=2;
    while(first>0&&budget>0){
      const p=this.shots[--first];
      if(p.type==='burst'&&!p.volumeImpact)budget--;
    }
    for(let i=0;i<this.shots.length;i++){
      const p=this.shots[i];
      if(p.type==='burst'){
        if(!reduced&&i<first)continue;
        if(p.volumeImpact&&!reduced)continue; // single authored impact, not a second glowing center
        if(isSignatureHit(p))drawSignatureContactCore(c,p,reduced);
        else drawImpact(c,p,reduced,drawVesperFinisher);
        continue;
      }
      if(!reduced&&p.age<p.life){
        const a=p.age/p.life;c.save();c.translate(p.x,p.y);
        const land=p.contact==='land', kick=p.contact==='dash'?-p.direction:0;
        if(stageInk[this.stage].wet){
          c.strokeStyle=stageInk[this.stage].sky;
          for(let j=0;j<3;j++){
            const u=Math.max(0,a-.1*j),r=(land?78:46)*Math.sqrt(u);
            if(!r)continue;
            c.lineWidth=j?1:1.8;c.globalAlpha=(1-u)**2*(land?.62:.35);
            c.beginPath();c.ellipse(kick*u*38,5,r,r*.143,0,.17+j,4.7+j);c.stroke();
          }
        }
        c.globalAlpha=(1-a)**2*(land?.36:.24);
        for(let j=0;j<5;j++){
          const f=(j-2)/2, dx=f*(15+a*(land?45:30))+kick*a*32;
          const rise=(.6+Math.abs(f)*.7)*Math.sin(a*2.3)*(land?19:13);
          ellipse(c,dx,-rise,11+j*1.8+a*10,3.5+a*7,p.color);
        }
        c.restore();
      }
    }
    if(!reduced&&this.sparks.length){
      c.save();
      for(const p of this.sparks)drawImpactParticle(c,p);
      c.restore();
    }
  }
  splash(c,label,color,opacity,sub){
    c.save();c.globalAlpha=opacity;c.translate(640,327);
    c.rotate(-.067);c.scale(1.2-.2*opacity,1.2-.2*opacity);
    const w=label.length>6?332:248;
    poly(c,[-w-103,72,-w+37,-50,w+89,-71,w-42,16,w+13,49,-w+19,66],'#080614eb');
    poly(c,[-w-79,86,w+28,51,w-75,68,-w,85],'#fb4f13');
    text(c,label,0,-14,133,color,'center',10);
    if(sub)text(c,sub,0,105,24,'#fff','center',6,true);
    c.restore();
  }
  hud(c,battle,state){
    if(!state.mobileHUD){c.fillStyle=gradient(c,0,0,0,156,'#05030dda','#0a091300');c.fillRect(0,0,1280,156);}
    const practice=state.mode==='training';
    for(let i=0;i<2;i++){
      const f=battle.fighters[i],id=f.id,theme=roster[id],a=i?'#49dbff':'#ff6523',b=i?'#3472fd':'#ffc12e';
      const align=i?'right':'left',inv=x=>i?1280-x:x;
      const tag=i?(state.mode==='versus'?'P2':'CPU'):'P1';
      if(!state.mobileHUD){
      c.save();if(i){c.translate(1280,0);c.scale(-1,1)}
      c.save();c.translate(2,2);c.scale(.86,.86);
      poly(c,[26,20,135,20,113,119,12,119],a);
      c.save();c.beginPath();c.moveTo(29,24);c.lineTo(130,24);c.lineTo(110,115);c.lineTo(17,115);c.clip();
      portrait(c,this.portraits,id,16,17,116,112,true);c.restore();c.restore();
      drawGauge(c,this.gauges[i],f.hp,this.clock,i,this.reduce?.matches);
      if(!practice)for(let j=0;j<2;j++){
        const l=538-j*30;
        poly(c,[l,101,l+25,101,l+18,113,l-7,113],state.wins[i]>j?'#fff5b1':'#080714bf');
      }
      poly(c,[24,667,354,667,343,697,15,697],'#080714e0');
      c.fillStyle='#4e445f';c.fillRect(103,675,235,13);
      c.fillStyle=f.meter>=100?gradient(c,101,0,331,0,'#fff','#ffc826'):gradient(c,101,0,332,0,a,b);c.fillRect(103,675,235*f.meter/100,13);
      for(let j=1;j<5;j++)c.fillStyle='#090d1b',c.fillRect(103+47*j,675,3,13);
      c.restore();
      text(c,tag,inv(145),36,22,a,align,4,true);
      text(c,theme.name.toUpperCase(),inv(tag==='CPU'?203:182),34,39,'#fff',align,5);
      text(c,f.meter>=100?'READY':'SUPER',inv(34),680,23,f.meter>=100?'#ffe078':'#fff',align);
      }
      const combo=this.combos[i];
      if(combo){
        c.save();c.globalAlpha=Math.min(1,(64-combo.age)/16);
        const str=combo.count>1?combo.count+' HITS':combo.armor?'ARMOR':'COUNTER';
        text(c,str,inv(39),154,combo.age<5?52:45,a,align,6);
        if(combo.counter&&combo.count>1)text(c,'COUNTER',inv(40),183,23,'white',align,4);
        c.restore();
      }
    }
    if(state.mobileHUD)return;
    poly(c,[587,20,693,20,678,81,640,101,602,81],'#0c0914ed');
    poly(c,[601,77,640,94,679,77,674,85,640,102,606,85],'#ff571a');
    text(c,practice?'∞':String(battle.time).padStart(2,'0'),640,48,practice?54:59,battle.time<=10?'#ff4638':'#fff','center',0,practice);
    if(practice&&!state.trainingDOM){
      text(c,'TRAINING    /    '+state.dummy.toUpperCase()+'    /    BEST '+state.best+'    /    DAMAGE '+this.trainingDamage,640,148,20,'#fff','center',5,true);
      if(state.training){
        const tr=state.training, phase=tr.hud===false?null:tr.timing, list=tr.hud===false?[]:(tr.history?.slice(0,4)||[]);
        const status=tr.mode==='recording'?(tr.countdown>0?'RECORD IN '+Math.ceil(tr.countdown/60):'RECORDING · '+tr.clipFrames+'f'):tr.mode==='loop'?'DUMMY LOOP · '+tr.clipFrames+'f':'';
        const timing=phase?.name?phase.name.toUpperCase()+'  ·  '+phase.phase.toUpperCase()+' '+phase.frame+'/'+phase.duration:'';
        if(status||timing||list.length){
          c.fillStyle='#080714d7';c.fillRect(23,166,304,54+list.length*22);
          if(timing)text(c,timing,33,181,17,'#fff','left',3,true);
          if(status)text(c,status,33,204,16,'#ffbf5c','left',3,true);
          for(let i=0;i<list.length;i++)text(c,(list[i].keys.join(' + ')||'NEUTRAL')+'  ·  '+list[i].frames+'f',33,225+22*i,16,'#b4ddff','left',3,true);
        }
      }
      const pieces=state.labels.map(label=>label.toUpperCase());
      c.font='700 23px Barlow, sans-serif';
      const widths=pieces.map(k=>c.measureText(k).width+16);
      let x=640-(widths.reduce((a,b)=>a+b,0)+4*22)/2;
      for(const [i,w] of widths.entries()){
        text(c,pieces[i],x+w/2,641,23,i<this.chain?'#7eff98':'white','center',6,true);
        if(i<4)text(c,'›',x+w+11,639,27,'#ff8a39','center',4,true);
        x+=w+22;
      }
    }else if(!practice&&state.frame>38){
      text(c,'ROUND '+state.round,640,137,22,'#fff','center',4);
    }
  }
}
