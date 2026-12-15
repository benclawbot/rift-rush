// Optional painted skins. The action sampler and the fight simulation own all
// timing/contacts. Each cutout reads the same pose, including on replay trails.
import {SPRITE_ATLASES} from './sprite-atlas.js';
import {prepareRelief, drawReliefPart} from './sprite-relief.js';
import {sampleScarf} from './scarf.js';
import {projectVolume} from './fighter-volume.js';

const HEAD=0, BODY=1, SLEEVE=2, ARM=3, FIST=4, PALM=5, THIGH=6, SHIN=7, BOOT=8;
const H=0, C=1, N=2, FE=3, FW=4, E=5, W=6, FK=7, FA=8, K=9, A=10;
const skins=[], loading=[];
let enabled=false;

export function setSpriteMode(value){enabled=value===true;}

export function registerSpriteAtlas(id,image,atlas=SPRITE_ATLASES[id]){
  const width=image?.naturalWidth??image?.width, height=image?.naturalHeight??image?.height;
  if(!Number.isInteger(id)||id<0||id>=4||image?.complete===false||!width||!height
    ||!Array.isArray(atlas?.rects)||atlas.rects.length!==9) return false;
  for(const r of atlas.rects) {
    if(!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite))return false;
    const [x,y,w,h]=r;
    if(x<0||y<0||w<=0||h<=0||x+w>width||y+h>height)return false;
  }
  // No half-rendered body if a download failed or a frame rectangle is invalid.
  prepareRelief(image,atlas.rects);
  skins[id]={id,image,rects:atlas.rects};
  return true;
}
async function loadAtlas(atlas,id) {
  if(skins[id])return true;
  if(!atlas?.src || typeof Image==='undefined')return false;
  try {
    const im=new Image();
    im.decoding='async';
    im.src=new URL(atlas.src,import.meta.url).href;
    await im.decode();
    return registerSpriteAtlas(id,im,atlas);
  } catch {return false;}
}
export function preloadSprites(){
  return Promise.all(SPRITE_ATLASES.map((atlas,id)=>loading[id]??=loadAtlas(atlas,id)));
}
if(typeof location!=='undefined' && new URLSearchParams(location.search).get('sprites')==='1'){
  setSpriteMode(true);
  preloadSprites();
}

