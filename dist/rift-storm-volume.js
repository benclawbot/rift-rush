// Kai's Rift Storm uses one pre-rendered fire sheet for both Canvas and WebGL.
// Gameplay never reads this class: projectile collision remains Combat-owned.
const ASSET=new URL('./assets/fx/rift-storm/fire.json',import.meta.url);
const MAX_AGE=38, MAX_PROJECTILES=8;
let sprites=null,pending=null,loadStatus='unavailable';
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
export const stormAssetStatus=()=>loadStatus;
export function validateFireAtlas(meta,images){
  const bounds=q=>images[q.a];
  return Array.isArray(images)&&images.length>0&&images.length<=6&&
    Array.isArray(meta?.rects)&&meta.rects.length>=20&&meta.rects.length<=48&&
    Number.isFinite(meta.scale)&&meta.scale>0&&meta.scale<=4&&
    images.every(image=>image.naturalWidth>0&&image.naturalHeight>0&&image.naturalWidth<=2048&&image.naturalHeight<=2048)&&
    meta.rects.every(q=>q&&Number.isInteger(q.a)&&bounds(q)&&[q.x,q.y,q.w,q.h,q.px,q.py].every(Number.isFinite)&&
      q.x>=0&&q.y>=0&&q.w>0&&q.h>0&&q.x+q.w<=bounds(q).naturalWidth&&q.y+q.h<=bounds(q).naturalHeight);
}
export function preloadStorm(){
  if(typeof Image==='undefined')return Promise.resolve(null);
  return pending??=(async()=>{
    loadStatus='loading';
    const ctl=new AbortController();
    let timeout;
    const expired=new Promise((_,reject)=>{timeout=setTimeout(()=>{ctl.abort();reject(Error('Rift Storm atlas timed out'));},5000);});
    try{
      const meta=await Promise.race([expired,fetch(ASSET,{signal:ctl.signal}).then(r=>{
        if(!r.ok)throw Error('Rift Storm atlas missing');return r.json();
      })]);
      if(!Array.isArray(meta.atlases)||!meta.atlases.length||meta.atlases.length>6||
        !meta.atlases.every(name=>/^[a-z0-9_-]+\.webp$/i.test(name)))throw Error('Invalid fire sheet list');
      const images=await Promise.race([expired,Promise.all(meta.atlases.map(async name=>{
        const image=new Image();image.decoding='async';image.src=new URL(name,ASSET).href;await image.decode();return image;
      }))]);
      if(!validateFireAtlas(meta,images))throw Error('Invalid fire cells');
      sprites={...meta,images};loadStatus='ready';return sprites;
    }catch{loadStatus='unavailable';return null;}
    finally{clearTimeout(timeout);ctl.abort();}
  })();
}
function pick(book,clip,u,x,y,facing,opacity,quality='high',size=1){
  const lo=clip==='windup'?0:clip==='impact'?.26:clip==='projectile'?.13:.62;
  const hi=clip==='windup'?.35:clip==='impact'?.70:clip==='projectile'?.44:1;
  const n=book.rects.length;
  let index=Math.floor(clamp(lo+(hi-lo)*u,0,.9999)*n);
  if(quality==='low'&&index%2&&index<n-1)index--;
  const rect=book.rects[index];
  return {image:book.images[rect.a],rect,scale:book.scale/size,x,y,
    facing:facing<0?-1:1,opacity,clip,index};
}
export function drawStormSample(c,sample){
  if(!sample?.rect||sample.opacity<=0)return false;
  const {image,rect:q,x,y,facing,scale,opacity}=sample;
  c.save();c.globalAlpha*=opacity;
  c.translate(x,y);c.scale(facing,1);
  if(Number.isFinite(sample.angle))c.rotate(sample.angle);
  c.drawImage(image,q.x,q.y,q.w,q.h,-q.px/scale,-q.py/scale,q.w/scale,q.h/scale);
  c.restore();return true;
}

