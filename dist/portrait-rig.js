/*
 * Character faces are cutouts of the same atlas displayed on the roster screen.
 * The portrait artwork stays untouched: the paths below clip it at render time.
 * Coordinates are in a normalized 400 × 400 portrait tile.
 */
const SIZE=400;
const MASKS=[
  {anchor:[196,193],scale:.341,shape:'M7 31 33 25 11 8 61 18 80 0 H307 L294 18 327 8 312 38 357 23 344 54 363 46 333 81 368 75 345 107 367 107 336 134 348 144 317 154 325 164 300 172 293 191 272 205 256 220 245 246 220 257 191 252 167 259 137 252 120 237 111 209 95 197 99 180 82 169 98 157 86 147 68 162 54 154 59 130 43 148 29 138 37 118 17 117 30 96 9 89 26 64 9 56Z'},
  {anchor:[181,200],scale:.325,shape:'M38 112 Q34 75 60 53 Q69 32 113 23 Q163 3 221 12 Q265 5 287 28 Q312 54 292 85 L271 112 Q276 139 256 159 L256 181 Q275 191 263 216 Q251 230 231 219 L229 253 210 281 181 290 155 271 138 248 Q123 245 114 238 L96 210 86 187 77 180 79 165 56 151 65 131 53 126 44 145 36 135Z'},
  {anchor:[182,187],scale:.325,shape:'M55 83 Q59 33 109 10 L135 0 H246 Q279 14 295 48 L306 65 307 80 327 107 328 139 318 169 311 200 286 224 253 238 220 255 Q186 277 151 281 L125 280 101 289 78 278 71 255 86 235 76 212 63 205 58 184 65 173 54 162 52 147 43 137 45 118 50 105 57 98Z'},
  {anchor:[185,181],scale:.30,shape:'M14 74 51 33 87 0 H291 L309 38 330 77 335 110 355 143 345 163 377 189 359 209 333 211 347 234 326 253 296 253 278 272 234 281 193 287 148 281 109 270 72 277 57 253 22 260 32 229 12 215 21 194 7 182 19 162 12 140 21 119Z'},
];
let atlas;
const prepared=[];
const matchesBackdrop=[
  (r,g,b)=>r>141&&g>.26*r&&g<.73*r&&b<.24*r,
  (r,g,b)=>r>113&&g<.25*r&&b>.36*r,
  (r,g,b)=>r>156&&g>.65*r&&b<.24*r,
  (r,g,b)=>g>116&&r<.28*g&&b>.75*g,
];

function prepareHead(id){
  const pad=document.createElement('canvas');
  pad.width=pad.height=SIZE;
  const c=pad.getContext('2d',{willReadFrequently:true});
  const path=new Path2D(MASKS[id].shape);
  const w=atlas.naturalWidth/2,h=atlas.naturalHeight/2;
  c.save();
  c.clip(path);
  c.drawImage(atlas,(id%2)*w,Math.floor(id/2)*h,w,h,0,0,SIZE,SIZE);
  c.restore();

  // Clean up contrasting backdrop flecks only where connected to the cutout's
  // outer edge. Interior colors (Kai's skin, Onyx's visor) stay in the sprite.
  const pixels=c.getImageData(0,0,SIZE,SIZE),d=pixels.data;
  const visible=new Uint8Array(SIZE*SIZE);
  const queue=new Uint32Array(visible.length);
  let write=0;
  for(let i=0;i<visible.length;i++){
    const bi=i*4;
    if(!d[bi+3]){
      visible[i]=1;
      queue[write++]=i;
    }
  }
  const check=(i)=>{
    if(visible[i])return;
    visible[i]=1;
    const bi=i*4;
    if(d[bi+3]<60||matchesBackdrop[id](d[bi],d[bi+1],d[bi+2])){
      d[bi+3]=0;
      queue[write++]=i;
    }
  };
  // Some silhouettes touch the portrait tile boundaries, so seed those too.
  for(let i=0;i<SIZE;i++){
    check(i);check((SIZE-1)*SIZE+i);check(i*SIZE);check(i*SIZE+SIZE-1);
  }
  for(let read=0;read<write;read++){
    const i=queue[read],x=i%SIZE;
    if(x>0)check(i-1);
    if(x<SIZE-1)check(i+1);
    if(i>=SIZE)check(i-SIZE);
    if(i<SIZE*(SIZE-1))check(i+SIZE);
  }
  c.putImageData(pixels,0,0);
  return pad;
}
if(typeof Image!=='undefined' && typeof document!=='undefined'){
  atlas=new Image();
  atlas.decoding='async';
  atlas.src=new URL('./assets/portraits.webp',import.meta.url).href;
}

export function drawPortraitHead(g,id){
  if(!atlas?.complete || !atlas.naturalWidth || typeof Path2D==='undefined') return false;
  const p=MASKS[id];
  if(!p)return false;
  const head=prepared[id]??=prepareHead(id);
  g.save();
  g.scale(-p.scale,p.scale);
  g.translate(-p.anchor[0],-p.anchor[1]);
  g.drawImage(head,0,0);
  g.restore();
  return true;
}
