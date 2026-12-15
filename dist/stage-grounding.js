import {drawRosterFrame} from './roster-frames.js';

const LEFT=235,TOP=446,WIDTH=470,HEIGHT=464;
const RW=160,RH=156;
const LIGHTS=[
  {x:964,width:.36,fall:.162,cast:'#130b22',density:.36,wet:.24,sheen:'#8d60bd'},
  {x:887,width:.45,fall:.204,cast:'#25100b',density:.43,wet:0,sheen:null},
  {x:967,width:.38,fall:.154,cast:'#070f17',density:.39,wet:.21,sheen:'#579397'},
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function groundProjection(stage,x,height){
  const s=LIGHTS[stage]||LIGHTS[0];
  const air=clamp(height/210,0,1);
  const shear=clamp((x-s.x)*.00069,-s.width,s.width);
  return {
    shear,shift:shear*height,fall:s.fall,drop:s.fall*height,
    opacity:s.density*(1-air*.61),wet:s.wet,reflectionDepth:s.wet*height,
    reflectionOpacity:s.wet?(.36-.25*air):0,
  };
}

export class StageGrounding{
  constructor(){
    this.canvas=null;
    this.c=null;
  }
  init(){
    this.canvas=document.createElement('canvas');
    this.canvas.width=RW;this.canvas.height=RH;
    this.c=this.canvas.getContext('2d');
    if(!this.c)return;
    this.fade=this.c.createLinearGradient(0,0,0,RH);
    this.fade.addColorStop(0,'#fff2');this.fade.addColorStop(.44,'#fffa');
    this.fade.addColorStop(.84,'#fff');this.fade.addColorStop(1,'#fff');
  }
  draw(c,stage,f,motion,floor,time=0,reduced=false){
    if(!this.canvas)this.init();
    const mask=this.c;
    if(!mask)return;
    const light=LIGHTS[stage]||LIGHTS[0], p=groundProjection(stage,f.x,f.y);
    mask.clearRect(0,0,RW,RH);
    mask.save();mask.setTransform(RW/WIDTH,0,0,RH/HEIGHT,LEFT*RW/WIDTH,TOP*RH/HEIGHT);
    mask.scale(f.facing,1);
    drawRosterFrame(mask,motion,false);
    mask.restore();
    c.save();c.beginPath();c.rect(-250,floor,1780,126);c.clip();
    if(p.wet){
      // Tint the projected mirror without a second pose sample or sprite pass.
      mask.globalCompositeOperation='source-atop';mask.globalAlpha=.26;
      mask.fillStyle=light.sheen;mask.fillRect(0,0,RW,RH);
      mask.globalCompositeOperation='destination-in';mask.globalAlpha=1;
      mask.fillStyle=this.fade;mask.fillRect(0,0,RW,RH);
      mask.globalCompositeOperation='source-over';
      c.globalAlpha=p.reflectionOpacity;
      if(reduced){
        c.save();c.translate(f.x,floor+p.reflectionDepth+2);c.scale(1,-p.wet);
        c.drawImage(this.canvas,-LEFT,-TOP,WIDTH,HEIGHT);c.restore();
      }else{
        // Broad refraction bands, each under a few scene pixels, suggest wet
        // paving without adding a blur or rendering a second fighter.
        for(let sy=0;sy<RH;sy+=RH/3){
          const wave=2.7*Math.sin(time*.074+sy*.117+f.x*.019);
          c.save();c.translate(f.x+wave,floor+p.reflectionDepth+2);c.scale(1,-p.wet);
          c.drawImage(this.canvas,0,sy,RW,RH/3,-LEFT,-TOP+sy*HEIGHT/RH,WIDTH,HEIGHT/3);
          c.restore();
        }
      }
    }
    mask.globalCompositeOperation='source-in';mask.fillStyle=light.cast;
    mask.fillRect(0,0,RW,RH);mask.globalCompositeOperation='source-over';
    c.globalAlpha=p.opacity;
    c.transform(1,0,-p.shear,-p.fall,f.x+p.shift,floor+p.drop+2);
    c.drawImage(this.canvas,-LEFT,-TOP,WIDTH,HEIGHT);
    c.restore();
  }
}