const isStorm=f=>f?.id===0&&f.action?.name==='riftStorm';
export class RiftStormVolume {
  constructor({book=()=>sprites}={}){
    this.book=book;this.casts=new WeakMap();this.projectiles=new Map();this.impacts=[];
  }
  cast(f,tick,{reduced=false}={}){
    if(!isStorm(f))return null;
    const a=f.action;
    let entry=this.casts.get(a);
    if(entry)return entry;
    const book=reduced?null:this.book();
    entry={book,tick,firstFrame:a.frame};
    this.casts.set(a,entry);
    return entry;
  }
  use(f,tick,options){return Boolean(this.cast(f,tick,options)?.book);}
  rear(f,tick,ground,{quality='medium',reduced=false}={}){
    const state=this.cast(f,tick,{reduced});
    if(reduced||!state?.book)return null;
    const a=f.action, key=a.move.projectile;
    if(!Number.isFinite(key)||a.frame>=key)return null;
    // Slow anticipation real-time movement during the opening hitstop, then
    // ramp the atlas on authored startup. Never advances the projectile.
    const charge=clamp(.23*(tick-state.tick+state.firstFrame)/11);
    const u=clamp(.78*a.frame/Math.max(1,key-1)+Math.min(.22,charge));
    const opacity=clamp(.24+u*.83,0,.95);
    const facing=a.facing??f.facing;
    return pick(state.book,'windup',u,f.x-(facing<0?-1:1)*15,ground-(f.y||0)-7,
      facing,opacity,quality);
  }
  projectile(e,f,tick,{reduced=false}={}){
    if(e.type!=='projectile'||e.move!=='riftStorm'||!Number.isInteger(e.id))return false;
    const state=this.cast(f,tick,{reduced});
    if(reduced||!state?.book)return false;
    if(this.projectiles.size>=MAX_PROJECTILES)this.projectiles.delete(this.projectiles.keys().next().value);
    this.projectiles.set(e.id,{book:state.book,tick});
    return true;
  }
  contact(e,x,y,tick,{reduced=false}={}){
    if((e.contact??e.type)!=='hit'||e.move!=='riftStorm')return false;
    const record=this.projectiles.get(e.projectile);
    if(!record)return false;
    this.projectiles.delete(e.projectile);
    if(reduced)return false;
    if(this.impacts.length===2)this.impacts.shift();
    this.impacts.push({book:record.book,x,y,start:tick,facing:e.direction??e.facing??1,projectile:e.projectile});
    return true;
  }
  advance(tick){
    let cursor=0;
    for(const p of this.impacts)if(tick-p.start<MAX_AGE)this.impacts[cursor++]=p;
    this.impacts.length=cursor;
    for(const [id,record] of this.projectiles)if(tick-record.tick>130)this.projectiles.delete(id);
  }
  drawProjectile(c,p,tick,y,{quality='medium',reduced=false}={}){
    if(reduced||!p.super||p.fighterId!==0)return false;
    const record=this.projectiles.get(p.id);
    if(!record)return false;
    const age=Math.max(0,tick-record.tick),facing=p.facing<0?-1:1;
    // Rotate the wispy rising tail backward so the lower, warmer core leads.
    // At 39% scale the travelling plume is clearly smaller than the blast.
    if(quality!=='low'){
      const trail=pick(record.book,'smoke',.27+.25*Math.sin(age*.23),
        p.x-20*facing,y+2,facing,.37,quality,.37);
      trail.angle=-Math.PI/2;drawStormSample(c,trail);
    }
    const core=pick(record.book,'projectile',.48+.47*Math.sin(age*.38),
      p.x+28*facing,y,facing,.79,quality,.39);
    core.angle=-Math.PI/2;
    return drawStormSample(c,core);
  }
  draw(c,tick,{quality='medium',reduced=false}={}){
    if(reduced)return 0;
    let layers=0;
    for(const p of this.impacts){
      const age=tick-p.start;
      if(age>=0&&age<16){
        const u=age/16,fade=clamp(1-(u-.35)*1.48);
        layers+=Number(drawStormSample(c,pick(p.book,'impact',u,p.x,p.y+84,p.facing,fade,quality,.91)));
      }
      if(age>=9&&age<MAX_AGE){
        const u=(age-9)/(MAX_AGE-9),opacity=(1-u)**.87*.78*clamp((age-8)/4);
        layers+=Number(drawStormSample(c,pick(p.book,'smoke',u,
          p.x+10*p.facing*u,p.y+84-18*u,p.facing,opacity,quality,.91)));
      }
    }
    return layers;
  }
}

// Uses the very same cell and pivot as Canvas. Keeping both fighters in front
// of this transparent world sprite gives exact baked alpha occlusion and
// respects the stage depth buffer without a renderer copy or stencil pass.
const sources=new WeakMap();
export function makeStormRearSprite(T){
  const material=new T.SpriteMaterial({transparent:true,depthTest:true,depthWrite:false,alphaTest:.012,toneMapped:false,fog:false});
  const root=new T.Sprite(material);root.name='Rift Storm / behind fighters';root.frustumCulled=false;root.visible=false;
  const maps=new Map();
  return {root,
    update(sample,ground){
      root.visible=Boolean(sample?.rect&&sample.opacity>0);
      if(!root.visible)return;
      const {image,rect:q,x,y,facing,scale,opacity}=sample,left=facing<0;
      let map=maps.get(image);
      if(!map){
        map=new T.Texture(image);
        if(sources.has(image))map.source=sources.get(image);
        else sources.set(image,map.source);
        map.colorSpace=T.SRGBColorSpace;
        map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true;
        maps.set(image,map);
      }
      if(!material.map)material.needsUpdate=true;material.map=map;
      material.opacity=opacity;
      map.repeat.set((left?-q.w:q.w)/image.naturalWidth,q.h/image.naturalHeight);
      map.offset.set((q.x+(left?q.w:0))/image.naturalWidth,1-(q.y+q.h)/image.naturalHeight);
      root.center.set(left?1-q.px/q.w:q.px/q.w,1-q.py/q.h);
      root.position.set(x,ground-y,-26);
      root.scale.set(q.w/scale,q.h/scale,1);
      root.userData.clip=sample.clip;root.userData.frame=sample.index;
    },
    dispose(){for(const map of maps.values())map.dispose();maps.clear();material.dispose();}
  };
}
