// Image-authored garment color with derived micro-surface detail.
// Textures are shared by both models; combat never allocates or updates them.
let request;
const tiles=[];
function loadSheet(){
  if(request)return request;
  if(typeof Image==='undefined'||typeof document==='undefined')return Promise.resolve(null);
  request=new Promise(resolve=>{
    const image=new Image();image.decoding='async';
    image.onload=()=>resolve(image);image.onerror=()=>resolve(null);
    image.src=new URL('./assets/fighters3d/material-swatches.webp',import.meta.url).href;
  });
  return request;
}
function texture(T,canvas,color=false){
  const map=new T.CanvasTexture(canvas);
  if(color)map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;return map;
}
function createTile(T,image,id){
  const n=384,x=id%2,y=Math.floor(id/2),w=image.naturalWidth/2,h=image.naturalHeight/2;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
  const g=canvas.getContext('2d',{willReadFrequently:true});if(!g)return null;
  g.drawImage(image,x*w+3,y*h+3,w-6,h-6,0,0,n,n);
  const size=128,normal=document.createElement('canvas'),rough=document.createElement('canvas');
  normal.width=normal.height=rough.width=rough.height=size;
  const nc=normal.getContext('2d'),rc=rough.getContext('2d');
  const result={map:texture(T,canvas,true)};
  if(!nc||!rc)return result;
  nc.drawImage(canvas,0,0,size,size);
  const source=nc.getImageData(0,0,size,size).data;
  const normals=nc.createImageData(size,size),roughness=rc.createImageData(size,size);
  const height=new Float32Array(size*size);
  for(let i=0;i<height.length;i++){
    const y=Math.floor(i/size),x=i%size,k=i*4;
    height[i]=(source[k]*.2+source[k+1]*.7+source[k+2]*.1)/255*.65+
      (id===2?.012:.024)*Math.sin((x+y)*.5*Math.PI)*Math.cos(y*.5*Math.PI);
  }
  const value=(x,y)=>height[((size+y)%size)*size+(size+x)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,dx=(value(x-1,y)-value(x+1,y))*1.3,dy=(value(x,y+1)-value(x,y-1))*1.3;
    const inv=1/Math.hypot(dx,dy,1);
    normals.data.set([128+127*dx*inv,128+127*dy*inv,128+127*inv,255],i);
    const gr=Math.round(255*Math.max(.63,Math.min(1,.87+(height[i/4]-.32)*(id===2?.75:.38))));
    roughness.data.set([gr,gr,gr,255],i);
  }
  nc.putImageData(normals,0,0);rc.putImageData(roughness,0,0);
  result.normalMap=texture(T,normal);result.roughnessMap=texture(T,rough);
  return result;
}
export function applySheetSurface(T,material,id,alt=false){
  if(!material?.color||!Number.isInteger(id)||id<0||id>3||typeof document==='undefined')return material;
  loadSheet().then(image=>{
    if(!image||material.userData?.disposed)return;
    const tile=tiles[id]??=createTile(T,image,id);
    if(!tile)return;
    Object.assign(material,tile);
    material.normalScale?.set(id===2?.3:.48,id===2?.3:.48);
    // An alternate palette retains mask/gear distinction rather than tinting skin.
    material.color.setHex(alt?[0x50aaff,0x72ffb4,0xc8a2ff,0xff9a55][id]:0xffffff);
    material.needsUpdate=true;
  });
  return material;
}
export function fighterSurfacesReady(){return loadSheet().then(Boolean);}
