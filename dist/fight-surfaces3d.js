// Base-color materials made for the original character sheets. These are
// garment/armor textures mapped to volume meshes, not character sprites.
let request;
const tiles=[];
function loadSheet(){
  if(request)return request;
  if(typeof Image==='undefined'||typeof document==='undefined')return Promise.resolve(null);
  request=new Promise(resolve=>{
    const image=new Image();
    image.decoding='async';
    image.onload=()=>resolve(image);
    image.onerror=()=>resolve(null);
    image.src=new URL('./assets/fighters3d/material-swatches.webp',import.meta.url).href;
  });
  return request;
}
export function applySheetSurface(T,material,id){
  if(!material?.color||!Number.isInteger(id)||id<0||id>3)return material;
  if(typeof Image==='undefined'||typeof document==='undefined')return material;
  loadSheet().then(image=>{
    if(!image)return;
    if(!tiles[id]){
      const n=384,x=id%2,y=Math.floor(id/2),w=image.naturalWidth/2,h=image.naturalHeight/2;
      const canvas=document.createElement('canvas');canvas.width=n;canvas.height=n;
      const g=canvas.getContext('2d');if(!g)return;
      g.drawImage(image,x*w+3,y*h+3,w-6,h-6,0,0,n,n);
      const map=new T.CanvasTexture(canvas);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.anisotropy=4;
      tiles[id]=map;
    }
    material.map=tiles[id];
    // The sheet already contains the base color; don't multiply by the original tint.
    material.color.setHex(0xffffff);
    material.needsUpdate=true;
  });
  return material;
}
export function fighterSurfacesReady(){
  return loadSheet().then(Boolean);
}
