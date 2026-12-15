import * as THREE from './vendor/three.module.js';
import {pose3D} from './fight-pose3d.js';
import {createFighterModel} from './fight-models3d.js';
import {createStage3D} from './fight-stage3d.js';

const W=1280,H=720,Z=2000,RENDER_WIDTH=1600,RENDER_HEIGHT=820;
const LIGHTS=[
  {sky:0xa9c8ed,bounce:0x665276,key:0xe5efff,rim:0xff62b3,fill:0x84a6fb,keyX:-495},
  {sky:0xffedc9,bounce:0x995b43,key:0xffe1a6,rim:0xff996b,fill:0xd6c6fb,keyX:510},
  {sky:0xafe1e9,bounce:0x466175,key:0xdef7ff,rim:0x61ffd7,fill:0x94acf6,keyX:-350}
];

export function useThreePreview(search=typeof location==='undefined'?'':location.search){
  return new URLSearchParams(search).get('render')!=='2d';
}

export function cameraSpec(ground,width=W,height=H){
  return {x:W*.5,y:ground-H*.5,z:Z,fov:2*Math.atan(height*.5/Z)*180/Math.PI,aspect:width/height};
}

export class Fight3D {
  constructor(plates=[]){
    this.plates=plates;
    this.motionPreference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    const compact=globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
    const low=compact&&(globalThis.navigator?.hardwareConcurrency||6)<6;
    this.quality=low?'low':compact?'medium':'high';
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,antialias:!low,powerPreference:'low-power',premultipliedAlpha:true});
    if(!context)throw new Error('WebGL2 is unavailable');
    this.renderer=new THREE.WebGLRenderer({canvas,context});
    this.renderer.setSize(RENDER_WIDTH,RENDER_HEIGHT,false);
    this.renderer.setPixelRatio(low?.75:1);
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
    this.key.shadow.mapSize.set(low?512:1024,low?512:1024);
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
    this.scene.add(this.hemisphere,this.key,this.key.target,this.rim,this.fill);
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
  fighter(slot,id){
    if(this.models[slot]?.id===id)return this.models[slot];
    const old=this.models[slot];
    if(old){this.scene.remove(old.root);old.dispose?.();}
    const model=createFighterModel(THREE,id);
    model.id=id;
    model.root.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
    this.scene.add(model.root);
    this.models[slot]=model;
    return model;
  }
  render(fighters,motions,index,time,ground=607){
    if(this.failed||this.renderer.getContext().isContextLost())return null;
    try {
      if(this.ground!==ground){
        const p=cameraSpec(ground,RENDER_WIDTH,RENDER_HEIGHT);
        this.camera.position.set(p.x,p.y,p.z);
        this.camera.lookAt(p.x,p.y,0);
        this.camera.fov=p.fov;
        this.camera.updateProjectionMatrix();
        this.ground=ground;
      }
      this.setStage(LIGHTS[index]?index:0);
      const t=Number.isFinite(time)?time:0;
      this.environment?.update?.(t,Math.round(t*60));
      for(let i=0;i<fighters.length;i++){
        const f=fighters[i], pose=pose3D(f,motions[i],t);
        const model=this.fighter(i,f.id);
        const scale=Number.isFinite(pose.scale)?pose.scale:1;
        model.root.position.set(f.x,f.y||0,i===0?-2:2);
        model.root.scale.set((f.facing<0?-1:1)*scale,scale,scale);
        model.update(pose,t,f);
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
