// Fight coordinates: one world unit = one logical pixel on the z=0 fight line.
// The city, mountains and ship remain the authored depth plates. Only the
// ground part of each plate is reprojected onto the lit, shadow-receiving deck.
const CAMERA_Z=2000, EYE=247, CX=640, CY=360;
const STAGES=[
  {name:'Neon Heights',edge:531,base:0x302943,metal:0x343036,rim:0x7e7a83,trim:0xab7b9b},
  {name:'Ember Shrine',edge:567,base:0x633e2a,metal:0x342118,rim:0x74402c,trim:0xa36129},
  {name:'Storm Harbor',edge:514,base:0x28434a,metal:0x1b292d,rim:0x50646b,trim:0x9c7842},
];
const rand=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;

// Separate photo UVs from world-space relief: highlights and seams stay on the
// same physical plank as the camera moves. Subdivision controls UV curvature.
function groundGeometry(T,edge,wood){
  const a=[],uv=[],tile=[],faces=[];
  const columns=16,rows=30;
  for(let j=0;j<=rows;j++){
    const v=edge+(897-edge)*j/rows;
    const scale=(v-CY)/EYE, z=CAMERA_Z*(1-1/scale);
    for(let i=0;i<=columns;i++){
      const sx=-360+2000*i/columns, x=CX+(sx-CX)/scale;
      a.push(x,0,z);
      uv.push((sx+88)/1456,1-(v+25)/768);
      tile.push(x/(wood?800:420),-z/(wood?305:420));
      if(i<columns&&j<rows){
        const k=j*(columns+1)+i;
        faces.push(k,k+columns+1,k+1, k+1,k+columns+1,k+columns+2);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(a,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('uv1',new T.Float32BufferAttribute(tile,2));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}

// R = height, G = roughness, B = metalness. A single small tile for the
// active room, generated once; the projected painting is never resampled on CPU.
function surface(T,wood,stage){
  const n=128, pixels=new Uint8Array(n*n*4), noise=rand(stage+1937);
  for(let y=0;y<n;y++){
    const fibre=noise();
    for(let x=0;x<n;x++){
      const i=(y*n+x)*4;
      const grain=wood?fibre*.47+.29*noise()+.24*Math.sin(y*1.52+1.35*Math.sin(x*.049+y*.27)):noise();
      const seam=wood?y%32===0:!x||!y;
      const slick=Math.sin(x*.049+y*.196)*Math.sin(x*.098-y*.049);
      pixels[i]=seam?46:Math.round(106+grain*44+slick*5);
      pixels[i+1]=seam?238:wood?165+grain*47:97+grain*58+slick*42;
      pixels[i+2]=wood?0:stage===0?26:42;
      pixels[i+3]=255;
    }
  }
  const t=new T.DataTexture(pixels,n,n);
  t.channel=1;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
  t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}

// Let the physical relief and fixture illumination interrupt the projected
// art. Low frequency wear and strip lighting are scene-locked, not a screen
// filter and not an expensive extra planar reflection render.
function deckFinish(mat,stage,edge,time){
  const wood=stage===1;
  mat.customProgramCacheKey=()=>`rift-deck-v2:${stage}`;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.deckClock=time;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 deckXZ;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ndeckXZ=position.xz;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec2 deckXZ;
uniform float deckClock;`)
      .replace('#include <map_fragment>',`#include <map_fragment>
vec2 deck=deckXZ;
vec2 grid=deck/vec2(${wood?'560.0,59.0':'146.0,175.0'});
float strip=abs(fract(grid.y+.5)-.5);
float cell=abs(fract(grid.x+floor(grid.y+.5)*.42+.5)-.5);
float seam=min(strip,cell*${wood?'3.0':'.92'});
float cracks=1.0-smoothstep(.003,.017,seam+sin(deck.x*.07+deck.y*.13)*.003);
float wear=.5+.5*sin(deck.x*.061+deck.y*.02)*sin(deck.y*.091-deck.x*.011);
float panel=.5+.5*sin(floor(grid.x+floor(grid.y)*.42)*13.44+floor(grid.y)*7.31);
diffuseColor.rgb*=.86+.09*wear+.14*panel-.24*cracks;
${wood?'diffuseColor.rgb*=.94+.10*sin(deck.y*1.77+.6*sin(deck.x*.08));':''}`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
float fromEdge=max(0.0,deck.y-(${edge.toFixed(2)}));
float lc=deck.x/${wood?'226.0':'248.0'};
float spill=pow(clamp(1.0-2.0*abs(fract(lc+.5)-.5),0.0,1.0),3.0);
float splash=.78+.16*sin(deck.x*.07+deck.y*.113)+.06*sin(deck.y*.16+deckClock*2.65);
vec3 tint=${wood?'vec3(.79,.29,.064)':stage===0?'mix(vec3(.72,.13,.48),vec3(.15,.46,.56),step(.7,fract(floor(lc+.5)*.38)))':'vec3(.12,.38,.45)'};
totalEmissiveRadiance+=tint*exp(-fromEdge*${wood?'.0083':'.0054'})*spill*splash*${wood?'.125':'.16'};
`);
  };
}

// A world-scale material patina prevents large props from reading like
// single flat box colors and keeps grain consistent across instanced parts.
function hardwareFinish(material,stage){
  const wood=stage===1;
  material.customProgramCacheKey=()=>`rift-hardware-v2:${stage}`;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 patinaPos;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
vec4 patinaWorld=vec4(transformed,1.0);
#ifdef USE_INSTANCING
patinaWorld=instanceMatrix*patinaWorld;
#endif
patinaPos=(modelMatrix*patinaWorld).xyz;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec3 patinaPos;
float saltNoise(vec3 v){return fract(sin(dot(v,vec3(17.83,37.55,55.73)))*41327.17);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec3 p=patinaPos;
float fleck=saltNoise(floor(p*.71));
float stain=.5+.5*sin(p.x*.051+p.z*.102)*sin(p.z*.027+p.y*.035+p.x*.023);
float rain=pow(max(0.0,sin(p.x*.179+cos(p.z*.125+p.y*.013))),4.0);
float speck=step(.87,fleck)*smoothstep(.19,.86,stain);
float baseWear=${wood?'(.85+.14*sin(1.64*p.y+.14*p.z+.35*sin(p.x*.02)))':'(.77+.23*stain-.12*rain)'};
diffuseColor.rgb*=baseWear+.21*fleck;
diffuseColor.rgb+=speck*${wood?'vec3(.034,.017,.009)':'vec3(.029,.018,.015)'};
`);
  };
}

function halo(T){
  const n=64, pixels=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const r=Math.hypot((i%n+.5)/n-.5,(Math.floor(i/n)+.5)/n-.5)*2;
    pixels[4*i]=pixels[4*i+1]=pixels[4*i+2]=255;
    pixels[4*i+3]=255*Math.max(0,1-r)**2.8;
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}

export function createStage3D(T,scene,stageIndex=0,{plate,quality,reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false}={}){
  const stage=STAGES[stageIndex]?stageIndex:0, style=STAGES[stage], wood=stage===1;
  const root=new T.Group();root.name=style.name+' · deck';scene.add(root);
  const details=surface(T,wood,stage), glowTex=halo(T);
  const stageTime={value:0}, edgeScale=(style.edge-CY)/EYE;
  const rear=CAMERA_Z*(1-1/edgeScale)+36;
  const resources=new Set([details,glowTex]);
  function own(o){resources.add(o);return o}
  const floorMaterial=own(new T.MeshStandardMaterial({
    color:style.base,roughness:1,roughnessMap:details,metalness:1,metalnessMap:details,
    bumpMap:details,bumpScale:wood?.59:.77,
    toneMapped:false,
  }));
  deckFinish(floorMaterial,stage,rear,stageTime);
  const floor=new T.Mesh(own(groundGeometry(T,style.edge,wood)),floorMaterial);
  floor.receiveShadow=true;floor.name='Footing';root.add(floor);
  const source=plate||(typeof Image!=='undefined'?new Image():null);
  function attach(){
    if(!source?.naturalWidth||floorMaterial.map)return;
    const map=own(new T.Texture(source));
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;map.needsUpdate=true;
    floorMaterial.map=map;
    floorMaterial.color.setScalar(wood?.52:.48);
    floorMaterial.emissiveMap=map;
    floorMaterial.emissive.setScalar(wood?.081:.094);
    floorMaterial.needsUpdate=true;
  }
  if(source){
    source.addEventListener?.('load',attach,{once:true});
    if(!plate)source.src=new URL('./assets/arena'+stage+'.webp',import.meta.url).href;
    attach();
  }

  // Group hardware by material and primitive, not by object. Hundreds of
  // independent bolts, stanchions, light strips and leaves cost a few draws.
  const trim=own(new T.MeshStandardMaterial({metalness:wood?.13:.46,roughness:wood?.55:.36}));
  hardwareFinish(trim,stage);
  const bulb=own(new T.MeshBasicMaterial({toneMapped:false}));
  const glow=own(new T.MeshBasicMaterial({map:glowTex,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,opacity:.6,toneMapped:false}));
  const box=own(new T.BoxGeometry()), post=own(new T.CylinderGeometry(.5,.5,1,12));
  const pane=own(new T.PlaneGeometry());
  const batches=new Map(), dummy=new T.Object3D(), tint=new T.Color();
  function piece(shape,material,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const id=shape.id+':'+material.id;
    if(!batches.has(id))batches.set(id,{shape,material,items:[]});
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz);
    dummy.updateMatrix();
    batches.get(id).items.push([dummy.matrix.clone(),color]);
  }
  // Shear dock markings so the stripes meet the edge cleanly instead of
  // protruding like floating, rotated squares. This shares the hardware batch.
  function stripe(x,y,z){
    const row=batches.get(box.id+':'+trim.id);
    const matrix=new T.Matrix4().set(24,17,0,x,0,17,0,y,0,0,1.5,z,0,0,0,1);
    row.items.push([matrix,style.trim]);
  }
  const bar=(...p)=>piece(box,trim,...p);
  const lamp=(...p)=>piece(box,bulb,...p);
  const round=(...p)=>piece(post,trim,...p);
  const shine=(color,x,y,z,w,h)=>piece(pane,glow,color,x,y,z,w,h,1);

  const toWorld=(sx,z=rear)=>CX+(sx-CX)*(1-z/CAMERA_Z);
  const {metal,rim,trim:gold}=style, r=rand(712+stage);
  const bases=[];
  const watchers=[];
  function observer(sx,z,height,hood,coat,pants,skin,gesture){
    watchers.push({x:toWorld(sx,z),z,height,hood,coat,pants,skin,gesture,phase:r()*6.283});
  }
  function rod(from,to,radius,col,shape=post){
    dummy.position.set((from[0]+to[0])*.5,(from[1]+to[1])*.5,(from[2]+to[2])*.5);
    const len=Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2]);
    if(len<.001)return;
    const direction=new T.Vector3((to[0]-from[0])/len,(to[1]-from[1])/len,(to[2]-from[2])/len);
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction);
    dummy.scale.set(radius*2,len,radius*2);dummy.updateMatrix();
    const id=shape.id+':'+trim.id;
    if(!batches.has(id))batches.set(id,{shape,material:trim,items:[]});
    batches.get(id).items.push([dummy.matrix.clone(),col]);
  }
  function seams(z,spacing,segLen){
    for(let x=-365;x<1658;x+=spacing){
      const width=segLen*(.72+.28*r()), offset=(r()-.5)*21;
      bar(stage===1?0x33180f:0x191f22,x+offset,.29,z+(r()-.5)*7,width,.3,.8+1.04*r());
    }
  }
  if(stage===0){
    // Slab, chamfered coping and slotted drainage, with a doubly-braced
    // safety rail physically set behind the players and in front of the city.
    const pz=rear-5;
    bar(0x343035,CX,29,pz,3140,58,66);
    bar(0x453e46,CX,57,pz+9,3140,5,69);
    bar(0x544a4d,CX,60,pz+3,3140,2,61);
    bar(0x272532,CX,9,pz+45,3140,17,39);
    bar(0x2e2b34,CX,17,pz+36,3140,4,26);
    for(let i=-7;i<=7;i++){
      const x=CX+i*207, y=144;
      bar(0x342c3b,x,102,pz+1,15,83,18,0,0,-.018);
      round(0x6b6470,x,63,pz-1,32,4,33);
      bar(0x625366,x,137,pz+4,22,4,27);
      bar(0x5e5460,x-94,97,pz-3,189,6,10);
      bar(0x3e3645,x-94,114,pz-3,189,4.4,8);
      rod([x+1,y-23,pz+2],[x+43,y-3,pz-9],3.7,0x635462);
      bar(0x33313b,x-5,5,pz+64,145,9,14);
      bar(0x322a35,x-5,11,pz+68,149,2,17);
      for(let j=-4;j<=4;j++)bar(0x1b1c2b,x+j*15,12.5,pz+68,6,1.4,13);
      if(i%2){
        const color=i%3?0xc05da0:0x7ebec8;
        lamp(color,x,43,pz+35,119,2.2,1);
        shine(color,x,46,pz+39,148,49);
      }
      const seam=x+88+(r()-.5)*30;
      bar(0x29232d,seam,29,pz+33.26,1.2,56,.65);
      for(let j=0;j<16;j++){
        const sy=23+r()*29,sx=x-89+r()*177;
        bar(j%3?0x322a30:0x494041,sx,sy,pz+33.12,.7+r()*3.2,5+r()*17,.42,0,0,.25-r()*.50);
      }
    }
    rod([CX-1570,145,pz-1],[CX+1570,144,pz-1],6,0x786b79);
    rod([CX-1570,142,pz+4],[CX+1570,142,pz+4],2.7,0xbf91a4);
    for(const z of [-330,-294,180,355])seams(z,140,121);
    for(const side of [-1,1]){
      // Flanking plant-room equipment. Asymmetry breaks the old wallpaper
      // look while front edges and ground shadows show camera parallax.
      const z=-460,x=toWorld(CX+side*631,z), w=side===-1?141:112;
      bases.push([x,z,325,233]);
      bar(0x373339,x,4,z,w+22,8,118);
      bar(0x514754,x,56,z,w,108,90,0,.03*side);
      bar(0x282931,x,56,z+45,w-15,87,4);
      bar(0x74637a,x,112,z,w+8,7,98);
      bar(0x232329,x,112,z,w-11,2,77);
      for(let i=0;i<10;i++)bar(0x665c66,x-side*2,26+6.6*i,z+48,w-33,2.5,4);
      for(const d of [-1,1])for(const y of [14,98])
        round(0x8d7175,x+d*(w*.38),y,z+49,5,3.6,5,Math.PI/2);
      lamp(0xa5bdab,x+side*(w*.26),96,z+47.3,6,2.5,1);
      rod([x-side*31,111,z-11],[x-side*34,159,z-12],7.5,0x413841);
      rod([x-side*35,158,z-12],[x-side*119,159,z-18],7.5,0x413841);
      rod([x-side*88,162,z-22],[x-side*157,163,z-22],2.4,0x8b707d);
    }
    observer(159,pz-72,204,0x3b3445,0x433847,0x20232e,0x826f70,-.3);
    observer(225,pz-96,215,0x32282f,0x453041,0x282536,0x8c6b68,.81);
    observer(1083,pz-84,212,0x484354,0x3e3b42,0x211f22,0x876a66,.7);
    observer(1144,pz-123,202,0x4c3847,0x54394c,0x2a253a,0x87605f,-.2);
  }else if(wood){
    // Carved timber gallery. Its depth sits between the distant torii and
    // the deck. Round brass finials and the angled top catch sunset.
    const pz=rear+4;
    bar(metal,CX,4,pz,2900,8,46);
    bar(rim,CX,8,pz,2900,2.5,44);
    bar(0x593623,CX,107,pz-7,2870,10.5,35);
    bar(0x75503c,CX,113,pz-9,2870,2.4,29);
    bar(0x472d22,CX,47,pz+3,2850,8.9,19);
    for(let i=-6;i<=6;i++){
      const x=CX+i*207;
      bar(metal,x,60,pz,26,116,25,0,.12);
      bar(0x785324,x,24,pz,34,7,35);
      bar(gold,x,100,pz,31,4,30);
      round(0x886131,x,118,pz,24,7,23);
      round(0xa27643,x,126,pz,16,10,16);
      round(0xc18945,x,48,pz+13,5,2.5,5,Math.PI/2);
      bar(rim,x-74,73,pz-5,19,50,16,0,0,.25);
      bar(gold,x-73,74,pz+3,3,24,1);
      bar(0x623828,x-56,38,pz+8,43,2.1,2);
    }
    for(let z=rear+70;z<688;z+=83)seams(z,158,87);
    for(const sx of [177,1123]){
      const x=toWorld(sx,pz);
      bar(0x4b291b,x,43,pz+9,213,47,8);
      bar(0x533121,x,64,pz+13,217,3,11);
      for(let j=-5;j<=5;j++)bar(0x653923,x+j*18,43,pz+14,1,39,1);
    }
    observer(168,pz-113,205,0x614829,0x674c44,0x44352e,0x997450,-.3);
    observer(231,pz-128,197,0x57473c,0x744f42,0x3a2c30,0x97755c,.35);
    observer(1137,pz-99,221,0x51413a,0x65473d,0x493531,0x9c7358,.1);
    for(const edge of [-1,1]){
      const z=-275,x=toWorld(CX+edge*587,z);
      bases.push([x,z,203,254]);
      for(const [y,w,h,col] of [[5,72,10,metal],[12,59,8,rim],[19,50,6,gold],
        [24,58,6,metal],[76,60,5,gold],[81,72,6,metal],[88,53,8,rim],[95,34,7,metal]]){
        bar(col,x,y,z,w,h,w,0,.27);
      }
      round(gold,x,103,z,13,13,13);
      lamp(0xffb036,x,50,z,44,47,44,0,.27);
      lamp(0xffe290,x,48,z,40,35,46,0,.27);
      for(const i of [-1,1])for(const j of [-1,1])
        bar(metal,x+i*22*.964+j*22*.267,50,z+j*22*.964-i*22*.267,5,51,5,0,.27);
      for(const y of [36,63])bar(rim,x,y,z,48,2.5,48,0,.27);
      shine(0xff902d,x,51,z+36,193,195);
    }
    // Small folded leaves on the deck; the independent airborne layer lives in Arena.
    const leaf=own(new T.OctahedronGeometry(.5));
    for(let i=0;i<80;i++){
      const x=r()*1550-135,z=rear+r()*(630-rear), spin=r()*Math.PI;
      const col=[0xff5b17,0xc73415,0xffad2e][i%3];
      for(let k=-1;k<=1;k++)piece(leaf,trim,col,x,1.5,z,7,2.5,k?13:19,0,spin+k*.72,k*.16);
    }
  }else{
    // Cast-steel quay edge, scuppers, concrete service hatches and moorings.
    // Keep the loading lane clear so the far ship and moon remain visible.
    bar(metal,CX,10,rear,2700,20,55);
    bar(rim,CX,19,rear,2700,4,56);
    bar(0x445658,CX,21,rear+11,2700,2,47);
    for(const z of [rear+120,-220,-31,250,467])seams(z,151,103);
    for(let i=-22;i<=22;i++){
      const x=CX+55*i;
      if(i%6)stripe(x,10,rear+28);
      else{
        lamp(0xff8c41,x,12,rear+29,27,4,2);
        shine(0xff6231,x,12,rear+32,89,58);
      }
    }
    for(const sx of [42,265,1018,1231]){
      const z=rear+102,x=toWorld(sx,z);
      bases.push([x,z,296,205]);
      bar(metal,x,4,z,103,8,60);
      for(const i of [-1,1]){
        round(rim,x+i*24,23,z,25,34,25);
        round(metal,x+i*24,39,z,34,11,34);
        round(0x859a99,x+i*24,44,z,31,2,31);
        round(gold,x+i*24,18,z,26,6,26);
        round(0x75858a,x+i*43,9,z+19,7,4,7);
      }
      if(sx<80||sx>1220){
        const dir=sx<80?-1:1;
        let prev=[x,38,z];
        for(let i=1;i<=11;i++){
          const f=i/11, p=[x+dir*342*f,38-84*f-114*f*(1-f),z-205*f];
          rod(prev,p,3.5,0x8b7561);prev=p;
        }
      }
    }
    for(const side of [-1,1]){
      const z=rear-252,x=toWorld(640+side*730,z);
      bar(0x382f28,x,123,z,233,246,190,0,.2*side);
      for(let i=-6;i<=6;i++)
        bar(0x4e3e33,x+i*16,122,z+97-i*side*2,4,216,5,0,.2*side);
      bar(0x706254,x,17,z+109,238,15,10,0,.2*side);
      bar(0x6b5140,x,226,z+105,235,2.6,7,0,.2*side);
      lamp(0xab8246,x+side*126,219,z+115,14,4,2,0,.2*side);
    }
    for(const side of [-1,1]){
      const pz=rear-150,x=toWorld(640+side*552,pz);
      bar(0x334248,x,-19,pz,301,35,326);
      bar(0x54686c,x,0,pz,301,3,324);
      bar(0x273c44,x,-39,pz+128,286,53,30);
      bar(0x334e54,x,43,pz+120,301,53,72,0,.02*side);
      bar(0x465d60,x,67,pz+121,311,5,78,0,.02*side);
      for(const j of [-1,0,1]){
        const sx=x+j*74;
        bar(0x263439,sx,42,pz+158,42,3,3);
        bar(0x788081,sx,43,pz+159,32,.9,2);
      }
      for(const offset of [-138,138]){
        rod([x+offset,5,pz+172],[x+offset,108,pz+174],3.8,0x667175);
        rod([x+offset,6,pz-166],[x+offset,105,pz-164],3.8,0x667175);
        rod([x+offset,105,pz-164],[x+offset,107,pz+172],3.6,0x667175);
      }
    }
    observer(154,rear-137,197,0x424946,0x46574d,0x27343b,0x7a6b5a,.2);
    observer(1100,rear-197,206,0x535a51,0x4b5854,0x2b3740,0x796950,.65);
  }
  for(const {shape,material,items} of batches.values()){
    const m=own(new T.InstancedMesh(shape,material,items.length));
    items.forEach(([mat,color],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,tint.set(color))});
    m.name=style.name+' · '+(material===trim?'hardware':'lighting');
    root.add(m);
  }
  batches.clear();

  // Background onlookers stay in the wings. Each cluster moves in local
  // space (breath, tiny head turns, weight shift), never in reaction to a hit.
  // Their rail is proper depth-tested geometry, not a pre-painted cutout.
  const dress=own(new T.MeshStandardMaterial({color:0x8d8995,roughness:.91,metalness:0}));
  const body=own(new T.CapsuleGeometry(.42,.22,3,7));
  const head=own(new T.SphereGeometry(.5,10,7));
  const standPart=(geom,count)=>{
    const m=own(new T.InstancedMesh(geom,dress,count));
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;
    m.name='Distant spectators';root.add(m);
    return m;
  };
  const bodies=standPart(body,watchers.length*8);
  const faces=standPart(head,watchers.length*5);
  function part(mesh,i,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(w,h,d);
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  }
  for(let i=0;i<watchers.length;i++){
    const p=watchers[i];
    for(let j=0;j<8;j++){
      const color=j<2?p.pants:j===5?0x252431:j===6||j===7?p.skin:p.coat;
      bodies.setColorAt(i*8+j,tint.set(color));
    }
    for(let j=0;j<5;j++)faces.setColorAt(i*5+j,tint.set(j===0||j===3?p.hood:j===4?0x2c262d:p.skin));
  }
  function onlookers(time){
    for(let i=0;i<watchers.length;i++){
      const o=watchers[i],{x,z,height:h,phase}=o;
      const sign=x<CX?1:-1, sway=5*Math.sin(time*.84+phase), p=2.4*Math.sin(time*1.3+phase);
      const y0=h*.45, yaw=sign*.57+Math.sin(time*.49+phase)*.13;
      const k=i*8, raised=o.gesture>.6, lean=o.gesture<0;
      part(bodies,k,x-12,y0*.5,z-3,25,y0,25,0,yaw,.08*sign);
      part(bodies,k+1,x+12,y0*.5,z+1,24,y0,27,0,yaw,-.08*sign);
      part(bodies,k+2,x+sway,y0+h*.18+p,z+3,54,h*.41,33,lean?-.21:-.06,yaw,-sway*.017);
      part(bodies,k+3,x+sway-24,y0+h*.21+p,z+6,20,h*.29,23,-.43,yaw,-.27);
      part(bodies,k+4,x+sway+24,y0+h*.22+p,z+8,20,h*.29,24,-.32,yaw,.39);
      part(bodies,k+5,x+sway,y0+h*.36+p,z+13,29,20,23,-.24,yaw,.04*sign);
      part(bodies,k+6,x+sway-16,y0+h*(raised?.34:lean?.27:.221)+p,z+22,12,18,14,-.62,yaw,-.71);
      part(bodies,k+7,x+sway+16,y0+h*(raised?.39:lean?.26:.24)+p,z+24,11,19,14,-.48,yaw,.55);
      const hx=x+sway+sign*3, hy=h-20+p, f=i*5;
      part(faces,f,hx,hy,z+7,34,39,33,-.06,yaw,sign*.07);
      part(faces,f+1,hx+sign*5,hy-4,z+17,24,29,22,-.08,yaw,sign*.08);
      part(faces,f+2,hx+sign*11,hy-3,z+27,6,8,6,-.08,yaw,sign*.20);
      part(faces,f+3,hx+sign*5,hy+8,z+17,29,8,29,-.12,yaw,sign*.09);
      part(faces,f+4,hx+sign*8,hy+1,z+27,14,2,3,-.12,yaw,sign*.15);
    }
    bodies.instanceMatrix.needsUpdate=true;faces.instanceMatrix.needsUpdate=true;
  }
  onlookers(0);

  // A thin penumbra on each planted sole complements the directional PCF
  // shadows. Everything is in world space so hands/boots always occlude it.
  const shade=own(new T.MeshBasicMaterial({map:glowTex,color:0x04020b,
    transparent:true,depthWrite:false,toneMapped:false,opacity:.93}));
  const ao=own(new T.InstancedMesh(pane,shade,bases.length+6));
  ao.name='Contact shadows';ao.frustumCulled=false;ao.renderOrder=-1;
  ao.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(ao);
  function shadow(i,x,z,w,h,yaw=0){
    dummy.position.set(x,.35,z);dummy.rotation.set(-Math.PI/2,yaw,0,'YXZ');
    dummy.scale.set(w,h,1);dummy.updateMatrix();ao.setMatrixAt(i,dummy.matrix);
  }
  bases.forEach((p,i)=>shadow(i,...p));
  ao.count=bases.length;
  // Wet sole glints follow each sole. They read as compression glints in
  // shallow water, not a mirror double of the fighter.
  const glintMat=!wood?own(new T.MeshBasicMaterial({map:glowTex,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,opacity:.42})):null;
  const glints=glintMat?own(new T.InstancedMesh(pane,glintMat,4)):null;
  const wetGlint=new T.Color(stage===0?0xa363c0:0x52adb4);
  if(glints){
    glints.name='Wet contact highlights';glints.frustumCulled=false;
    glints.renderOrder=1;glints.instanceMatrix.setUsage(T.DynamicDrawUsage);
    glints.count=0;root.add(glints);
  }
  function contact(slot,f,pose){
    if(slot<0||slot>1||!pose?.j)return;
    const k=bases.length+slot*3, dir=f.facing<0?-1:1, scale=pose.scale||1;
    const rise=Math.max(0,f.y||0);
    const width=Math.max(.44,1-rise/350);
    shadow(k,f.x-10*dir,0,(f.pose==='down'?650:420)*width,456*width);
    for(let a=0;a<2;a++){
      const [x,y,z]=pose.j[a?8:10], foot=a?pose.farFoot:pose.nearFoot;
      const weight=Math.max(0,Math.min(1,(53-rise-y)/36));
      const dx=f.x+dir*(x+10)*scale, dz=(slot?2:-2)+z*scale;
      shadow(k+1+a,dx,dz,184*weight,171*weight,(foot?.yaw||0)*dir);
      if(glints){
        const index=slot*2+a;
        part(glints,index,dx+2*dir,.52,dz+48*weight,91*weight,275*weight,1,-Math.PI/2);
        glints.setColorAt(index,tint.copy(wetGlint).multiplyScalar(weight*.69));
        glints.count=Math.max(glints.count,index+1);
        glints.instanceMatrix.needsUpdate=true;glints.instanceColor.needsUpdate=true;
      }
    }
    ao.count=Math.max(ao.count,k+3);ao.instanceMatrix.needsUpdate=true;
  }

  const ripples=[];
  let water;
  if(!wood&&!reduced){
    const count=quality==='low'?12:29;
    const wave=own(new T.RingGeometry(.925,1,22));
    const sheen=own(new T.MeshBasicMaterial({transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,toneMapped:false,opacity:.27}));
    water=own(new T.InstancedMesh(wave,sheen,count));
    water.name='Rain impacts';water.frustumCulled=false;
    water.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(water);
    for(let i=0;i<count;i++){
      ripples.push({x:r()*1600-160,z:rear+95+r()*(545-rear),phase:r(),rate:1.08+r()*.87,size:17+r()*21});
    }
  }
  const wetColor=new T.Color(stage===0?0xeea2ee:0x91edff);
  let last=-1;
  function update(time,frame){
    const tick=typeof frame==='number'?frame:Math.floor(time*60);
    if(last===tick)return;
    last=tick;
    if(!reduced){
      stageTime.value=time;
      glow.opacity=.46+Math.sin(time*(wood?7.1:1.63))*.023+.024*Math.sin(time*4.7);
      if(tick%2===0)onlookers(time);
    }
    if(!water)return;
    for(let i=0;i<ripples.length;i++){
      const p=ripples[i],t=time*p.rate+p.phase,q=Math.floor(t),u=t-q;
      const x=p.x+Math.sin(q*16+i)*116,z=p.z+Math.cos(q*9+i)*85;
      const size=3+Math.sqrt(u)*p.size;
      dummy.position.set(x,.7,z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(size,size,1);
      dummy.updateMatrix();water.setMatrixAt(i,dummy.matrix);
      water.setColorAt(i,tint.copy(wetColor).multiplyScalar((1-u)**2));
    }
    water.instanceMatrix.needsUpdate=true;water.instanceColor.needsUpdate=true;
  }
  update(0,0);
  function dispose(){
    source?.removeEventListener?.('load',attach);
    root.removeFromParent();
    for(const item of resources)item.dispose();
    resources.clear();root.clear();
  }
  return {root,update,contact,dispose};
}