// Per-character rigging, independent of atlas pixel resolution. Bones are
// [width in world units, start x/y, end x/y] with normalized attachment points.
// Rigid pieces are [width, height, pivot x/y, optional correction in radians].
// The torso extends past the belt, so crop it into a continuous curved pelvis.
const CUTS=[
  {
    head:[82,88,.51,.51], body:[122,.46,.21,.51,.74], cloth:[.467,.138,.157,.114],
    sleeve:[48,.5,.22,.5,.86], arm:[34,.49,.16,.52,.89], cuff:[.59,29],
    fist:[35,46,.43,.29,-.13], palm:[39,56,.5,.24],
    thigh:[61,.5,.18,.5,.86], shin:[44,.5,.16,.5,.88], boot:[65,43,.28],
  },{
    head:[66,64,.51,.61], body:[110,.44,.24,.53,.71],
    sleeve:[37,.47,.20,.56,.88], arm:[27,.54,.13,.55,.9], cuff:[.61,25],
    fist:[30,39,.4,.29,-.11], palm:[30,49,.48,.22],
    thigh:[48,.47,.18,.57,.84], shin:[38,.53,.15,.45,.91], boot:[58,36,.28],
  },{
    head:[54,66,.46,.62], body:[144,.48,.21,.50,.735],
    sleeve:[54,.56,.23,.42,.87], arm:[43,.57,.14,.56,.88], cuff:[.69,24],
    fist:[45,51,.36,.26,-.31], palm:[42,59,.47,.21],
    thigh:[69,.59,.18,.42,.84], shin:[52,.56,.16,.45,.89], boot:[69,50,.27],
  },{
    head:[69,76,.47,.54], body:[113,.48,.215,.51,.68], cloth:[.426,.068,.233,.11],
    sleeve:[41,.51,.22,.47,.86], arm:[33,.5,.13,.47,.9], cuff:[.62,26],
    fist:[32,42,.41,.27,-.1], palm:[35,51,.54,.23],
    thigh:[49,.45,.18,.51,.86], shin:[38,.49,.16,.42,.88], boot:[61,51,.235],
  }
];
const ease=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
function between(a,b,t){return a+(b-a)*t;}
const angle=(a,b)=>Math.atan2(a[0]-b[0],b[1]-a[1]);
function fitBone(g,skin,part,cut,start,end,volume,stage,far=false){
  const [width,ax,ay,bx,by]=cut;
  const w=width*volume.width;
  // Compress the axis, never the thickness, when limbs foreshorten.
  const h=Math.max(w*.36,Math.hypot(end[0]-start[0],end[1]-start[1]))/(by-ay);
  const x=-ax*w,y=-ay*h;
  g.save();
  g.translate(...start);
  g.rotate(angle(start,end));
  g.transform(1,0,(ax-bx)*w/((by-ay)*h)+(part===BODY?volume.shear:0),1,0,0);
  if(part===BODY){
    g.beginPath();
    const vest=skin.id===1;
    const top=skin.id===0? .105:skin.id===2? .092:.06;
    const turn=volume.turn || 0;
    // Trace fabric, not a straight line across both thigh textures. A rounded
    // edge follows the hip turn so the near leg can pull out from the hem.
    g.moveTo(x,y+top*h);
    g.quadraticCurveTo(x+.26*w,y+h*top*.67,x+.48*w,y+.7*top*h);
    g.quadraticCurveTo(x+.73*w,y+h*top*.73,x+w,y+top*h);
    g.lineTo(x+w,y+h*(.67+.016*turn));
    g.quadraticCurveTo(x+w*.85,y+h*.784,x+w*.59,y+h*(.806-.016*turn));
    g.quadraticCurveTo(x+w*.29,y+h*.784,x,y+h*.637);
    if(vest){
      g.lineTo(x+w*.269,y+h*.469);
      g.quadraticCurveTo(x+w*.14,y+h*.396,x+w*.104,y+h*.28);
      g.quadraticCurveTo(x+w*.076,y+h*.205,x+w*.073,y+h*.165);
    } else if(skin.id===2){
      // Onyx’s painted torso contains a partial arm. Mask that area into the
      // vest funnel so the rotating skin piece remains the only deltoid.
      g.lineTo(x+w*.073,y+h*.481);
      g.quadraticCurveTo(x+w*.255,y+h*.414,x+w*.238,y+h*.299);
      g.quadraticCurveTo(x+w*.204,y+h*.191,x+w*.102,y+h*.178);
    }
    g.closePath();
    g.clip();
  } else {
    // Hide the hard crop at garment cuffs. The adjacent piece overlaps here,
    // so the stitched silhouette survives full elbow and knee bends.
    g.beginPath();
    const r=Math.min(w*(part===ARM?.56:.46),h*.40);
    g.moveTo(x,y+r);
    g.quadraticCurveTo(x+w*ax,y-r,x+w,y+r);
    g.lineTo(x+w,y+h-r);
    g.quadraticCurveTo(x+w*bx,y+h+r,x,y+h-r);
    g.closePath();
    g.clip();
  }
  if(part===ARM)forearm(g,skin,w,h,x,y,cut,stage,far);
  else drawReliefPart(g,skin.image,skin.rects[part],x,y,w,h,part,stage,far,part===BODY?volume.turn:0);
  g.restore();
}
// Distal straps are cloth wrapped around the wrist, not elastic decals. Keep
// the same cuff length while the naked forearm takes the pose foreshortening.
// At tight bends preserve the elbow cap over making tiny segments invert.
export function cuffSplit(h,pivot,split,cuff){
  const start=h*split;
  const boundary=Math.max(.38*h,pivot*h-Math.min(.36*h,cuff));
  return [start,between(start,boundary,ease((h-48)/38))];
}
function forearm(g,skin,w,h,x,y,cut,stage,far){
  const [split,cuff]=CUTS[skin.id].cuff;
  const [source,target]=cuffSplit(h,cut[4],split,cuff);
  const draw=(from,to,edge)=>{
    const scale=(to[1]-to[0])/(from[1]-from[0]);
    const offset=to[0]-from[0]*scale;
    g.save();
    g.beginPath();
    const a=y+to[0]-(edge?1:0),b=y+to[1]+1;
    g.moveTo(x,a);g.lineTo(x+w,a);g.lineTo(x+w,b);g.lineTo(x,b);
    g.closePath();g.clip();
    drawReliefPart(g,skin.image,skin.rects[ARM],x,y+offset,w,h*scale,ARM,stage,far);
    g.restore();
  };
  if(Math.abs(source-target)<1)drawReliefPart(g,skin.image,skin.rects[ARM],x,y,w,h,ARM,stage,far);
  else {
    draw([0,source],[0,target],false);
    draw([source,h],[target,h],true);
  }
}
function rigid(g,skin,part,cut,anchor,rotation,volume,stage,far=false){
  const [width,h,px,py,correction=0]=cut;
  const w=width*volume.width;
  g.save();
  g.translate(...anchor);
  g.rotate(rotation+correction);
  if(part===HEAD)g.transform(1,0,volume.shear,1,0,0);
  drawReliefPart(g,skin.image,skin.rects[part],-px*w,part===BOOT?17-h:-py*h,w,h,part,stage,far);
  g.restore();
}
function leg(g,skin,cuts,hip,knee,ankle,tilt,volume,stage,far){
  fitBone(g,skin,SHIN,cuts.shin,knee,ankle,volume,stage,far);
  fitBone(g,skin,THIGH,cuts.thigh,hip,knee,volume,stage,far);
  rigid(g,skin,BOOT,cuts.boot,ankle,tilt,volume,stage,far);
}
function arm(g,skin,cuts,shoulder,elbow,wrist,volume,stage,far,open){
  fitBone(g,skin,SLEEVE,cuts.sleeve,shoulder,elbow,volume,stage,far);
  fitBone(g,skin,ARM,cuts.arm,elbow,wrist,volume,stage,far);
  rigid(g,skin,open?PALM:FIST,open?cuts.palm:cuts.fist,wrist,angle(elbow,wrist),volume,stage,far);
}

