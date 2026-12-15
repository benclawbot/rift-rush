import {renderHeight} from './fighter-proportions.js';

const H=0,C=1,N=2,FE=3,FW=4,E=5,W=6,FK=7,FA=8,K=9,A=10;
const LEFT=235,TOP=446,WIDTH=470,HEIGHT=464;
const RW=160,RH=156;
const LIGHTS=[
  {x:964,width:.36,fall:.162,cast:'#130b22',density:.36,wet:.24,sheen:'#8d60bd'},
  {x:887,width:.45,fall:.204,cast:'#25100b',density:.43,wet:0,sheen:null},
  {x:967,width:.38,fall:.154,cast:'#070f17',density:.39,wet:.21,sheen:'#579397'},
];
const BODIES=[
  {head:'#bab3af',vest:'#824640',legs:'#4e394e',glove:'#7a484a',neck:16,shoulder:27,arm:28,leg:36,size:1},
  {head:'#56414f',vest:'#744269',legs:'#4a3952',glove:'#a65383',neck:13,shoulder:23,arm:24,leg:31,size:.97},
  {head:'#66524e',vest:'#776547',legs:'#544b47',glove:'#8a7553',neck:19,shoulder:34,arm:33,leg:42,size:1.025},
  {head:'#4f5762',vest:'#4b727a',legs:'#3c4b60',glove:'#4b7577',neck:14,shoulder:24,arm:26,leg:34,size:.98},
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

function capsule(c,points,start,end,w,color){
  c.lineWidth=w;c.strokeStyle=color;c.beginPath();
  c.moveTo(points[start][0],points[start][1]);c.lineTo(points[end][0],points[end][1]);c.stroke();
}
function joint(c,x,y,rx,ry,color){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
}
function silhouette(c,f,motion){
  const style=BODIES[f.id]||BODIES[0];
  const points=motion.j.map(([x,y])=>[x*style.size*f.facing,-renderHeight(-y)*style.size]);
  const [nx,ny]=points[N], [cx,cy]=points[C], [hx,hy]=points[H];
  const boot=(index,tilt,scale)=>{
    const [x,y]=points[index];
    c.save();c.translate(x,y);c.rotate((tilt||0)*f.facing);
    joint(c,f.facing*10,5,29*scale,14*scale,style.glove);c.restore();
  };
  c.lineCap='round';c.lineJoin='round';
  capsule(c,points,H,FK,style.leg*.84,style.legs);
  capsule(c,points,FK,FA,style.leg*.74,style.legs);
  capsule(c,points,C,FE,style.arm*.7,style.vest);
  capsule(c,points,FE,FW,style.arm*.8,style.glove);
  boot(FA,motion.backTilt,.86);
  capsule(c,points,H,K,style.leg,style.legs);
  capsule(c,points,K,A,style.leg*.85,style.legs);
  boot(A,motion.footTilt,1);
  c.beginPath();
  c.moveTo(cx-style.shoulder,cy-9);c.lineTo(cx+style.shoulder,cy-7);
  c.lineTo(hx+style.shoulder*.73,hy+17);c.lineTo(hx-style.shoulder*.75,hy+12);
  c.closePath();c.fillStyle=style.vest;c.fill();
  capsule(c,points,C,N,style.neck,style.head);
  joint(c,nx,ny-11,style.neck*1.22,28*style.size,style.head);
  capsule(c,points,C,E,style.arm*.78,style.vest);
  capsule(c,points,E,W,style.arm*.86,style.glove);
  joint(c,points[W][0],points[W][1],14,12,style.glove);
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
    silhouette(mask,f,motion);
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
