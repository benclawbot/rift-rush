// Whole, finished images. No bones, runtime joint animation, skinning or pose solving.
// The combat clock chooses the sample; both renderers use the exact same pixels.
const manifestURL=new URL('./assets/vesper-baked/vesper.json',import.meta.url);
export const useBakedVesper=(search=globalThis.location?.search||'')=>
  new URLSearchParams(search).get('art')==='vesper-baked';
let request=null,book=null,still=null,status='loading';
export const bakedStatus=()=>status;

async function decode(name){
  const image=new Image();
  image.decoding='async';image.src=new URL(name,manifestURL).href;
  await image.decode();return image;
}
export function validateAtlas(data,images){
  const {clips,scale}=data;
  if(!(scale>0&&Number.isFinite(scale))||!['idle','kick','throwTaken'].every(k=>clips?.[k]?.length))return false;
  return Object.values(clips).every(frames=>Array.isArray(frames)&&frames.length&&frames.every(rect=>{
    const {a,x,y,w,h,px,py}=rect,im=images[a];
    return im&&[x,y,w,h,px,py].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&
      x+w<=im.naturalWidth&&y+h<=im.naturalHeight;
  }));
}
export function preloadBakedVesper(){
  return request??=(async()=>{
    // Show a complete, static stance during the sheet download or if any sheet fails.
    const fallback=decode('fallback.webp').then(im=>{
      const w=im.naturalWidth,h=im.naturalHeight;
      still={scale:2,images:[im],clips:{idle:[{a:0,x:0,y:0,w,h,px:w*140/345,py:h-4}]}};
    }).catch(async()=>{
      // If the entire opt-in pack is absent, leave a conspicuous roster
      // portrait instead of an invisible opponent or a silent switch to a rig.
      const im=await decode('../portraits.webp');
      const w=im.naturalWidth/2;
      still={scale:w/215,images:[im],clips:{idle:[{a:0,x:w,y:0,w,h:w,px:w*.5,py:w}]}};
    }).catch(()=>{});
    const controller=new AbortController();
    let timer;
    const expiry=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Atlas timeout'));},15000);});
    try{
      const data=await Promise.race([expiry,fetch(manifestURL,{signal:controller.signal}).then(r=>{
        if(!r.ok)throw Error('Atlas manifest unavailable');
        return r.json();
      })]);
      const images=await Promise.race([expiry,Promise.all(data.atlases.map(decode))]);
      if(!validateAtlas(data,images))throw Error('Bad frame bounds');
      book={...data,images};status='baked';return true;
    }catch{
      await Promise.race([fallback,expiry]).catch(()=>{});
      status='unavailable';return false;
    }finally{clearTimeout(timer);}
  })();
}

function strikeIndex(a,peak,last){
  const frame=a.frame,beats=a.move?.strikes||[];
  const first=beats[0]?.frame??peak,final=beats.at(-1)?.frame??peak;
  if(frame<=first)return peak*frame/Math.max(1,first);
  if(frame>=final)return peak+(last-peak)*(frame-final)/Math.max(1,(a.move?.duration??last+1)-1-final);
  // Retract to the chamber between multi-hit contacts, then extend on the next strike.
  const next=beats.findIndex(b=>b.frame>frame),prev=beats[next-1]?.frame??first;
  return peak-4*Math.sin(Math.PI*(frame-prev)/Math.max(1,beats[next].frame-prev));
}
const closeKicks=new WeakMap();
export function bakedIndex(f,time,clips,rival){
  const pose=f.pose||'idle',a=f.action,age=f.poseFrames||0;
  const choose=(clip,value)=>({clip,index:Math.max(0,Math.min(clips[clip].length-1,Math.round(value)))});
  if(pose==='down'&&clips.throwTaken){
    const r=f.reaction;
    // The throw lasts 22 ticks in flight. Landing resets remaining to 18;
    // combat hitstop does not advance either clock. A KO stays on the floor.
    if(f.hp===0||!r)return choose('throwTaken',Math.min(29,Math.floor((f.t||0)*39)));
    if(!f.grounded)return choose('throwTaken',28-r.remaining);
    if(r.remaining<=18)return choose('throwTaken',40-r.remaining);
    return choose('throwTaken',22+(28-r.remaining)*.6);
  }
  if(a?.name==='kick'&&clips.closeKick&&rival){
    // Pick a complete alternate action before the first different cell,
    // then hold it even if knockback changes the separation.
    if(a.frame<6||!closeKicks.has(a))closeKicks.set(a,Math.abs(rival.x-f.x)<167);
    if(closeKicks.get(a))return choose('closeKick',a.frame);
  }
  if(a&&clips[a.name])return choose(a.name,a.frame);
  if(a&&clips.kick){
    const hand=['punch','heavy','throw','uppercut','airPunch','airHeavy'].includes(a.name);
    const clip=hand&&clips.punch?'punch':'kick';
    return choose(clip,strikeIndex(a,clip==='kick'?9:7,clips[clip].length-1));
  }
  if((pose==='walk'||pose==='dash')&&clips.walk){
    const step=Math.floor(age*Math.abs(f.vx||7.2)*clips.walk.length/60)%clips.walk.length;
    return choose('walk',f.vx*f.facing<0?clips.walk.length-1-step:step);
  }
  if(clips[pose]&&pose!=='idle'){
    const phase=['jump','hurt','kick'].includes(pose)?(f.t||0):Math.min(1,age/6);
    return choose(pose,phase*(clips[pose].length-1));
  }
  if(pose==='hurt'&&clips.throwTaken)return choose('throwTaken',Math.sin(Math.PI*(f.t||0))*3);
  if(pose==='jump'&&clips.kick)return choose('kick',Math.sin(Math.PI*(f.t||0))*5);
  return choose('idle',Math.floor(time*14)%clips.idle.length);
}