// The ponytail is a separate animated layer sampled from the loose hair
// behind the ear. Its tie stays pinned to the head even on a knockdown.
function hair(g,skin,joint,tilt,f,time,t){
  const [x,y,w,h]=skin.rects[HEAD];
  const speed=Math.max(-.26,Math.min(.32,(f.vx||0)*(f.facing||1)/41));
  g.save();
  g.translate(...joint);
  g.rotate(tilt);
  g.translate(-12,-24);
  g.rotate(.36+speed+.08*Math.sin(time*5.4)+(f.pose==='down'?-1.17*t:0));
  g.scale(.295,.36);
  g.translate(-w*.36,-h*.12);
  g.beginPath();
  g.moveTo(0,0);g.lineTo(w*.41,0);g.lineTo(w*.41,h*.18);
  g.quadraticCurveTo(w*.25,h*.43,w*.30,h*.62);
  g.lineTo(w*.31,h*.85);g.lineTo(0,h*.99);g.closePath();
  g.clip();
  g.drawImage(skin.image,x,y,w,h,0,0,w,h);
  g.restore();
}

// Wrap a real swatch of each painted collar around the existing two scarf
// chains. Texture travels with the cloth; no frame export or canvas readback.
function scarf(g,skin,cloth,f,t,time,j,tilt){
  const [sx,sy,sw,sh]=skin.rects[BODY];
  const [u,v,uw,vh]=cloth;
  const [front,back]=sampleScarf(skin.id,f,t,time);
  const theta=angle(j[C],j[H]), cos=Math.cos(theta), sin=Math.sin(theta);
  const cx=j[C][0]+cos*7+sin*18, cy=j[C][1]+sin*7-cos*18;
  const rootX=between(cx,j[N][0]-Math.cos(tilt)*14,.31);
  const rootY=between(cy,j[N][1]+Math.cos(tilt)*15,.40);
  g.save();
  g.translate(rootX,rootY);
  for(const source of [back,front]){
    const n=source.length-1;
    const tension=ease((-source[n].x-116)/70), rear=source===back;
    const drawLength=between(.79,.975,tension);
    // Let the material hang when there's slack, rather than reading as a rigid
    // flag. Keep the sampler's continuous wave and spread the two ribbon tips.
    const floor=-(f.y||0)-rootY;
    const chain=source.map((p,i)=>{
      const u=i/n, width=between(.98,.64,u*u);
      const dip=(rear?24:32)*(1-tension)*u*u;
      const limit=floor-Math.abs(p.ny*width)*.56;
      const d=limit-p.y-dip;
      // Approach the floor with continuous slope and rest just above it.
      const y=limit-(d<=-8 ? 0 : d<8 ? (d+8)**2/32 : d);
      return {x:p.x*drawLength,y,nx:p.nx*width,ny:p.ny*width};
    });
    const point=(i,s)=>g.lineTo(chain[i].x+s*chain[i].nx,chain[i].y+s*chain[i].ny);
    g.save();
    g.beginPath();
    for(let i=0;i<=n;i++)point(i,-1);
    point(n-1,-.11); point(n,.46);
    for(let i=n;i>=0;i--)point(i,1);
    g.closePath();
    g.fillStyle=skin.id===0?(rear?'#482719':'#612f1c'):(rear?'#172a33':'#183943');
    g.fill();g.clip();
    const stride=sw*uw/n;
    g.globalAlpha*=rear?.83:.96;
    for(let i=0;i<n;i+=2){
      const a=chain[i], b=chain[Math.min(i+2,n)];
      g.save();
      const wx=(a.nx+b.nx)*.5, wy=(a.ny+b.ny)*.5;
      g.transform(b.x-a.x,b.y-a.y,wx,wy,a.x,a.y);
      const end=i===n-2;
      g.drawImage(skin.image,sx+sw*u+i*stride,sy+sh*v,stride*(end?2:2.26),sh*vh,-.06,-1.2,1.14,2.4);
      g.restore();
    }
    g.beginPath();
    for(let i=1;i<n;i++)point(i,-.78);
    g.strokeStyle=skin.id===0?'#ffd1a654':'#98e7df59';g.lineWidth=1.2;g.stroke();
    g.restore();
  }
  g.restore();
}

