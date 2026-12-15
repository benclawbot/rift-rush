// Fight coordinates: one world unit = one logical pixel on the z=0 fight line.
// The city, mountains and ship remain the authored depth plates. Only the
// ground part of each plate is reprojected onto the lit, shadow-receiving deck.
const CAMERA_Z=2000, EYE=247, CX=640, CY=360;
const STAGES=[
  {name:'Neon Heights',edge:535,base:0x382148,metal:0x312638,rim:0x875771,trim:0xb175be},
  {name:'Ember Shrine',edge:568,base:0x733323,metal:0x492615,rim:0x994328,trim:0xf0ac53},
  {name:'Storm Harbor',edge:520,base:0x23454e,metal:0x1a272f,rim:0x394c53,trim:0xe7a046},
];
const rand=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;

// Separate photo UVs from world-space relief: highlights and seams stay on the
// same physical plank as the camera moves. Subdivision controls UV curvature.
function groundGeometry(T,edge,wood){
  const a=[],uv=[],tile=[],faces=[];
  const columns=16,rows=32;
  for(let j=0;j<=rows;j++){
    const v=edge+(752-edge)*j/rows;
    const scale=(v-CY)/EYE, z=CAMERA_Z*(1-1/scale);
    for(let i=0;i<=columns;i++){
      const sx=-162+1604*i/columns, x=CX+(sx-CX)/scale;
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
  const resources=new Set([details,glowTex]);
  function own(o){resources.add(o);return o}
  const floorMaterial=own(new T.MeshStandardMaterial({
    color:style.base,roughness:1,roughnessMap:details,metalness:1,metalnessMap:details,
    bumpMap:details,bumpScale:wood?.36:.31,
    toneMapped:false,
  }));
  const floor=new T.Mesh(own(groundGeometry(T,style.edge,wood)),floorMaterial);
  floor.receiveShadow=true;floor.name='Footing';root.add(floor);
  const source=plate||(typeof Image!=='undefined'?new Image():null);
  function attach(){
    if(!source?.naturalWidth||floorMaterial.map)return;
    const map=own(new T.Texture(source));
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;map.needsUpdate=true;
    floorMaterial.map=map;
    floorMaterial.color.setScalar(wood?.59:.63);
    floorMaterial.emissiveMap=map;
    floorMaterial.emissive.setScalar(wood?.1:.13);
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
  const edgeScale=(style.edge-CY)/EYE, rear=CAMERA_Z*(1-1/edgeScale)+36;
  const toWorld=(sx,z=rear)=>CX+(sx-CX)*(1-z/CAMERA_Z);
  const {metal,rim,trim:gold}=style, r=rand(712+stage);
  const bases=[];
  if(stage===0){
    // Drainage channel, bolted covers and cyan/pink weatherproof footlights.
    bar(metal,CX,12,rear,2600,24,48);
    bar(rim,CX,24,rear,2600,3,51);
    for(let i=-6;i<=6;i++){
      const x=CX+i*190, color=i%3?0xfc68d6:0x8ccefc;
      bar(0x140f23,x,13,rear+25,165,13,4);
      lamp(color,x,13,rear+28,142,3.4,2);
      shine(color,x,14,rear+34,238,54);
      for(const side of [-1,1])round(gold,x+side*87,13,rear+26,5,4,5,Math.PI/2);
      for(let j=-5;j<=5;j++)bar(0x171328,x+j*14,26,rear,5,1,31);
    }
    for(const edge of [-1,1]){
      const x=toWorld(CX+edge*608,-440);
      bases.push([x,-440,195,255]);
      bar(metal,x,23,-440,57,46,69);
      bar(0x151324,x,46,-440,63,7,75);
      bar(gold,x,48,-440,65,2,76);
      for(let j=0;j<4;j++)bar(0x110e20,x,12+j*8,-403,43,4,4);
      lamp(0xfa69c0,x,42,-403,40,2.5,2);
      shine(0xff54cc,x,42,-400,82,27);
    }
  }else if(wood){
    // Lacquer threshold and two lanterns, kept outside the fighting line.
    bar(metal,CX,4,rear,2320,8,31);
    bar(rim,CX,8,rear,2340,2.5,32);
    for(let i=-5;i<=5;i++){
      const x=CX+i*168;
      bar(0xa36129,x,6,rear,15,10,33);
      round(gold,x,6,rear+17,5,2,5,Math.PI/2);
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
    // A low striped quay edge and paired cast-metal moorings. Break up their
    // spacing to leave the moon's silver reflection clear.
    bar(metal,CX,10,rear,2700,20,55);
    bar(rim,CX,19,rear,2700,4,56);
    for(let i=-22;i<=22;i++){
      const x=CX+55*i;
      if(i%6)stripe(x,10,rear+28);
      else{
        lamp(0xff8c41,x,12,rear+29,27,4,2);
        shine(0xff6231,x,12,rear+32,89,58);
      }
    }
    for(const sx of [49,308,658,1190]){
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
    }
  }
  for(const {shape,material,items} of batches.values()){
    const m=own(new T.InstancedMesh(shape,material,items.length));
    items.forEach(([mat,color],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,tint.set(color))});
    m.name=style.name+' · '+(material===trim?'hardware':'lighting');
    root.add(m);
  }
  batches.clear();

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
  function contact(slot,f,pose){
    if(slot<0||slot>1||!pose?.j)return;
    const k=bases.length+slot*3, dir=f.facing<0?-1:1, scale=pose.scale||1;
    const rise=Math.max(0,f.y||0);
    const width=Math.max(.44,1-rise/350);
    shadow(k,f.x-10*dir,0,(f.pose==='down'?650:420)*width,456*width);
    for(let a=0;a<2;a++){
      const [x,y,z]=pose.j[a?8:10], foot=a?pose.farFoot:pose.nearFoot;
      const weight=Math.max(0,Math.min(1,(53-rise-y)/36));
      shadow(k+1+a,f.x+dir*(x+10)*scale,(slot?2:-2)+z*scale,
        177*weight,152*weight,(foot?.yaw||0)*dir);
    }
    ao.count=Math.max(ao.count,k+3);ao.instanceMatrix.needsUpdate=true;
  }

  const ripples=[];
  let water;
  if(!wood&&!reduced){
    const count=quality==='low'?15:32;
    const wave=own(new T.RingGeometry(.925,1,22));
    const sheen=own(new T.MeshBasicMaterial({transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,toneMapped:false,opacity:.55}));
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
    glow.opacity=reduced?.55:.55+Math.sin(time*(wood?12.3:1.63))*.042+.037*Math.sin(time*4.7);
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
