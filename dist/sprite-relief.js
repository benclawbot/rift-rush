// Curved relief for the painted parts. Only bake a small bank for the current
// stage. During combat the transform chooses a pre-lit cell, not a pixel loop.
import {drawTurned} from './fighter-volume.js';

const lighting = [
  {x:-.72,y:-.69,key:[.47,.84,1],rim:[1,.19,.76]}, // roof signs
  {x:.72,y:-.69,key:[1,.76,.41],rim:[1,.37,.08]}, // shrine sun
  {x:.58,y:-.81,key:[.54,.88,1],rim:[.16,.98,.92]}, // harbor floodlights
];
const sizes=[156,226,118,122,92,104,146,138,112];
const angles=12, step=2*Math.PI/angles;
const lights=Array.from({length:angles},(_,i)=>[Math.cos(step*i),Math.sin(step*i)]);
const cache=new WeakMap();

// Project the world key into the local tangent frame, including facing flips.
// Normalize each column separately: zoom and limb stretch mustn't spin the key.
export function lightCell({a,b,c,d},stage=0) {
  const {x,y}=lighting[stage] || lighting[0];
  const u=(a*x+b*y)/(Math.hypot(a,b)||1);
  const v=(c*x+d*y)/(Math.hypot(c,d)||1);
  return (Math.round(Math.atan2(v,u)/step)+angles)%angles;
}

// Distance to the actual silhouette, not to the rectangular sprite bounds.
// A transparent guard handles tight crops and a two-pass chamfer approximates
// Euclidean distance in linear time, including the spaces between fingers.
function distanceField(rgba,w,h) {
  const stride=w+2, d=new Float32Array(stride*(h+2));
  const diag=Math.SQRT2;
  let radius=1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const i=(y+1)*stride+x+1;
    if(rgba[(x+y*w)*4+3]>65)
      d[i]=Math.min(1+d[i-1],1+d[i-stride],diag+d[i-stride-1],diag+d[i-stride+1]);
  }
  for(let y=h;y>0;y--)for(let x=w;x>0;x--) {
    const i=y*stride+x;
    d[i]=Math.min(d[i],1+d[i+1],1+d[i+stride],diag+d[i+stride-1],diag+d[i+stride+1]);
    radius=Math.max(radius,d[i]);
  }
  return {d,radius,stride};
}

// Roll the mask into a convex surface and relight the original paint, never
// the alpha. Brighter folds catch the key, occluded limbs catch less fill.
export function shadeBank(pixels,output,w,h,part,stage=0) {
  const {d,radius,stride}=distanceField(pixels,w,h);
  const {key,rim}=lighting[stage] || lighting[0];
  const rows=part<2?1:2, block=(w+2)*(h+2)*4;
  const pitch=4*(w+2), gap=3*pitch*(h+2);
  const limb=part===2||part===3||part===6||part===7;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const p=4*(x+y*w), alpha=pixels[p+3];
    if(!alpha)continue;
    const i=(y+1)*stride+x+1, distance=d[i];
    // Smoothed mask gradient; never spatially blur facial or fabric detail.
    let nx=2*(d[i-1]-d[i+1])+d[i-stride-1]-d[i-stride+1]+d[i+stride-1]-d[i+stride+1];
    let ny=2*(d[i-stride]-d[i+stride])+d[i-stride-1]-d[i+stride-1]+d[i-stride+1]-d[i+stride+1];
    // End caps tuck *under* adjacent parts: don't put a halo across a joint.
    const cap=limb?Math.min(1,8*(y+.5)/h,8*(h-y-.5)/h):1;
    ny*=cap;
    const radial=Math.max(0,1-Math.max(0,distance-.5)/radius);
    const k=radial/Math.max(4,Math.sqrt(nx*nx+ny*ny));
    nx*=k;ny*=k;
    const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
    const edge=radial*radial*radial*cap;
    // Preserve narrow seams and painted folds through the atlas downsample.
    // Skip silhouettes so partially transparent edges never get a sharp halo.
    let detail=0;
    if(distance>2) {
      const py=4*w;
      detail=Math.max(-14,Math.min(14,.14*(4*pixels[p+1]-pixels[p-3]-pixels[p+5]-pixels[p+1-py]-pixels[p+1+py])));
    }
    const r=pixels[p]+detail,g=pixels[p+1]+detail,b=pixels[p+2]+detail;
    const sheen=.35+(r+2*g+b)/820;
    const start=((y+1)*pitch+x+1)*4;
    for(let n=0;n<angles;n++) {
      const l=lights[n];
      const facing=nx*l[0]+ny*l[1];
      const diffuse=Math.max(0,.60*nz+.80*facing);
      const base=.70+.23*nz+.16*diffuse;
      const keyLight=diffuse*diffuse*(18*sheen+edge*72);
      const edgeLight=edge*Math.max(0,-facing)*86;
      const a=r*base+key[0]*keyLight+rim[0]*edgeLight;
      const e=g*base+key[1]*keyLight+rim[1]*edgeLight;
      const f=b*base+key[2]*keyLight+rim[2]*edgeLight;
      const dst=start+(n%4)*(w+2)*4+Math.floor(n/4)*block*4;
      output[dst]=a;output[dst+1]=e;output[dst+2]=f;output[dst+3]=alpha;
      if(rows===2) {
        const j=dst+gap*4;
        output[j]=a*.71;output[j+1]=e*.74;output[j+2]=f*.81;output[j+3]=alpha;
      }
    }
  }
}

