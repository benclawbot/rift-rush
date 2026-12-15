import * as T from './vendor/three.module.js';
import {useBakedVesper} from './vesper-baked.js';
import {createFighterModel} from './fight-models3d.js';
import {makeVesperV7,preloadVesperV7,useVesperV7} from './vesper-rig3d.js';
import {sampleVesper} from './vesper-motion.js';
import {createStage3D,STAGE_LIGHT_RIGS} from './fight-stage3d.js';
import {pose3D} from './fight-pose3d.js';
import {sampleMotion} from './motion.js';
import {Combat} from './combat.js';
import {cutStageBackdrop,depthForFrame,drawStageBackdrop,drawDepthPlates} from './stage-depth.js';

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
    // MenuPreview uses the same baked idle frames even when WebGL is absent.
    if(kind==='fighter'&&id===1&&useBakedVesper())return false;
    const {width,height}=canvas;
    this.render.setSize(width,height,false);
    this.camera.aspect=width/height;
    this.key.position.set(540,650,600);
    if(kind==='fighter'){
      this.camera.position.set(430,236,900);
      this.camera.lookAt(0,185,0);
      this.camera.fov=25.5;
      this.rim.position.set(-500,330,-410);
      this.key.color.setHex(0xe5efff);this.rim.color.setHex(0xffa877);this.bounce.groundColor.setHex(0x555168);
      this.bounce.color.setHex(0xdfeeff);this.bounce.intensity=1.8;this.key.intensity=3;this.rim.intensity=1.7;
      this.fighter=new Combat({p1:id,seed:31}).fighters[0];
      this.fighter.poseFrames=30;
      const skin=id===1&&useVesperV7()&&await preloadVesperV7();
      if(ticket!==this.ticket)return false;
      this.model=(skin&&makeVesperV7())||createFighterModel(T,id);
      this.scene.add(this.model.root);
    }else{
      const plate=new Image();plate.src='assets/arena'+id+'.webp';
      await plate.decode();
      if(ticket!==this.ticket)return false;
      this.back=plate;this.plates=cutStageBackdrop(plate,id);
      this.stage=createStage3D(T,this.scene,id,{plate,quality:'low',reduced:true});
      this.rim.position.set(940,385,-410);
      this.camera.position.set(640,247,2000);this.camera.lookAt(640,247,0);
      this.camera.fov=2*Math.atan(360/2000)*180/Math.PI;
      const light=STAGE_LIGHT_RIGS[id];
      this.key.color.setHex(light.key);this.key.position.fromArray(light.source);this.key.intensity=light.keyPower;
      this.rim.color.setHex(light.rim);this.rim.position.fromArray(light.rimSource);this.rim.intensity=light.rimPower;
      this.bounce.color.setHex(light.sky);this.bounce.groundColor.setHex(light.bounce);this.bounce.intensity=light.hemiPower;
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
      const pose=this.model.isVesperV7?sampleVesper(this.fighter,motion,time):pose3D(this.fighter,motion,time);
      this.model.update(pose,time,this.fighter);
    }
    this.stage?.update?.(time,Math.round(time*60));
    this.render.render(this.scene,this.camera);
    const c=this.out.getContext('2d'),{width,height}=this.out;
    c.clearRect(0,0,width,height);
    if(this.back){
      c.save();c.scale(width/1280,height/720);
      const lens=depthForFrame(640,{scale:1,y:0},true);
      if(this.plates)drawStageBackdrop(c,this.plates,lens);
      else drawDepthPlates(c,this.back,null,lens);
      c.restore();
    }
    c.drawImage(this.canvas,0,0,width,height);
    return true;
  }
  dispose(){
    ++this.ticket;this.clear();this.render.dispose();this.render.forceContextLoss();
  }
}