export function drawSpriteFighter(g,f,id,dims,joints,time,t,footTilt,backTilt,stage,tilt){
  const skin=skins[id];
  if(!enabled||!skin)return false;
  const v=projectVolume(f,joints,dims,time,t), j=v.j, cuts=CUTS[id];
  const open=f.pose==='throw'||f.pose==='hurt'||f.pose==='down'||
    (id===0 && (f.pose==='special'||f.pose==='super'));
  g.imageSmoothingEnabled=true;
  g.imageSmoothingQuality='high';
  if(id===1)hair(g,skin,j[N],tilt,f,time,t);
  if(cuts.cloth)scarf(g,skin,cuts.cloth,f,t,time,j,tilt);
  leg(g,skin,cuts,v.farHip,j[FK],j[FA],backTilt,v.farLeg,stage,true);
  arm(g,skin,cuts,v.farShoulder,j[FE],j[FW],v.farArm,stage,true,open);
  leg(g,skin,cuts,v.nearHip,j[K],j[A],footTilt,v.nearLeg,stage,false);
  fitBone(g,skin,BODY,cuts.body,j[C],j[H],v.torso,stage);
  rigid(g,skin,HEAD,cuts.head,j[N],tilt,v.head,stage);
  arm(g,skin,cuts,v.nearShoulder,j[E],j[W],v.nearArm,stage,false,open);
  return true;
}