function bake(image,rect,part,stage) {
  const [, ,sw,sh]=rect;
  const scale=Math.min(1,sizes[part]/Math.max(sw,sh));
  const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
  const width=(w+2)*4,height=(h+2)*(part<2?3:6);
  const inWorker=typeof document==='undefined';
  const sheet=inWorker ? new OffscreenCanvas(width,height) : document.createElement('canvas');
  if(!inWorker){sheet.width=width;sheet.height=height;}
  const c=sheet.getContext('2d',{willReadFrequently:true});
  c.imageSmoothingQuality='high';
  c.drawImage(image,...rect,0,0,w,h);
  const sample=c.getImageData(0,0,w,h);
  const result=c.createImageData(width,height);
  shadeBank(sample.data,result.data,w,h,part,stage);
  c.putImageData(result,0,0);
  const cells=Array.from({length:part<2?angles:2*angles},(_,n)=>
    [(n%4)*(w+2)+1,Math.floor(n/4)*(h+2)+1,w,h]);
  return {sheet:inWorker?sheet.transferToImageBitmap():sheet,cells};
}

// Use this very module as a same-origin worker: no build step, extra assets,
// or readbacks from the game canvas. Transfer completed banks atomically.
if(typeof DedicatedWorkerGlobalScope!=='undefined' && self instanceof DedicatedWorkerGlobalScope) {
  self.onmessage=({data:{bitmap,rects,stage}})=>{
    try {
      const parts=rects.map((r,n)=>bake(bitmap,r,n,stage));
      self.postMessage(parts,parts.map(p=>p.sheet));
    } finally {bitmap.close();}
  };
}

let canOffload=typeof Worker!=='undefined' && typeof OffscreenCanvas!=='undefined' &&
  typeof createImageBitmap==='function';
let busy=false;
const jobs=[];
const idle=()=>new Promise(resolve=>{
  if(typeof requestIdleCallback==='function')requestIdleCallback(resolve,{timeout:120});
  else setTimeout(resolve,0);
});
async function offload(worker,image,{rects,stage}) {
  const bitmap=await createImageBitmap(image);
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(reject,5000);
    worker.onmessage=e=>{clearTimeout(timeout);resolve(e.data);};
    worker.onmessageerror=worker.onerror=e=>{e.preventDefault();clearTimeout(timeout);reject();};
    worker.postMessage({bitmap,rects,stage},[bitmap]);
  });
}

// One worker for the whole queue, one bank per fighter. On restricted devices
// yield between parts; if even that fails, draw the untouched atlas instead.
async function drain() {
  busy=true;
  let worker;
  while(jobs.length) {
    const {bank,image}=jobs.shift();
    if(cache.get(image)!==bank){bank.resolve(false);continue;}
    if(canOffload) {
      try {
        worker??=new Worker(import.meta.url,{type:'module'});
        bank.parts=await offload(worker,image,bank);
      } catch {
        worker?.terminate();
        canOffload=false;
      }
    }
    if(!canOffload) {
      const parts=[];
      try {
        for(let n=0;n<bank.rects.length;n++) {
          await idle();
          if(cache.get(image)!==bank)break;
          parts.push(bake(image,bank.rects[n],n,bank.stage));
        }
        bank.parts=parts;
      } catch {bank.failed=true;}
    }
    if(cache.get(image)!==bank)for(const part of bank.parts)part.sheet.close?.();
    bank.resolve(!bank.failed && cache.get(image)===bank);
  }
  worker?.terminate();
  busy=false;
}
export function prepareRelief(image,rects,stage=0) {
  if(!image || !rects || typeof document==='undefined')return;
  const old=cache.get(image);
  if(old && (old.failed || (old.rects===rects && old.stage===stage)))return old.ready;
  if(old)for(const part of old.parts)part.sheet.close?.();
  const bank={rects,stage,parts:[]};
  bank.ready=new Promise(resolve=>{bank.resolve=resolve;});
  cache.set(image,bank);
  jobs.push({image,bank});
  if(!busy)drain();
  return bank.ready;
}
export function reliefReady(image) {return cache.get(image)?.ready || Promise.resolve(false);}

export function drawReliefPart(ctx,image,rect,dx,dy,dw,dh,part,stage=0,far=false,turn=0) {
  const bank=cache.get(image);
  if(bank && bank.stage!==stage)prepareRelief(image,bank.rects,stage);
  const tile=bank?.parts[part];
  if(tile && bank.stage===stage && ctx.getTransform && ctx.globalAlpha>.5) {
    const index=lightCell(ctx.getTransform(),stage)+(far && part>=2 ? angles:0);
    image=tile.sheet;
    rect=tile.cells[index];
  }
  if(part===1 && Math.abs(turn)>.01 && ctx.globalAlpha>.5)
    drawTurned(ctx,image,rect,dx,dy,dw,dh,turn);
  else
    ctx.drawImage(image,...rect,dx,dy,dw,dh);
}
