import * as THREE from './vendor/three.module.js';
import {useBakedVesper,preloadBakedVesper,bakedStatus,bakedFrame,bakedGuardMark,makeBakedVesper,contactFeet} from './vesper-baked.js';
import {bakedImpactAnchor} from './impact-fx.js';
import {pose3D} from './fight-pose3d.js';
import {hasVesperV7,makeVesperV7,preloadVesperV7,useVesperV7} from './vesper-rig3d.js';
import {sampleVesper} from './vesper-motion.js';
import {createFighterModel} from './fight-models3d.js';
import {createStage3D,STAGE_LIGHT_RIGS,stageWeatherFlash} from './fight-stage3d.js';
import {steppedPivot,plantDuringPivot,reconcileContact,sidestepDepth} from './contact-kinematics.js';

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
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFShadowMap;
    this.canvas=this.renderer.domElement;
    this.canvas.dataset.renderer='three';
    this.paddedWidth=RENDER_WIDTH;
    this.paddedHeight=RENDER_HEIGHT;
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(22,RENDER_WIDTH/RENDER_HEIGHT,8,5200);
    this.hemisphere=new THREE.HemisphereLight(0xffffff,0x685977,1.7);
    this.key=new THREE.DirectionalLight(0xffffff,3.0);
    this.key.castShadow=true;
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
    this.vesperV7=useVesperV7();
    this.bakedVesper=useBakedVesper();
    if(this.bakedVesper)void preloadBakedVesper();
    this.practicals=Array.from({length:this.quality==='high'?2:this.quality==='medium'?1:0},()=>new THREE.PointLight(0xffffff,0,820,2));
    if(this.practicals.length)this.scene.add(...this.practicals);
  }
  setStage(index){
    const reduced=this.motionPreference?.matches??false;
    if(index===this.stage&&this.stageReduced===reduced)return;
    this.environment?.dispose?.();
    this.environment=createStage3D(THREE,this.scene,index,{quality:this.quality,plate:this.plates[index],reduced});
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
  fighter(slot,id,alt=false,fighterRef=null){
    const old=this.models[slot];
    const ready=this.vesperV7&&id===1&&hasVesperV7();
    // Never swap a model partway through an exchange if a load finishes late.
    const upgrade=ready&&!old?.isVesperV7&&fighterRef&&old?.fighterRef!==fighterRef;
    if(old?.id===id&&old.alt===alt&&!upgrade){
      if(fighterRef)old.fighterRef=fighterRef;
      return old;
    }
    if(old){this.scene.remove(old.root);old.dispose?.();}
    const model=this.bakedVesper&&id===1?makeBakedVesper(THREE,alt):(ready?makeVesperV7(alt):null)||createFighterModel(THREE,id,alt);
    model.fighterRef=fighterRef;
    model.id=id;model.alt=alt;
    model.turn={};
    model.root.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
    this.scene.add(model.root);
    this.models[slot]=model;
    return model;
  }
  async prewarm(p1,p2,index){
    if(this.failed||this.renderer.getContext().isContextLost())return;
    this.setStage(STAGE_LIGHT_RIGS[index]?index:0);
    if(this.bakedVesper&&(p1===1||p2===1))await preloadBakedVesper();
    if(this.vesperV7&&(p1===1||p2===1))await preloadVesperV7();
    if(this.failed||this.renderer.getContext().isContextLost())return;
    this.fighter(0,p1,false);this.fighter(1,p2,p1===p2);
    await this.renderer.compileAsync(this.scene,this.camera);
  }
  render(fighters,motions,index,time,ground=607,frame={x:0,y:0,scale:1},hit=null,presentation=[]){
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
      const models=fighters.map((f,i)=>this.fighter(i,f.id,Boolean(f.alt),f));
      this.canvas.dataset.vesperModel=models.some(m=>m.isBaked)?bakedStatus():models.some(m=>m.isVesperV7)?'skinned':'procedural';
      const yaws=fighters.map((f,i)=>models[i].isBaked?0:steppedPivot(models[i].turn,f,Math.round(t*60),reduced));
      const samples=models.some(m=>m.isBaked)?fighters.map((f,i)=>models[i].isBaked&&!motions[i]?.baked?
        bakedFrame(f,t,fighters[1-i]):motions[i]):motions;
      const poses=fighters.map((f,i)=>models[i].isBaked?null:(models[i].isVesperV7?sampleVesper:pose3D)(f,motions[i],t,models[i].plants,
        {...presentation[i],guardMark:bakedGuardMark(fighters[1-i],f,samples[1-i]),cameraOpen:(1-Math.cos(yaws[i]))*.5}));
      for(let i=0;i<fighters.length;i++)if(poses[i])plantDuringPivot(models[i].turn,fighters[i],poses[i],yaws[i]);
      const visual=bakedImpactAnchor(hit,fighters,samples,ground)??reconcileContact(fighters,poses,yaws,hit);
      this.contactLight.intensity=hit&&!reduced?hit.energy*(hit.kind==='block'?1150:2800):0;
      if(this.contactLight.intensity){
        this.contactLight.position.set(visual?.x??hit.x,visual?.height??ground-hit.y,(visual?.z??26)+24);
        this.contactLight.color.set(hit.color);
      }
      if(visual){
        this.camera.updateMatrixWorld();
        const q=this.contactProject.set(visual.x,visual.height,visual.z).project(this.camera);
        this.lastContact={x:(W*.5+q.x*RENDER_WIDTH*.5-frame.x)/frame.scale,
          y:(H*.5-q.y*RENDER_HEIGHT*.5-frame.y)/frame.scale,strike:visual.strike,source:visual.source};
      }
      for(let i=0;i<fighters.length;i++){
        const f=fighters[i],model=models[i],pose=poses[i];
        if(model.isBaked){
          const frame=samples[i];
          model.root.position.set(f.x,f.y||0,i===0?-2:2);
          model.update(frame,t,f);
          this.environment?.contact?.(i,f,contactFeet(frame));
          continue;
        }
        const scale=Number.isFinite(pose.scale)?pose.scale:1;
        const slip=sidestepDepth(f,fighters[1-i],reduced);
        model.root.position.set(f.x,f.y||0,(i===0?-2:2)+slip);
        model.root.rotation.y=yaws[i];
        model.root.scale.setScalar(scale);
        model.update(pose,t,f);
        // Contact props are geometry, not Canvas decals; transform sole offsets
        // through the real pivot so reflections don't jump to the wrong side.
        if(this.environment?.contact){
          const turn=Math.cos(yaws[i]);
          const s=Math.sin(yaws[i]),j=pose.j.slice();
          for(const a of [8,10]){const [x,y,z]=j[a];j[a]=[(turn*x+s*z)*(f.facing||1),y,-s*x+turn*z+slip];}
          this.environment.contact(i,f,{...pose,j});
        }
      }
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
    this.key.shadow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
