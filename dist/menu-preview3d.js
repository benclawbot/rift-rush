import * as T from './vendor/three.module.js';
import {createFighterModel} from './fight-models3d.js';
import {createStage3D} from './fight-stage3d.js';
import {pose3D} from './fight-pose3d.js';
import {sampleMotion} from './motion.js';
import {Combat} from './combat.js';
import {cutStage,depthForFrame,drawDepthPlates} from './stage-depth.js';

const styles=[
  [0xe5efff,0xff62b3,0x665276],
  [0xffe1a6,0xff996b,0x995b43],
  [0xdef7ff,0x61ffd7,0x466175],
];

export class Preview3D {
  constructor(){
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power',premultipliedAlpha:true});
    if(!context)throw Error('3D preview unavailable');
    this.render=new T.WebGLRenderer({canvas,context});
    this.render.outputColorSpace=T.SRGBColorSpace;
    this.render.toneMapping=T.ACESFilmicToneMapping;
    this.render.toneMappingExposure=1.12;
    this.render.setClearColor(0,0);
    this.render.setPixelRatio(1);
    this.canvas=canvas;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(29,1,8,5300);
    this.bounce=new T.HemisphereLight(0xdfeeff,0x555168,1.8);
    this.key=new T.DirectionalLight(0xffffff,3);
    this.rim=new T.DirectionalLight(0xffb37c,1.7);
    this.scene.add(this.bounce,this.key,this.rim);
    this.ticket=0;
  }
  clear(){
    if(this.model){this.scene.remove(this.model.root);this.model.dispose?.();this.model=null;}
    if(this.stage){this.stage.dispose();this.stage=null;}
    this.back=null;this.plates=null;this.ready=false;this.last=-Infinity;this.elapsed=null;
  }
  async select({kind,id,canvas}){
    const ticket=++this.ticket;
    this.clear();this.out=canvas;
    const {width,height}=canvas;
    this.render.setSize(width,height,false);
    this.camera.aspect=width/height;
    this.key.position.set(540,650,600);
    if(kind==='fighter'){
      this.camera.position.set(430,236,900);
      this.camera.lookAt(0,185,0);
      this.camera.fov=27;
      this.rim.position.set(-500,330,-410);
      this.key.color.setHex(0xe5efff);this.rim.color.setHex(0xffa877);this.bounce.groundColor.setHex(0x555168);
      this.fighter=new Combat({p1:id,seed:31}).fighters[0];
      this.fighter.poseFrames=30;
      this.model=createFighterModel(T,id);
      this.scene.add(this.model.root);
    }else{
      const plate=new Image();plate.src='assets/arena'+id+'.webp';
      await plate.decode();
      if(ticket!==this.ticket)return false;
      this.back=plate;this.plates=cutStage(plate,id);
      this.stage=createStage3D(T,this.scene,id,{plate,quality:'low',reduced:true});
      this.rim.position.set(940,385,-410);
      this.camera.position.set(640,247,2000);this.camera.lookAt(640,247,0);
      this.camera.fov=2*Math.atan(360/2000)*180/Math.PI;
      const [key,rim,bounce]=styles[id];this.key.color.setHex(key);
      this.rim.color.setHex(rim);this.bounce.groundColor.setHex(bounce);
    }
    this.camera.updateProjectionMatrix();
    this.ready=true;
    return true;
  }
  draw(now,reduced){
    if(!this.ready||this.render.getContext().isContextLost()||(reduced&&this.elapsed!==null)||now-this.last<66)return false;
    this.last=now;if(this.elapsed===null)this.elapsed=now;
    const time=reduced?0:(now-this.elapsed)/1000;
    if(this.model){
      const motion=sampleMotion(this.fighter,time);
      this.model.root.rotation.y=time?Math.sin(time*.85)*.08:0;
      this.model.update(pose3D(this.fighter,motion,time),time,this.fighter);
    }
    this.stage?.update?.(time,Math.round(time*60));
    this.render.render(this.scene,this.camera);
    const c=this.out.getContext('2d'),{width,height}=this.out;
    c.clearRect(0,0,width,height);
    if(this.back){
      c.save();c.scale(width/1280,height/720);
      drawDepthPlates(c,this.back,this.plates,depthForFrame(640,{scale:1,y:0},true));c.restore();
    }
    c.drawImage(this.canvas,0,0,width,height);
    return true;
  }
  dispose(){
    ++this.ticket;this.clear();this.render.dispose();this.render.forceContextLoss();
  }
}
