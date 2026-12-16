// Browser runtime: selects, mirrors and draws WHOLE frame images; no rigs
// or interpolation of body parts. The renderer does not advance the fight.
import {roster} from './catalog.js';
import {stageInk} from './fighter-light.js';
const slugs=['kai','vesper','onyx','rei'],states=new Map(),stills=new Map();
const sources=new WeakMap();
const pack=(id)=>new URL('./assets/roster-baked/'+slugs[id]+'/fighter.json',import.meta.url);
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const unit=x=>clamp(Number(x)||0,0,1);
const wrap=(x,n)=>((x%n)+n)%n;
const decode=async(url)=>{
  const img=new Image();
  img.decoding='async';img.src=String(url);await img.decode();return img;
};
const asArray=v=>Array.isArray(v)&&v.length>0;
const localName=v=>typeof v==='string'&&/^[A-Za-z0-9_-]+\.webp$/.test(v);
const standard=['idle','walk','walkBack','dash','dashBack','crouch','guard','lowguard','jump','hurt','airHurt',
  'down','throwTaken','win','punch','kick','heavy','sweep','uppercut','airPunch','airKick','airHeavy','throw'];
const signature=[['riftBurst','riftStorm'],['afterimage','neonCyclone'],['faultLine','faultBreaker'],['mirageStep','phantomRush']];
export function validateCoverage(id,data){
  return !!signature[id]&&[...standard,...signature[id]].every(name=>asArray(data?.clips?.[name]));
}
export function validateFrames(data,images) {
  if(!(data?.scale>0&&Number.isFinite(data.scale))||!asArray(data?.atlases)||
    data.atlases.length!==images.length||!data.atlases.every(localName)||
    !asArray(data.clips?.idle))return false;
  return Object.entries(data.clips).every(([name,frames])=>{
    const ticks=data.ticks?.[name];
    if(ticks&&(!Array.isArray(ticks)||ticks.length!==frames?.length||ticks.some((n,i)=>!Number.isFinite(n)||i>0&&n<ticks[i-1])))return false;
    return asArray(frames)&&frames.every(rect=>{
      const {a,x,y,w,h,px,py}=rect,im=images[a];
      return im&&[x,y,w,h,px,py].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=im.naturalWidth&&y+h<=im.naturalHeight;
    });
  });
}
export function matchFrameStatus(ids){
  let loaded=0,total=0,failed=0,ready=0;
  const pair=[...new Set(ids)];
  for(const id of pair){
    const state=states.get(id);
    loaded+=state?.loaded||0;total+=state?.total||1;
    failed+=Number(state?.status==='unavailable');ready+=Number(state?.status==='ready');
  }
  return {loaded,total,failed,ready,done:failed+ready===pair.length};
}
export function loadRosterStill(id,settings){
  const data=settings??{src:'fallback.webp'};
  if(!slugs[id]||!localName(data.src))return Promise.resolve(null);
  if(!stills.has(id))stills.set(id,decode(new URL(data.src,pack(id))).catch(()=>null));
  return stills.get(id).then(image=>{
    if(!image)return null;
    const w=image.naturalWidth,h=image.naturalHeight;
    const scale=data.scale??(id===1?2:h/320);
    const px=data.px??(id===1?w*140/345:w*.5),py=data.py??h-4;
    return {image,scale,rect:{x:0,y:0,w,h,px,py,feet:data.feet}};
  });
}
function loadRosterFrames(id){
  if(states.has(id))return states.get(id).promise;
  const state={status:'loading',loaded:0,total:1,data:null,still:null};
  states.set(id,state);
  state.promise=(async()=>{
    const ctl=new AbortController();
    state.abort=()=>ctl.abort();
    let expiry,settings;
    const deadline=new Promise((_,reject)=>{
      const fail=()=>reject(Error('Frame pack unavailable'));
      expiry=setTimeout(()=>{ctl.abort();fail();},25000);
      ctl.signal.addEventListener('abort',fail,{once:true});
    });
    try{
      const manifest=await Promise.race([deadline,fetch(pack(id),{signal:ctl.signal}).then(r=>{
        if(!r.ok)throw Error('Frame pack missing');return r.json();
      })]);
      settings=manifest.fallback;
      if(!asArray(manifest.atlases)||manifest.atlases.length>32||!manifest.atlases.every(localName))throw Error('Invalid atlas list');
      state.total=manifest.atlases.length+1;state.loaded=1;
      // Decode a small number concurrently to avoid a CPU spike on mobile.
      const images=[];
      let next=0;
      const worker=async()=>{
        while(!ctl.signal.aborted&&next<manifest.atlases.length){
          const i=next++;
          images[i]=await decode(new URL(manifest.atlases[i],pack(id)));
          state.loaded++;
        }
      };
      await Promise.race([deadline,Promise.all(Array.from({length:3},worker))]);
      if(!validateCoverage(id,manifest)||!validateFrames(manifest,images))throw Error('Invalid frame rectangles');
      state.data={...manifest,images};
      state.status='ready';return true;
    }catch{
      // Still art cannot stall navigation: if it fails, Arena uses the roster
      // portrait that's already available in the normal menu.
      await Promise.race([loadRosterStill(id,settings).then(data=>{state.still=data;}),deadline]).catch(()=>{});
      state.status='unavailable';return false;
    }finally{clearTimeout(expiry);ctl.abort();}
  })();
  return state.promise;
}
export function warmRoster(ids){
  const pair=[...new Set(ids)].filter(id=>slugs[id]);
  for(const [id,state] of states)if(!pair.includes(id)){state.abort?.();states.delete(id);}
  return Promise.all(pair.map(loadRosterFrames));
}