export function bakedFrame(f,time,rival,atlas=book||still){
  if(!atlas)return {baked:true};
  const {clip,index}=bakedIndex(f,time,atlas.clips,rival),rect=atlas.clips[clip][index];
  return {baked:true,clip,index,rect,image:atlas.images[rect.a],scale:atlas.scale,
    blockTip:clip==='kick'||clip==='closeKick'?atlas.clips[clip][9]?.tip:null};
}
// A pre-authored boot marker is read-only. A guarding opponent lowers one
// glove into its path using their existing arm pose, not a new Vesper rig.
export function bakedGuardMark(attacker,defender,cell){
  if(!cell?.blockTip||attacker.action?.name!=='kick'||defender.pose!=='guard'||
    !defender.grounded||attacker.facing===defender.facing)return;
  const age=attacker.action.frame;
  if(age<=4||age>=17)return;
  const [tx,ty]=cell.blockTip;
  const local=(attacker.x+tx*attacker.facing-defender.x)*defender.facing;
  if(local < -36||local>112)return;
  const u=Math.min(1,(age-4)/5,(17-age)/7);
  return {x:Math.min(85,Math.max(24,local+4)),y:Math.min(241,Math.max(188,ty+19)),weight:u*u*(3-2*u)};
}
// Caller supplies the identical world translation and facing used by drawFighter.
export function drawBakedFrame(c,sample,alt=false){
  const {rect,image,scale}=sample;
  if(!rect)return;
  const {x,y,w,h,px,py}=rect;
  c.save();
  if(alt)c.filter='hue-rotate(-110deg)';
  c.drawImage(image,x,y,w,h,-px/scale,-py/scale,w/scale,h/scale);
  c.restore();
}
export function drawBakedMenu(c,time){
  const frame=bakedFrame({pose:'idle'},time),{width,height}=c.canvas;
  if(!frame.rect)return false;
  const scale=Math.min(width/330,height/425);
  c.clearRect(0,0,width,height);
  c.save();c.translate(width*.5,height*.955);c.scale(scale,scale);
  drawBakedFrame(c,frame);c.restore();
  return true;
}
export function contactFeet(sample){
  // Authored sole markers drive only the existing stage contact shadows.
  const [near,far]=sample.rect?.feet||[[44,0,31],[-57,0,-27]];
  // The stage API expects the ankle 17 units above the sole.
  const ankle=([x,y,z])=>[x,y+17,z];
  return {j:{10:ankle(near),8:ankle(far)}};
}

const sources=new WeakMap();
export function makeBakedVesper(T,alt=false){
  const material=new T.SpriteMaterial({transparent:true,alphaTest:.025,depthWrite:false,toneMapped:false,fog:false});
  if(alt){
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb=diffuseColor.gbr;');
    };
  }
  const root=new T.Sprite(material),maps=new Map();
  root.name='Vesper / baked frames';root.frustumCulled=false;
  root.visible=false;
  return {root,isBaked:true,
    update(sample,time,f){
      const {rect,image,scale}=sample;
      root.visible=!!rect;
      if(!rect)return;
      let map=maps.get(image);
      if(!map){
        map=new T.Texture(image);
        // Share the underlying texture between mirror players; each owns its UVs.
        if(sources.has(image))map.source=sources.get(image);
        else sources.set(image,map.source);
        map.colorSpace=T.SRGBColorSpace;
        map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.magFilter=T.LinearFilter;
        map.needsUpdate=true;maps.set(image,map);
      }
      if(!material.map)material.needsUpdate=true;
      material.map=map;
      const {x,y,w,h,px,py}=rect,left=f.facing<0;
      map.repeat.set((left?-w:w)/image.naturalWidth,h/image.naturalHeight);
      map.offset.set((x+(left?w:0))/image.naturalWidth,1-(y+h)/image.naturalHeight);
      root.center.set(left?1-px/w:px/w,1-py/h);
      root.scale.set(w/scale,h/scale,1);
      root.userData.clip=sample.clip;root.userData.frame=sample.index;
    },
    dispose(){for(const map of maps.values())map.dispose();maps.clear();material.dispose();}
  };
}
