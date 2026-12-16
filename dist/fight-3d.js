import * as THREE from './vendor/three.module.js';
import {makeRosterSprite,contactFeet} from './roster-frames.js';
import {groundProjection,makeFloorCast} from './stage-grounding.js';
import {bakedImpactAnchor} from './impact-fx.js';
import {stormLightEnergy,stormScreenLight} from './rift-storm-light.js';
import {makeStormRearSprite} from './rift-storm-volume.js';
import {createStage3D,STAGE_LIGHT_RIGS,stageWeatherFlash} from './fight-stage3d.js';

const W=1280,H=720,Z=2000,RENDER_WIDTH=1376,RENDER_HEIGHT=792;
export function useThreePreview(search=typeof location==='undefined'?'':location.search){
  return new URLSearchParams(search).get('render')!=='2d';
}

export function cameraSpec(ground,width=W,height=H,frame={x:0,y:0,scale:1}){
  const {x,y,scale}=frame;
  return {x:(W*.5-x)/scale,y:ground-(H*.5-y)/scale,z:Z/scale,fov:2*Math.atan(height*.5/Z)*180/Math.PI,aspect:width/height};
}
export const qualityTiers={
  low:{pixels:.66,shadow:512,aa:false},
  medium:{pixels:.83,shadow:768,aa:false},
  high:{pixels:1,shadow:1024,aa:true},
};
export function chooseFightQuality({compact=false,threads=6,pref='auto'}={}){
  return Object.hasOwn(qualityTiers,pref)?pref:compact?(threads<6?'low':'medium'):'high';
}
export class FightRenderBudget{
  constructor(max=1){this.max=max;this.scale=max;this.last=null;this.frames=0;this.total=0;this.slow=0;this.fast=0;}
  sample(now){
    const delta=now-(this.last??now);this.last=now;
    if(!(delta>0&&delta<250)){this.frames=this.total=this.slow=this.fast=0;return this.scale;}
    this.frames++;this.total+=delta;
    if(this.total<1000)return this.scale;
    const ms=this.total/this.frames;this.frames=this.total=0;
    this.slow=ms>20?this.slow+1:0;this.fast=ms<17.5?this.fast+1:0;
    if(this.slow>=2){this.scale=Math.max(.55,this.scale*.86);this.slow=0;}
    if(this.fast>=8){this.scale=Math.min(this.max,this.scale+.06);this.fast=0;}
    return this.scale;
  }
}

