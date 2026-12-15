// Fight coordinates: one world unit = one logical pixel on the z=0 fight line.
// The city, mountains and ship remain the authored depth plates. Only the
// ground part of each plate is reprojected onto the lit, shadow-receiving deck.
const CAMERA_Z=2000, EYE=247, CX=640, CY=360;
const STAGES=[
  {name:'Neon Heights',edge:531,base:0x302943,metal:0x343036,rim:0x7e7a83,trim:0xab7b9b},
  {name:'Ember Shrine',edge:567,base:0x633e2a,metal:0x342118,rim:0x74402c,trim:0xa36129},
  {name:'Storm Harbor',edge:514,base:0x28434a,metal:0x1b292d,rim:0x50646b,trim:0x9c7842},
];
// Scene lighting is motivated by the landmarks in each stage's original
// art. Local sources use a bounded power; storm flashes are skipped under
// reduced motion. Positions are stage world units (x, up, forward).
export const STAGE_LIGHT_RIGS=[
  {sky:0xb5adf3,bounce:0x5a385f,key:0xd7dcec,rim:0xe759b7,fill:0x8fb4e6,
    source:[302,585,500],rimSource:[995,386,-710],hemiPower:1.44,keyPower:2.8,rimPower:2.1,fillPower:.67,
    practicals:[{pos:[58,131,-385],color:0x91c8e9,power:14000},{pos:[1247,148,-425],color:0xf261a8,power:18500}]},
  {sky:0xffd6a5,bounce:0x945235,key:0xffefd9,rim:0xffb777,fill:0xe2c1b2,
    source:[396,780,478],rimSource:[1155,680,-1000],hemiPower:1.37,keyPower:2.45,rimPower:3.2,fillPower:.52,
    practicals:[{pos:[-19,79,-255],color:0xff9a46,power:25000},{pos:[1244,85,-280],color:0xff8f42,power:26000}]},
  {sky:0xb2d8e8,bounce:0x374e60,key:0xd6e8ff,rim:0x69e8de,fill:0xe6c4af,
    source:[982,835,-112],rimSource:[940,560,-1090],hemiPower:1.24,keyPower:2.8,rimPower:2.65,fillPower:.74,
    practicals:[{pos:[84,143,-656],color:0xe68f52,power:15500},{pos:[1205,175,-725],color:0x77abb2,power:13000}]},
];
export function stageWeatherFlash(stage,time,reduced=false){
  if(stage!==2||reduced||!Number.isFinite(time))return 0;
  const t=((Math.round(time*60)+198)%430+430)%430;
  if(t<3)return 1-t*.28;
  if(t<12)return (1-(t-3)/9)*.47;
  return 0;
}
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
function deckFinish(mat,stage,edge,time,lean=false){
  const wood=stage===1, urban=stage===0;
  mat.customProgramCacheKey=()=>`rift-world-floor-v6:${stage}:${lean?1:0}`;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.deckClock=time;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 deckXZ;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ndeckXZ=position.xz;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec2 deckXZ;
uniform float deckClock;
float deckRand(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float deckNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(deckRand(i),deckRand(i+vec2(1,0)),f.x),
    mix(deckRand(i+vec2(0,1)),deckRand(i+vec2(1)),f.x),f.y);
}
float practicalReflection(vec2 p,float x,float base,float spread) {
  float depth=max(0.0,p.y-base);
  float ray=abs(p.x-x-sin(p.y*.077+x*.016)*9.0);
  float core=exp(-ray/(spread+depth*.067));
  float breaks=.33+.67*smoothstep(.17,.83,deckNoise(p*vec2(.032,.104)));
  return core*breaks*exp(-depth*.00176);
}`)
      .replace('#include <map_fragment>',`#include <map_fragment>
