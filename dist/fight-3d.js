import * as THREE from './vendor/three.module.js';
import {pose3D} from './fight-pose3d.js';
import {createFighterModel} from './fight-models3d.js';
import {createStage3D} from './fight-stage3d.js';

const W=1280,H=720,Z=2000,RENDER_WIDTH=1376,RENDER_HEIGHT=792;
const LIGHTS=[
  {sky:0xa9c8ed,bounce:0x665276,key:0xe5efff,rim:0xff62b3,fill:0x84a6fb,keyX:-495},
  {sky:0xffedc9,bounce:0x995b43,key:0xffe1a6,rim:0xff996b,fill:0xd6c6fb,keyX:510},
  {sky:0xafe1e9,bounce:0x466175,key:0xdef7ff,rim:0x61ffd7,fill:0x94acf6,keyX:-350}
];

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

// For the short throw contact, both hands meet the opponent's torso before
// the existing launch separates them. This touches draw poses only.
export function pairThrowGrip(fighters,poses,contact){
  if(contact?.kind!=='throw'||!contact.energy)return;
  const i=contact.owner,k=contact.target;
  const a=fighters[i],b=fighters[k],one=poses[i],two=poses[k];
  if(!a||!b||!one||!two||a===b||Math.abs(a.x-b.x)>160||(b.y||0)>24)return;
  const facing=a.facing<0?-1:1, dirB=b.facing<0?-1:1;
  const origin=(b.x-a.x)*facing, elevation=(b.y||0)-(a.y||0);
  const mix=Math.min(1,contact.energy*.82);
  for(const [w,elbow,offset] of [[6,5,-12],[4,3,12]]){
    const target=[origin+dirB*facing*two.j[1][0]+offset,two.j[1][1]+elevation+offset*.58,one.j[w][2]];
    for(let d=0;d<2;d++){
      const delta=Math.max(-34,Math.min(34,target[d]-one.j[w][d]))*mix;
      one.j[w][d]+=delta;one.j[elbow][d]+=delta*.53;
    }
  }
}
export class Fight3D {
  constructor(plates=[]){
    this.plates=plates;
    this.motionPreference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    const compact=globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
    const pref=new URLSearchParams(globalThis.location?.search||'').get('quality');
    this.quality=chooseFightQuality({compact,threads:globalThis.navigator?.hardwareConcurrency||6,pref});
    const tier=qualityTiers[this.quality];
    this.budget=new FightRenderBudget(tier.pixels);
    this.renderScale=tier.pixels;
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,antialias:tier.aa,powerPreference:'low-power',premultipliedAlpha:true});
    if(!context)throw new Error('WebGL2 is unavailable');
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
    this.contactLight=new THREE.PointLight(0xffffff,0,385,2);
    this.scene.add(this.hemisphere,this.key,this.key.target,this.rim,this.fill,this.contactLight);
    this.models=[];
  }
  setStage(index){
    const reduced=this.motionPreference?.matches??false;
    if(index===this.stage&&this.stageReduced===reduced)return;
    this.environment?.dispose?.();
    this.environment=createStage3D(THREE,this.scene,index,{quality:this.quality,plate:this.plates[index],reduced});
    this.stageReduced=reduced;
    const l=LIGHTS[index];
    this.hemisphere.color.setHex(l.sky);
    this.hemisphere.groundColor.setHex(l.bounce);
    this.key.color.setHex(l.key);
    this.key.position.set(W*.5+l.keyX,640,640);
    this.rim.color.setHex(l.rim);
    this.fill.color.setHex(l.fill);
    this.stage=index;
  }
  fighter(slot,id,alt=false){
    if(this.models[slot]?.id===id&&this.models[slot]?.alt===alt)return this.models[slot];
    const old=this.models[slot];
    if(old){this.scene.remove(old.root);old.dispose?.();}
    const model=createFighterModel(THREE,id,alt);
    model.id=id;model.alt=alt;
    const materials=new Set();
    model.root.traverse(object=>{
      if(!object.isMesh)return;
      object.castShadow=true;object.receiveShadow=true;
      for(const mat of Array.isArray(object.material)?object.material:[object.material]){
        if(mat?.emissive)materials.add(mat);
      }
    });
    model.reactiveMaterials=[...materials].map(material=>({material,color:material.emissive.clone(),strength:material.emissiveIntensity}));
    this.scene.add(model.root);
    this.models[slot]=model;
    return model;
  }
  async prewarm(p1,p2,index){
    if(this.failed||this.renderer.getContext().isContextLost())return;
    this.setStage(LIGHTS[index]?index:0);
    this.fighter(0,p1,false);this.fighter(1,p2,p1===p2);
    await this.renderer.compileAsync(this.scene,this.camera);
  }
  render(fighters,motions,index,time,ground=607,frame,hit=null){
    if(this.failed||this.renderer.getContext().isContextLost())return null;
    try {
      const p=cameraSpec(ground,RENDER_WIDTH,RENDER_HEIGHT,frame);
      this.camera.position.set(p.x,p.y,p.z);
      if(this.camera.fov!==p.fov){this.camera.fov=p.fov;this.camera.updateProjectionMatrix();}
      const density=this.budget.sample(performance.now());
      if(Math.abs(this.renderScale-density)>.015){
        this.renderer.setPixelRatio(density);this.renderScale=density;
      }
      const reduced=this.motionPreference?.matches??false;
      this.contactLight.intensity=hit&&!reduced?hit.energy*6800:0;
      if(this.contactLight.intensity){
        this.contactLight.position.set(hit.x,ground-hit.y,70);
        this.contactLight.color.set(hit.color);
      }
      this.setStage(LIGHTS[index]?index:0);
      const t=Number.isFinite(time)?time:0;
      this.environment?.update?.(t,Math.round(t*60));
      const models=fighters.map((f,i)=>this.fighter(i,f.id,Boolean(f.alt)));
      const poses=fighters.map((f,i)=>pose3D(f,motions[i],t,models[i].plants));
      pairThrowGrip(fighters,poses,hit);
      for(let i=0;i<fighters.length;i++){
        const f=fighters[i],model=models[i],pose=poses[i];
        const scale=Number.isFinite(pose.scale)?pose.scale:1;
        model.root.position.set(f.x,f.y||0,i===0?-2:2);
        model.root.scale.set((f.facing<0?-1:1)*scale,scale,scale);
        model.update(pose,t,f);
        const pulse=!reduced&&hit?.target===i?hit.energy:0;
        if(pulse||model.lastPulse){
          for(const {material,color,strength} of model.reactiveMaterials){
            if(pulse){material.emissive.set(hit.color);material.emissiveIntensity=Math.max(strength*.08,pulse*.3);}
            else {material.emissive.copy(color);material.emissiveIntensity=strength;}
          }
          model.lastPulse=pulse;
        }
        this.environment?.contact?.(i,f,pose);
      }
      this.renderer.render(this.scene,this.camera);
      return this.canvas;
    } catch(error) {
      this.failed=true;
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
  }
}