export class Fight3D {
  constructor(plates=[],{quality}={}){
    this.plates=plates;
    this.motionPreference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    const compact=globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
    const pref=quality??new URLSearchParams(globalThis.location?.search||'').get('quality');
    this.quality=chooseFightQuality({compact,threads:globalThis.navigator?.hardwareConcurrency||6,pref});
    const tier=qualityTiers[this.quality];
    this.budget=new FightRenderBudget(tier.pixels);
    this.renderScale=tier.pixels;
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,antialias:tier.aa,powerPreference:'low-power',premultipliedAlpha:true});
    if(!context){const failure=new Error('WebGL2 is unavailable');failure.code='webgl2-unavailable';throw failure;}
    this.renderer=new THREE.WebGLRenderer({canvas,context});
    this.renderer.setSize(RENDER_WIDTH,RENDER_HEIGHT,false);
    this.renderer.setPixelRatio(tier.pixels);
    this.renderer.setClearColor(0x000000,0);
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.16;
    this.renderer.shadowMap.enabled=false;
    this.renderer.shadowMap.type=THREE.PCFShadowMap;
    this.canvas=this.renderer.domElement;
    this.canvas.dataset.renderer='three';
    this.paddedWidth=RENDER_WIDTH;
    this.paddedHeight=RENDER_HEIGHT;
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(22,RENDER_WIDTH/RENDER_HEIGHT,8,5200);
    this.hemisphere=new THREE.HemisphereLight(0xffffff,0x685977,1.7);
    this.key=new THREE.DirectionalLight(0xffffff,3.0);
    this.key.castShadow=false;
    this.key.shadow.mapSize.set(tier.shadow,tier.shadow);
    this.key.shadow.camera.left=-1040;
    this.key.shadow.camera.right=1040;
    this.key.shadow.camera.top=530;
    this.key.shadow.camera.bottom=-520;
    this.key.shadow.camera.near=5;
    this.key.shadow.camera.far=2400;
    this.key.shadow.camera.updateProjectionMatrix();
    this.key.shadow.bias=-.00027;
    this.key.shadow.normalBias=1.1;
    this.key.shadow.radius=2.4;
    this.key.target.position.set(W*.5,75,0);
    this.rim=new THREE.DirectionalLight(0xffffff,2.5);
    this.rim.position.set(W*.5+300,385,-410);
    this.fill=new THREE.DirectionalLight(0xffffff,.72);
    this.fill.position.set(W*.5,290,590);
    // One contact light shared by all hits; it never casts a shadow.
    this.contactLight=new THREE.PointLight(0xffffff,0,226,2);
    this.contactProject=new THREE.Vector3();
    this.scene.add(this.hemisphere,this.key,this.key.target,this.rim,this.fill,this.contactLight);
    this.models=[];
    this.casts=Array.from({length:2},()=>this.quality==='low'?[]:
      [makeFloorCast(THREE,false),makeFloorCast(THREE,true)]);
    for(const slots of this.casts)for(const cast of slots)this.scene.add(cast.root);
    this.stormRear=[];
    this.practicals=Array.from({length:this.quality==='high'?2:this.quality==='medium'?1:0},()=>new THREE.PointLight(0xffffff,0,820,2));
    if(this.practicals.length)this.scene.add(...this.practicals);
  }
  setStage(index){
    const reduced=this.motionPreference?.matches??false;
    if(index===this.stage&&this.stageReduced===reduced)return;
    this.environment?.dispose?.();
    this.environment=createStage3D(THREE,this.scene,index,{quality:this.quality,plate:this.plates[index],reduced});
    // Baked actors and instanced contacts are not PCF casters. Skip the
    // otherwise empty shadow-map pass unless a room adds a real caster.
    let casts=false;
    this.environment.root.traverse(node=>{if(node.castShadow&&node.isMesh)casts=true;});
    this.renderer.shadowMap.enabled=this.key.castShadow=casts;
    this.stageReduced=reduced;
    const l=STAGE_LIGHT_RIGS[index];
    this.hemisphere.color.setHex(l.sky);
    this.hemisphere.groundColor.setHex(l.bounce);
    this.key.color.setHex(l.key);
    this.key.position.fromArray(l.source);
    this.hemisphere.intensity=l.hemiPower;
    this.key.intensity=l.keyPower;
    this.rim.intensity=l.rimPower;this.rim.position.fromArray(l.rimSource);
    this.fill.intensity=l.fillPower;
    for(const [i,light] of this.practicals.entries()){
      const source=l.practicals?.[i];
      light.intensity=source?.power??0;
      if(source){light.position.fromArray(source.pos);light.color.setHex(source.color);}
    }
    this.rim.color.setHex(l.rim);
    this.fill.color.setHex(l.fill);
    this.stage=index;
  }
  fighter(slot,id,alt=false){
    const old=this.models[slot];
    if(old?.id===id&&old.alt===alt)return old;
    if(old){this.scene.remove(old.root);old.dispose();}
    const model=makeRosterSprite(THREE,id,alt);
    this.scene.add(model.root);
    this.models[slot]=model;
    return model;
  }
  prewarm(index){
    if(this.failed||this.renderer.getContext().isContextLost())return;
    this.setStage(STAGE_LIGHT_RIGS[index]?index:0);
    if(this.warmed===this.environment)return;
    // The stage can be swapped while selecting. A deferred WebGL compiler
    // callback would otherwise poll materials already disposed by that swap.
    this.renderer.compile(this.scene,this.camera);
    this.warmed=this.environment;
  }
  render(fighters,motions,index,time,ground=607,frame={x:0,y:0,scale:1},hit=null,rear=[]){
    this.lastContact=null;
    if(this.failed)return null;
    if(this.renderer.getContext().isContextLost()){this.reason='context-lost';return null;}
    this.reason='';
    try {
      const p=cameraSpec(ground,RENDER_WIDTH,RENDER_HEIGHT,frame);
      this.camera.position.set(p.x,p.y,p.z);
      if(this.camera.fov!==p.fov){this.camera.fov=p.fov;this.camera.updateProjectionMatrix();}
      const density=this.budget.sample(performance.now());
      if(Math.abs(this.renderScale-density)>.015){
        this.renderer.setPixelRatio(density);this.renderScale=density;
      }
      const reduced=this.motionPreference?.matches??false;
      this.setStage(STAGE_LIGHT_RIGS[index]?index:0);
      const t=Number.isFinite(time)?time:0;
      const weather=stageWeatherFlash(this.stage,t,reduced),l=STAGE_LIGHT_RIGS[this.stage];
      this.key.intensity=l.keyPower+weather*.52;
      this.rim.intensity=l.rimPower+weather*.94;
      this.environment?.update?.(t,Math.round(t*60));
      const models=fighters.map((f,i)=>this.fighter(i,f.id,Boolean(f.alt)));
      const visual=bakedImpactAnchor(hit,fighters,motions,ground);
      const storm=stormLightEnergy(hit,reduced);
      this.contactLight.distance=storm?390:226;
      this.contactLight.intensity=hit&&!reduced?(storm?6900*storm:hit.energy*(hit.kind==='block'?1150:2800)):0;
      let bounce=[0,0,1,0];
      if(this.contactLight.intensity){
        this.contactLight.position.set(visual?.x??hit.x,visual?.height??ground-hit.y,(visual?.z??26)+24);
        this.contactLight.color.set(storm?'#ffad63':hit.color);
        this.camera.updateMatrixWorld();
        const q=this.contactProject.copy(this.contactLight.position).project(this.camera);
        bounce=stormScreenLight(this.canvas.width,this.canvas.height,q.x,q.y,frame.scale,storm||hit.energy);
        if(!storm)bounce[2]*=.64;
      }
      if(visual){
        this.camera.updateMatrixWorld();
        const q=this.contactProject.set(visual.x,visual.height,visual.z).project(this.camera);
        this.lastContact={x:(W*.5+q.x*RENDER_WIDTH*.5-frame.x)/frame.scale,
          y:(H*.5-q.y*RENDER_HEIGHT*.5-frame.y)/frame.scale,strike:visual.strike,source:visual.source};
      }
      for(let i=0;i<fighters.length;i++){
        const f=fighters[i],model=models[i],sample=motions[i];
        model.root.position.set(f.x,f.y||0,i===0?-2:2);
        model.update(sample,f);
        model.setStormLight(...bounce,storm?null:this.contactLight.color);
        model.relight(this.stage,weather,this.renderScale);
        if(this.casts[i].length){
          const projection=groundProjection(this.stage,f.x,f.y||0);
          for(const cast of this.casts[i])cast.update(model.root,this.stage,f,projection,this.renderScale);
        }
        this.environment?.contact?.(i,f,contactFeet(sample));
      }
      const rearCount=reduced?0:Math.min(2,rear.length);
      if(rearCount>this.stormRear.length){
        for(let i=this.stormRear.length;i<rearCount;i++){
          const model=makeStormRearSprite(THREE);
          this.scene.add(model.root);this.stormRear.push(model);
        }
      }
      for(let i=0;i<this.stormRear.length;i++)this.stormRear[i].update(i<rearCount?rear[i]:null,ground);
      this.renderer.render(this.scene,this.camera);
      return this.canvas;
    } catch(error) {
      this.failed=true;this.reason='render-error';
      console.warn('Rift Rush 3D preview unavailable:',error);
      return null;
    }
  }
  dispose(){
    this.environment?.dispose?.();
    for(const model of this.models){this.scene.remove(model.root);model.dispose?.();}
    this.models.length=0;
    for(const slots of this.casts)for(const cast of slots){this.scene.remove(cast.root);cast.dispose();}
    for(const model of this.stormRear){this.scene.remove(model.root);model.dispose();}
    this.stormRear.length=0;
    this.key.shadow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