vec2 deck=deckXZ;
vec2 grid=deck/vec2(${wood?'394.0,48.0':urban?'185.0,227.0':'329.0,247.0'});
float shift=floor(grid.y+.5)*${wood?'.621':urban?'.11':'.499'};
float strip=abs(fract(grid.y+.5)-.5);
float cell=abs(fract(grid.x+shift+.5)-.5);
float seam=min(strip,cell*${wood?'5.4':'.92'});
float grain=deckNoise(deck*${wood?'vec2(.041,.89)':'vec2(.43,.38)'});
float macro=deckNoise(deck*vec2(.0031,.0043));
float age=deckNoise(deck*.034);
float fragments=${lean?'age':'deckNoise(deck*vec2(.009,.016))'};
float puddle=smoothstep(.415,.68,macro*.64+fragments*.36)*(1.0-smoothstep(.04,.23,seam)*.1);
float chips=smoothstep(.75,.91,grain)*(1.0-smoothstep(.013,.107,seam))*.35;
float panel=deckRand(vec2(floor(grid.x+shift+.5),floor(grid.y+.5)));
float cracks=1.0-smoothstep(.001,.018,seam+(age-.5)*.044);
vec3 colorA=${wood?'vec3(.044,.019,.011)':urban?'vec3(.024,.027,.037)':'vec3(.025,.031,.033)'};
vec3 colorB=${wood?'vec3(.123,.055,.024)':urban?'vec3(.073,.083,.097)':'vec3(.076,.088,.088)'};
vec3 wearing=mix(colorA,colorB,.09+.37*age+.31*panel+.23*grain)-colorB*(.37*cracks);
wearing+=vec3(.029,.022,.017)*chips;
${wood?`float twist=sin(deck.x*.038+sin(deck.y*.131)*1.22);
float knots=sin(deck.y*1.89+twist*.7+3.0*fragments);
wearing*=.71+.42*grain+.15*smoothstep(-.24,.99,knots);
wearing+=vec3(.024,.009,.002)*panel*smoothstep(.32,.61,age);`:`wearing*=.78+.29*grain+.23*age-puddle*.29;
float surfaceTeal=smoothstep(.33,.72,macro);
wearing+=vec3(.007,.012,.014)*surfaceTeal;`}
diffuseColor.rgb=wearing;
`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=clamp(${wood?'.66-.17*grain+.24*cracks':urban?'.83-.65*puddle-.12*grain+.23*cracks':'.89-.52*puddle-.09*grain+.16*cracks'},.16,1.0);
`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
float spreadMask=${wood?'(.74+.26*grain)*(1.0-.62*cracks)':'puddle*(.57+.43*grain)*(1.0-.81*cracks)'};
float rA=practicalReflection(deck,${wood?'167.0':urban?'24.0':'333.0'},${edge.toFixed(2)},${wood?'95.0':urban?'58.0':'45.0'});
float rB=practicalReflection(deck,${wood?'958.0':urban?'1222.0':'1069.0'},${edge.toFixed(2)},${wood?'124.0':urban?'49.0':'65.0'});
float rC=practicalReflection(deck,${wood?'1144.0':urban?'586.0':'163.0'},${edge.toFixed(2)},${wood?'38.0':urban?'27.0':'32.0'});
float strength=${wood?'.105':urban?'.291':'.252'};
vec3 A=${wood?'vec3(.82,.32,.072)':urban?'vec3(.18,.39,.83)':'vec3(.88,.35,.098)'};
vec3 B=${wood?'vec3(.95,.44,.095)':urban?'vec3(.85,.115,.392)':'vec3(.13,.58,.61)'};
vec3 C=${wood?'vec3(.79,.35,.11)':urban?'vec3(.47,.26,.77)':'vec3(.77,.43,.181)'};
float wind=.95+.07*sin(deck.y*.23+deckClock*2.75);
totalEmissiveRadiance+=(A*rA+B*rB+C*rC*.76)*spreadMask*strength*wind;
totalEmissiveRadiance+=${wood?'vec3(.018,.005,.002)':urban?'vec3(.011,.012,.029)':'vec3(.008,.018,.024)'}*(.58+.42*age);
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
    bumpMap:details,bumpScale:wood?.72:1.02,
    toneMapped:true,
  }));
  deckFinish(floorMaterial,stage,rear,stageTime,quality==='low');
  const floor=new T.Mesh(own(groundGeometry(T,style.edge,wood)),floorMaterial);
  floor.receiveShadow=true;floor.name='Footing';root.add(floor);
  // The older floor was projected arena artwork. Now it is evaluated in
  // world coordinates so seams, puddles, and light travel obey the 3D camera.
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
  function rotStack(x,z,y,w,h,d,col,spin=0){
    bar(col,x,y+h*.5,z,w,h,d,0,spin);
    const c=Math.cos(spin), sn=Math.sin(spin);
    for(let j=-5;j<=5;j++){
      const xx=w*j/12;
      bar(col,x+xx*c+d*.5*sn,y+h*.50,z-xx*sn+d*.5*c,Math.max(2,w*.025),h*.87,5,0,spin);
    }
    for(const y0 of [y+5,y+h-5])bar(0x495157,x+d*.5*sn,y0,z+d*.5*c,w+4,9,8,0,spin);
    for(const k of [-1,1])
      bar(0x252c30,x+k*w*.44*c+d*.5*sn,y+h*.50,z-k*w*.44*sn+d*.5*c,5,h*.89,7,0,spin);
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
    for(const z of [-330,-294])seams(z,140,121);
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
      const lx=x-side*87, lz=z-190;
      rod([lx,12,lz],[lx,162,lz],6,0x453940);
      rod([lx,160,lz],[lx+side*51,176,lz],5.4,0x54404c);
      bar(0x443540,lx+side*53,171,lz,29,14,18,0,0,.19*side);
      lamp(side<0?0x8ab0b4:0xbb608a,lx+side*52,166,lz+10,21,2.2,4,0,0,.19*side);
      shine(side<0?0x8ab0b4:0xbb608a,lx+side*49,166,lz+28,71,33);
    }
    // An actual access landing right and lower plant terrace left. Vertical
    // silhouette breaks and returned rails give the moving camera near/far
    // cues instead of a repeated fence against an almost-flat sky.
    const houseZ=pz-235, houseX=toWorld(1122,houseZ);
    const dark=0x302f3c, stained=0x403647, steel=0x464450;
    bar(dark,houseX+82,133,houseZ,332,266,226,0,.08);
    bar(stained,houseX+76,272,houseZ-4,355,13,258,0,.08);
    bar(steel,houseX+77,281,houseZ-4,358,5,254,0,.08);
    bar(0x252733,houseX+68,126,houseZ+116,194,238,10,0,.08);
    for(const j of [-1,1])bar(steel,houseX+68+j*95,128,houseZ+126,10,245,13,0,.08);
    bar(0x2b2d37,houseX+68,137,houseZ+132,165,133,3,0,.08);
    bar(0x624e57,houseX+71,144,houseZ+134,125,85,1,0,.08);
    bar(0x332c3c,houseX+71,145,houseZ+137,120,76,4,0,.08);
    for(let r=0;r<4;r++)bar(0x57565d,houseX+71,116+r*15,houseZ+140,105,2,3,0,.08);
    for(const y of [93,157,222])bar(0x2c2b38,houseX-45,y,houseZ+125,14,5,12,0,.08);
    const sourceX=houseX-48;
    bar(0x352a33,sourceX,244,houseZ+133,91,12,12,0,.08);
    lamp(0xc36d98,sourceX,246,houseZ+140,75,4,3,0,.08);
    shine(0xb74c90,sourceX,247,houseZ+143,156,70);
    // Stenciled numeral on a small equipment panel, struck under the hot
    // neon rather than an over-sized full-screen billboard.
    const panelX=houseX-22, paneZ=houseZ+147;
    bar(0x71546b,panelX,167,paneZ,51,29,3,0,.08);
    bar(0x221f28,panelX,167,paneZ+2,48,25,3,0,.08);
    const led=0xbb7392;
    for(const y of [158,175])lamp(led,panelX-11,y,paneZ+4,10,2,1);
    for(const x of [-16,-6])lamp(led,panelX+x,166,paneZ+4,2,16,1);
    lamp(led,panelX+3,171,paneZ+4,2,9,1);lamp(led,panelX+13,166,paneZ+4,2,17,1);
    lamp(led,panelX+8,166,paneZ+4,9,2,1);

    for(let i=0;i<6;i++){
      const z=pz+66-i*38,x=toWorld(1145,z)+i*9;
      bar(0x323239,x,8+i*8,z,174,17+i*16,40);
      bar(0x62606a,x,16+i*16,z+21,176,1.8,2);
      if(i%2===0)rod([x-84,12+i*16,z],[x-84,87+i*16,z],3,0x55535d);
    }
    rod([toWorld(1145,pz+66)-84,85,pz+64],[toWorld(1145,pz-124)-39,164,pz-124],4.2,0x5c5366);
    const leftZ=pz-310,left=toWorld(103,leftZ);
    bar(0x444653,left,32,leftZ,266,63,220);
    bar(0x625967,left,63,leftZ,272,6,224);
    for(let i=0;i<4;i++){
      const px=left-71+i*43;
      bar(0x383743,px,97,leftZ,9,78,60,0,0,.09);
      lamp(i%2?0xa16793:0x7d9ebc,px,128,leftZ+31,5,2.1,1);
    }
    rod([left-101,95,leftZ+142],[left+131,101,leftZ+106],4,0x5d5663);
    rod([left+131,101,leftZ+106],[left+272,110,leftZ-90],4,0x595467);
    for(let i=0;i<4;i++){
      const px=left+91+i*47,z=leftZ+129-i*37;
      rod([px,2,z],[px,99,z],3,0x554d5b);
    }
    observer(154,pz-124,169,0x3b3445,0x433847,0x20232e,0x826f70,-.3);
    observer(1135,pz-117,155,0x46404e,0x3a373f,0x282734,0x77575b,.7);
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
    for(let z=rear+70;z<rear+420;z+=83)seams(z,158,87);
    for(const sx of [177,1123]){
      const x=toWorld(sx,pz);
      bar(0x4b291b,x,43,pz+9,213,47,8);
      bar(0x533121,x,64,pz+13,217,3,11);
      for(let j=-5;j<=5;j++)bar(0x653923,x+j*18,43,pz+14,1,39,1);
    }
    // Three-quarter side torii at the rear right: tapered uprights, angled
    // crossbeams and cloth ties replace placeholder crowd shapes.
    const gateX=toWorld(1128,pz-130), gz=pz-130;
    for(const side of [-1,1]){
      const px=gateX+side*94, z=gz+side*55;
      round(0x514041,px,8,z,75,16,72);
      round(0x74523c,px,20,z,57,12,56);
      rod([px,24,z],[px-side*10,214,z],13,0x754032);
      rod([px+side*3,34,z+10],[px-side*7,207,z+14],2.3,0xa36849);
      bar(0x3b2b28,px-side*7,170,z+2,36,7,33,0,.28);
    }
    rod([gateX-136,173,gz-74],[gateX+139,174,gz+77],7.6,0x794631);
    rod([gateX-146,220,gz-82],[gateX+146,227,gz+83],10,0x59352c);
    for(let j=-5;j<=5;j++){
      const px=gateX+j*26,z=gz+j*14;
      bar(0x4a352d,px,227+j*.45,z,30,11,23,0,-.50,.04);
    }
    bar(0x8f593b,gateX,199,gz+6,26,33,9,0,-.50);
    // Quiet eaves and prayer ties on the opposite side; no cutout spectators
    // in the shrine. Dark solid shape low in frame contrasts the orange sky.
    const rackX=toWorld(109,pz-111), rz=pz-111;
    for(const side of [-1,1]){
      const px=rackX+side*80,z=rz-side*20;
      bar(0x463228,px,69,z,16,138,15,0,.18);
      bar(0x5e3c2d,px,111,z,20,7,20,0,.18);
    }
    rod([rackX-91,138,rz+21],[rackX+91,138,rz-21],6.4,0x694833);
    rod([rackX-82,105,rz+20],[rackX+82,104,rz-20],2.8,0x936a47);
    for(let i=-5;i<=5;i++){
      const px=rackX+i*13.5,z=rz-i*3.1;
      const len=13+r()*15;
      bar(i%3===0?0x8b4b33:0xb48b65,px,102-len*.5,z,6+r()*3,len,1.2,.15+r()*.22,0,.18-r()*.36);
    }
    // Stone-bottom shrine pavilion. Perched left and separate from the
    // prayer deck, with a low swept eave, carved braces and warm cage lamp.
    const eZ=pz-277,eX=toWorld(146,eZ);
    bar(0x443737,eX,14,eZ,266,28,242,0,.07);
    bar(0x72605a,eX,27,eZ,269,6,247,0,.07);
    for(const i of [-1,1])for(const j of [-1,1]){
      const px=eX+i*98,z=eZ+j*83;
      bar(0x524138,px,34,z,35,13,37,0,.07);
      bar(0x58332c,px,121,z,18,172,19,0,.07);
      bar(0x432823,px,185,z,23,9,23,0,.07);
      rod([px,165,z],[px-i*44,196,z],6,0x583c31);
    }
    for(const z of [eZ-82,eZ+82]){
      rod([eX-112,191,z],[eX+118,192,z],6.3,0x46322e);
      rod([eX-115,202,z],[eX+118,203,z],4.4,0x835342);
    }
    // Two long roof slopes are broken into compact overlapping tile strips;
    // thinner overhanging caps are angled to catch the setting sun.
    for(const i of [-1,1])for(let j=0;j<7;j++){
      const q=j/6,z=eZ+i*(12+q*121),y=258-44*q+.7*q*q;
      bar(j%2?0x43383d:0x4f4241,eX,y,z,291+18*q,8,24,(-.38+q*.19)*i,.07);
      for(const k of [-1,1])bar(0x754940,eX+k*(145+9*q),y+2,z,6,11,28,(-.38+q*.19)*i,.07);
    }
    bar(0x48332f,eX,260,eZ,294,10,17,0,.07);
    lamp(0xd79d50,eX+24,143,eZ+101,19,32,16);
    bar(0x492c24,eX+24,160,eZ+103,24,3,20);bar(0x492c24,eX+24,127,eZ+101,23,3,20);
    shine(0xd16c33,eX+24,145,eZ+115,82,90);
    for(let j=0;j<5;j++){
      const z=eZ+155+j*21;
      bar(j%2?0x625149:0x554b48,eX+(j-2)*13,19-j*2,z,173-j*5,9,25,0,-.2);
    }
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
    for(const z of [rear+120,-220])seams(z,151,103);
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
      bar(0x2e383b,x,-19,pz,301,35,326);
      bar(0x404645,x,0,pz,301,3,324);
      bar(0x262e32,x,-41,pz+128,286,63,30);
      bar(0x363d3b,x,43,pz+120,301,53,72,0,.02*side);
      for(const offset of [-118,96]){
        bar(0x2b3739,x+offset,-37,pz+145,31,77,26);
        rod([x+offset,3,pz+150],[x+offset-40*side,-63,pz+92],5.9,0x394445);
        bar(0x5d5d54,x+offset,4,pz+161,44,3,17);
      }
      bar(0x465d60,x,67,pz+121,311,5,78,0,.02*side);
      for(const j of [-1,0,1]){
        const sx=x+j*74;
        bar(0x263439,sx,42,pz+158,42,3,3);
        bar(0x788081,sx,43,pz+159,32,.9,2);
      }
      const ux=x+side*132,uz=pz-52;
      rod([ux,1,uz],[ux,212,uz],7.3,0x4c514e);
      rod([ux,204,uz],[ux-side*49,207,uz],5.7,0x4e5652);
      bar(0x535151,ux-side*51,208,uz,31,13,20,0,.17);
      lamp(side<0?0xda9b63:0x86adad,ux-side*51,205,uz+11,22,5,2);
      shine(side<0?0xc97746:0x739da4,ux-side*51,205,uz+15,140,96);
      for(const offset of [-138,138]){
        rod([x+offset,5,pz+172],[x+offset,108,pz+174],3.8,0x667175);
        rod([x+offset,6,pz-166],[x+offset,105,pz-164],3.8,0x667175);
        rod([x+offset,105,pz-164],[x+offset,107,pz+172],3.6,0x667175);
      }
    }
    // Freight berth: a readable gantry, stacked corrugated cargo and
    // lowered quay lamps keep this arena visibly industrial from any pan.
    const sz=rear-360,sx=toWorld(18,sz), containerY=8;
    rotStack(sx+130,sz,containerY,343,127,158,0x55463d,-.16);
    rotStack(sx+154,sz-24,containerY+130,286,112,136,0x3e555b,-.12);
    rotStack(sx+378,sz-350,2,320,103,157,0x64493e,.19);
    // Pile-supported freight decks stop the gantry and the container
    // stack from appearing to stand directly on the painted harbor water.
    function pier(x,z,w,d){
      bar(0x414a4a,x,-7,z,w,14,d);
      bar(0x515958,x,-2,z+d*.5,w+3,5,10);
      bar(0x283537,x,-19,z+d*.5,w,18,12);
      for(let j=-2;j<=2;j++){
        const p=x+j*w*.19, front=z+d*.41;
        bar(0x343d3b,p,-37,front,15,61,22);
        bar(0x4d524a,p,-14,front+12,28,7,9);
        if(j%2===0)rod([p,-51,front],[p+38,-20,front-53],4.1,0x3e4540);
      }
    }
    pier(sx+114,sz,467,192);pier(sx+365,sz-350,371,181);
    const gx=toWorld(994,rear-478), gz=rear-478;
    pier(gx,gz,467,118);
    for(const j of [-1,1]){
      const px=gx+j*196;
      bar(0x34454b,px,106,gz,37,218,53);
      bar(0x4e5b5b,px,213,gz,66,15,72);
      rod([px,46,gz+4],[gx+j*131,196,gz+5],6.5,0x52636a);
      rod([px+14,119,gz+30],[px+14,212,gz+30],2.8,0x716e60);
    }
    bar(0x435157,gx,226,gz,438,31,63);
    bar(0x746c5c,gx,242,gz,444,4,65);
    bar(0x4b5a5b,gx,226,gz+36,445,2,4);
    for(let j=-4;j<=4;j++){
      bar(0x7a643f,gx+j*46,227,gz+32,16,23,3,0,0,-.35);
    }
    const hanger=gx-55;
    for(const j of [-1,1])rod([hanger+j*31,212,gz+4],[hanger+j*31,147,gz+17],1.7,0x555b5c);
    bar(0x4c4236,hanger,144,gz+17,74,12,27);
    lamp(0xb96c3d,hanger,144,gz+32,16,3,2);
    shine(0xb96c3d,hanger,146,gz+33,60,43);
    // Stacked mooring coils and adjustable dock bumpers instead of people
    // on the isolated apron. Soft edge texture and wear come from the same
    // material as the bollards, so the additions sit in one scene.
    for(const sx of [119,1158]){
      const z=rear-36,x=toWorld(sx,z);
      round(0x353431,x,9,z,77,9,72);
      for(let j=0;j<4;j++)round(0x645954,x+(j%2)*3,16+j*6,z+j*1.6,63-j*2,7,60-j*3);
      round(0x373b3c,x,40,z+9,31,5,29);
    }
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
  const bodies=watchers.length?standPart(body,watchers.length*8):null;
  const faces=watchers.length?standPart(head,watchers.length*5):null;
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
    if(!watchers.length)return;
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
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,opacity:.31})):null;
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
    shadow(k,f.x-12*dir,-31,(f.pose==='down'?675:478)*width,529*width);
    for(let a=0;a<2;a++){
      const [x,y,z]=pose.j[a?8:10], foot=a?pose.farFoot:pose.nearFoot;
      const weight=Math.max(0,Math.min(1,(53-rise-y)/36));
      const dx=f.x+dir*(x+10)*scale, dz=(slot?2:-2)+z*scale;
      shadow(k+1+a,dx,dz,220*weight,199*weight,(foot?.yaw||0)*dir);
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
    const count=quality==='low'?9:20;
    const wave=own(new T.RingGeometry(.925,1,22));
    const sheen=own(new T.MeshBasicMaterial({transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,toneMapped:false,opacity:.2}));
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
    root.removeFromParent();
    for(const item of resources)item.dispose();
    resources.clear();root.clear();
  }
  return {root,update,contact,dispose};
}