function nearest(ticks,t){
  // At most 60-ish frame keys; binary search under scale.
  let a=0,b=ticks.length-1;
  while(a<b){const m=(a+b)>>1;if(ticks[m]<t)a=m+1;else b=m;}
  return a>0&&t-ticks[a-1]<ticks[a]-t?a-1:a;
}
const closeKicks=new WeakMap(),ranges=new WeakMap();
export function rosterFrameIndex(f,time,pack,rival,{reduced=false,contact=null}={}){
  const {clips,ticks,stride=60,idleFps=14}=pack;
  const a=f.action??f.finishPose,age=f.poseFrames??0;
  const pose=f.pose==='walk' && f.walkDelta===0?'idle':f.pose??'idle';
  // Only the wide-set Onyx stance has the extra complete guard poses.
  // Reach and walk clips below already select their own distance variants.
  const narrow=f.id===2&&rival&&rival.hp!==0&&Math.abs(rival.x-f.x)<152;
  const stance=clip=>{
    if(!narrow)return clip;
    const compact='tight'+clip[0].toUpperCase()+clip.slice(1);
    return clips[compact]?compact:clip;
  };
  const choose=(clip,t,exact=false)=>{
    const marks=ticks?.[clip];
    const count=clips[clip].length;
    const index=exact&&marks?nearest(marks,t):clamp(Math.round(t),0,count-1);
    return {clip,index};
  };
  const normalized=(clip,t)=>{
    const marks=ticks?.[clip],phase=unit(t);
    return marks?.length?choose(clip,marks[0]+phase*(marks.at(-1)-marks[0]),true):choose(clip,phase*(clips[clip].length-1));
  };
  // Lock the reach artwork before contact. Separation grows on hit, but
  // pushback must not swap art halfway through the same held pose.
  if(a&&rival&&['kick','heavy','punch'].includes(a.name)){
    const suffix=a.name[0].toUpperCase()+a.name.slice(1);
    if(clips['mid'+suffix]&&clips['close'+suffix]){
      const first=a.move?.strikes?.[0]?.frame??6;
      if(!ranges.has(a)||a.frame<first){
        const gap=Math.abs(rival.x-f.x);
        ranges.set(a,gap<=122?'close'+suffix:gap<=156?'mid'+suffix:a.name);
      }
      return choose(ranges.get(a),a.frame,true);
    }
  }
  if(a?.name==='kick'&&clips.closeKick&&rival){
    // Same close-range alternate designed for Vesper; hold through contact.
    if(a.frame<6||!closeKicks.has(a))closeKicks.set(a,Math.abs(rival.x-f.x)<167);
    if(closeKicks.get(a))return choose('closeKick',a.frame,true);
  }
  if(a&&clips[a.name])return choose(a.name,a.frame,true);
  if(pose==='down'&&clips.throwTaken&&(contact?.type==='throw'||!clips.down)){
    if(f.hp===0||!f.reaction)return choose('throwTaken',Math.min(29,age),true);
    const r=f.reaction;
    const tick=f.grounded?r.remaining<=18?40-r.remaining:22+(28-r.remaining)*.6:28-r.remaining;
    return choose('throwTaken',tick,true);
  }
  if(pose==='walk'&&clips.walk){
    const reverse=(f.walkDelta??f.vx)*f.facing<0;
    const standard=reverse&&clips.walkBack?'walkBack':'walk';
    const tight=reverse?'tightWalkBack':'tightWalk';
    const clip=clips[tight]&&rival&&Math.abs(rival.x-f.x)<152?tight:standard;
    const phase=(f.walkDistance??age*Math.abs(f.vx||0))/Math.max(1,stride);
    const count=clips[clip].length,step=wrap(Math.floor(phase*count),count);
    return choose(clip,reverse&&clip==='walk'?count-1-step:step);
  }
  if(pose==='dash'&&f.dash?.back&&clips.dashBack)return normalized('dashBack',f.t);
  if(pose==='hurt'&&f.grounded===false&&clips.airHurt)return normalized('airHurt',f.t);
  if(pose==='guard'&&clips.kickGuard&&rival?.action?.name==='kick'&&Math.abs(rival.x-f.x)<175){
    const tick=rival.action.frame;
    if(tick>=5&&tick<17)return normalized(stance('kickGuard'),Math.min((tick-5)/4,(17-tick)/7));
  }
  if(pose!=='idle'&&clips[pose]){
    const t=pose==='down'&&f.hp===0?Math.min(.60,f.t??0):['crouch','guard','lowguard'].includes(pose)?age/6:f.t;
    return normalized(stance(pose),t);
  }
  return choose(stance('idle'),reduced?0:wrap(Math.floor(time*idleFps),clips.idle.length));
}
// Read the authored ankle markers crossed on a single simulation tick. A fast
// walk can skip a cell; sampling only the visible index would miss that foot.
export function footPlant(f,book=states.get(f.id)?.data){
  if(f.pose!=='walk'||!f.grounded||!f.walkDelta||!(book?.stride>0))return null;
  const cells=f.walkDelta*f.facing<0?book.clips.walkBack:book.clips.walk;
  if(!cells?.length)return null;
  const k=cells.length/book.stride;
  const first=Math.floor((f.walkDistance-Math.abs(f.walkDelta))*k);
  const end=Math.floor(f.walkDistance*k);
  for(let i=Math.max(first+1,end-cells.length+1);i<=end;i++){
    const old=cells[wrap(i-1,cells.length)].feet,now=cells[wrap(i,cells.length)].feet;
    for(let foot=0;foot<2;foot++){
      if(old?.[foot]?.[1]>1&&now?.[foot]?.[1]<=1)return f.x+f.facing*now[foot][0];
    }
  }
  return null;
}
export function rosterFrame(f,time,rival,options={}){
  const state=states.get(f.id);
  const data=options.testPack??state?.data;
  if(!data){
    if(state?.still)return {baked:true,clip:'still',index:0,...state.still};
    const image=options.portraits;
    if(!image?.naturalWidth)return {baked:true};
    const w=image.naturalWidth/2,h=image.naturalHeight/2;
    return {baked:true,clip:'portrait',index:0,image,scale:w/188,rect:{x:w*(f.id%2),y:h*(f.id>>1),w,h,px:w/2,py:h}};
  }
  const {clip,index}=rosterFrameIndex(f,time,data,rival,options),rect=data.clips[clip][index];
  return {baked:true,clip,index,rect,image:data.images[rect.a],scale:data.scale};
}
// Caller provides the world transform and mirrors around the origin.
export function drawRosterFrame(c,sample,alt=false){
  const {rect,image,scale}=sample;
  if(!rect)return;
  const {x,y,w,h,px,py}=rect;
  c.save();
  if(alt){c.shadowColor='#66cdff';c.shadowBlur=7;}
  c.drawImage(image,x,y,w,h,-px/scale,-py/scale,w/scale,h/scale);
  c.restore();
}
export function drawRosterMenu(c,time,id,still=null,reduced=false){
  const frame=states.get(id)?.data?rosterFrame({id,pose:'idle'},time,null,{reduced}):still;
  if(!frame?.rect)return false;
  const {width,height}=c.canvas,scale=Math.min(width/345,height/365);
  c.clearRect(0,0,width,height);
  c.save();c.translate(width*.5,height*.95);c.scale(scale,scale);
  drawRosterFrame(c,frame);c.restore();return true;
}
export function contactFeet(sample){
  const [near,far]=sample.rect?.feet||[[38,0,31],[-47,0,-27]];
  const ankle=([x,y,z])=>[x,y+17,z];
  return {j:{10:ankle(near),8:ankle(far)}};
}
export function makeRosterSprite(T,id,alt=false){
  const material=new T.SpriteMaterial({transparent:true,alphaTest:.025,depthWrite:false,toneMapped:false,fog:false});
  const storm={value:new T.Vector4(0,0,1,0)};
  const light={
    riftSky:{value:new T.Color()},riftRim:{value:new T.Color()},riftBounce:{value:new T.Color()},
    riftCrop:{value:new T.Vector4()},riftDelta:{value:new T.Vector2()},
    riftPower:{value:0},riftFlash:{value:new T.Color(.79,.31,.078)},
  };
  material.customProgramCacheKey=()=>alt?'rift-studio-alt-v2':'rift-studio-base-v2';
  material.onBeforeCompile=shader=>{
    shader.uniforms.riftStormBounce=storm;
    Object.assign(shader.uniforms,light);
    shader.fragmentShader='uniform vec4 riftStormBounce,riftCrop;\n'+
      'uniform vec3 riftSky,riftRim,riftBounce,riftFlash;\nuniform vec2 riftDelta;\nuniform float riftPower;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
        ${alt?`
          vec3 base = diffuseColor.rgb;
          float cloth = smoothstep(.008,.045,max(base.r,base.b)-base.g);
          float skin = smoothstep(.008,.045,base.g-base.b)*smoothstep(.03,.28,base.r);
          diffuseColor.rgb = mix(base, base.gbr, cloth*(1.0-skin*.88));
        `:''}
        #ifdef USE_MAP
          float heightFraction=clamp((vMapUv.y-riftCrop.y)/max(0.0001,riftCrop.w-riftCrop.y),0.0,1.0);
          vec3 pigmentBase=diffuseColor.rgb;
          vec3 fill=mix(riftBounce,riftSky,heightFraction);
          diffuseColor.rgb=pigmentBase*(0.90+0.13*fill)+fill*0.022*pow(abs(2.0*heightFraction-1.0),2.0);
          if (riftPower>0.0 && diffuseColor.a>0.025) {
            // Clamp in atlas space so adjacent cells never light this one.
            vec2 uvEdge=clamp(vMapUv+riftDelta,riftCrop.xy,riftCrop.zw);
            float border=1.0-texture2D(map,uvEdge).a;
            diffuseColor.rgb+=riftRim*border*riftPower*(0.55+heightFraction*0.45);
          }
        #endif
        if (riftStormBounce.w > 0.0001) {
          vec2 fromFire = (gl_FragCoord.xy - riftStormBounce.xy) / riftStormBounce.z;
          fromFire.y *= .77;
          float exposed = 1.0 - smoothstep(0.06, 1.0, length(fromFire));
          float power = exposed * exposed * riftStormBounce.w;
          vec3 pigment = diffuseColor.rgb;
          float reflectance = 0.58 + 0.42 * dot(pigment, vec3(0.30, 0.59, 0.11));
          vec3 warm = riftFlash * reflectance;
          diffuseColor.rgb = pigment + (1.0-pigment) * warm * power;
        }`);
  };
  const root=new T.Sprite(material),maps=new Map();
  root.name=(roster[id]?.name??'Fighter')+' / baked frames';root.visible=false;root.frustumCulled=false;
  return {root,isBaked:true,id,alt,
    setStormLight(x,y,radius,power,color){
      storm.value.set(x,y,radius,power);
      if(color)light.riftFlash.value.copy(color);
      else light.riftFlash.value.setRGB(.79,.31,.078);
    },
    relight(stage,weather,density){
      const ink=stageInk[stage]??stageInk[0];
      light.riftSky.value.set(ink.sky);light.riftRim.value.set(ink.rim);
      light.riftBounce.value.set(ink.bounce);
      light.riftPower.value=density<.68?0:.31+weather*.18;
    },
    update(sample,f){
      const {rect,image,scale}=sample;
      root.visible=!!rect;if(!rect)return;
      let map=maps.get(image);
      if(map)maps.delete(image);
      else {
        map=new T.Texture(image);
        if(sources.has(image))map.source=sources.get(image);
        else sources.set(image,map.source);
        map.colorSpace=T.SRGBColorSpace;
        map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.magFilter=T.LinearFilter;
        map.needsUpdate=true;
      }
      maps.set(image,map);
      // Not every sheet needs to live in GPU memory once the move has ended.
      if(maps.size>3){const evict=maps.keys().next().value;maps.get(evict).dispose();maps.delete(evict);}
      if(!material.map)material.needsUpdate=true;
      material.map=map;
      const {x,y,w,h,px,py}=rect,left=f.facing<0;
      map.repeat.set((left?-w:w)/image.naturalWidth,h/image.naturalHeight);
      map.offset.set((x+(left?w:0))/image.naturalWidth,1-(y+h)/image.naturalHeight);
      const u=1/image.naturalWidth,v=1/image.naturalHeight;
      light.riftCrop.value.set((x+.5)*u,1-(y+h-.5)*v,(x+w-.5)*u,1-(y+.5)*v);
      light.riftDelta.value.set((left?-1:1)*2.7*scale*u,2.7*scale*v);
      root.center.set(left?1-px/w:px/w,1-py/h);
      root.scale.set(w/scale,h/scale,1);
      root.userData.clip=sample.clip;root.userData.frame=sample.index;
    },
    dispose(){for(const map of maps.values())map.dispose();maps.clear();material.dispose();}
  };
}
