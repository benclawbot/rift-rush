// RIFT RUSH | sculpted realtime character models, in art-space centimetres.
// Each moving unit is batched once; no sprite, alpha plane, billboard or external
// model download is used. A section is [height, fore-aft radius, width radius,
// x, z, shade, crease amplitude]. The bind axis of a limb is -Y.
import {applySheetSurface} from './fight-surfaces3d.js';
import {sampleScarf} from './scarf.js';

const TAU=Math.PI*2, signpow=(v,e)=>Math.sign(v)*Math.abs(v)**e;
const designs=[
  {name:'Kai',skin:0xd48a5b,shadow:0x8e4e32,pants:0x39343d,coat:0x302d39,trim:0x927465,bright:0xff5b11,dark:0xa4280a, width:1},
  {name:'Vesper',skin:0xba6948,shadow:0x8b3928,pants:0x403445,coat:0xb52c65,trim:0xc58f9e,bright:0xff288a,dark:0x701a47,width:.88},
  {name:'Onyx',skin:0x8c4b31,shadow:0x522622,pants:0x38363e,coat:0x38353b,trim:0xa39075,bright:0xffb312,dark:0x9a5817,width:1.18},
  {name:'Rei',skin:0xc88a6d,shadow:0x865049,pants:0x313143,coat:0x353648,trim:0x8e8d9c,bright:0x2bfffd,dark:0x147b86,width:.93},
];
// Keep identity-specific morphology separate from overall camera scale.
const figure=[
  {head:[.89,.9,.94], hand:.94, fore:1.00, toe:.97, heel:1.00, lowerLeg:.96},
  {head:[.86,.90,.84], hand:.85, fore:.96, toe:.86, heel:.94, lowerLeg:.93},
  {head:[1.02,1.04,1.05], hand:.89, fore:1.02, toe:.99, heel:1.00, lowerLeg:1.01},
  {head:[.89,.92,.94], hand:.93, fore:.99, toe:.94, heel:.92, lowerLeg:.94},
];
const black=0x161623,coal=0x272531,sole=0x201d25,iron=0x706573,glint=0xe3c6ae;

function wornCloth(T){
  // Small repeatable woven twill with nicks. Kept in linear space to avoid black crush.
  const n=128, data=new Uint8Array(n*n*4);
  let seed=8617;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296;}
  for(let i=0;i<n*n;i++){
    const x=i%n,y=(i/n)|0, v=235+14*Math.sin((x+2*y)*TAU/4)+16*(rand()-.5)-12*(rand()<.04);
    data[i*4]=data[i*4+1]=data[i*4+2]=Math.min(255,v);data[i*4+3]=255;
  }
  const t=new T.DataTexture(data,n,n,T.RGBAFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t;
}

// Contrast is concentrated at the turned away silhouette, leaving the
// stage lighting, skin and cloth readable against bright arena signage.
function ink(shader) {
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    // Bare skin has a broad warm sheen; dyed fabric remains fully matte.
    float warmSkin = smoothstep(.09,.24,diffuseColor.r-diffuseColor.b)
                   * smoothstep(.012,.095,diffuseColor.g)
                   * (1.-smoothstep(.26,.47,diffuseColor.g));
    roughnessFactor = mix(roughnessFactor,.55,warmSkin);
  `).replace('#include <opaque_fragment>',`
    float edge = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float band = smoothstep(-.23, -.12, normal.y - .22*normal.x);
    outgoingLight *= mix(.73,1.05,band);
    float edgeLit = smoothstep(.18,.86,normal.y+.35*abs(normal.x));
    outgoingLight += vec3(.20,.17,.25) * smoothstep(.53,.86,edge)*edgeLit;
    outgoingLight *= 1. - .52*smoothstep(.77,.9,edge);
    #include <opaque_fragment>
  `);
}

// Compact Catmull-Rom resampling for secondary curves. Radial taper is
// monotone across each span, avoiding negative widths at fine hair tips.
function flow(points,quality=2){
  const row=(i)=>points[Math.max(0,Math.min(points.length-1,i))],out=[];
  for(let i=0;i<points.length-1;i++)for(let j=0;j<quality;j++){
    const a=row(i-1),b=row(i),c=row(i+1),d=row(i+2),t=j/quality,u=t*t,v=u*t;
    const q=[0,1,2].map(k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*u+(-a[k]+3*b[k]-3*c[k]+d[k])*v));
    q.push(Math.max(0,b[3]+(c[3]-b[3])*t),(b[4]??1)+((c[4]??1)-(b[4]??1))*t);out.push(q);
  }
  out.push(points.at(-1));return out;
}

function sculpt(T,material,name,draw,accent,match,recolor=c=>c) {
  const pos=[],colors=[],uv=[],idx=[],skinIdx=[],zones=new Map();let active=idx;
  const p=new T.Vector3(),c=new T.Color();
  function add(x,y,z,s,u,v){
    pos.push(x,y,z); colors.push(c.r*s,c.g*s,c.b*s); uv.push(u,v);
  }
  function weave(start,n,h) {
    for(let i=0;i<h-1;i++)for(let k=0;k<n;k++){
      const a=start+i*(n+1)+k,b=a+n+1;
      active.push(a,a+1,b,b,a+1,b+1);
    }
  }
  function loft(color,rows,exponent=1,n=14) {
    active=accent && color===match?skinIdx:idx;c.set(active===skinIdx?0xffffff:recolor(color));
    const start=pos.length/3;
    const ends=[rows[0],rows[rows.length-1]];
    const cap=([y,, ,x=0,z=0,s=1])=>[y,.001,.001,x,z,s*.8];
    const rs=[cap(ends[0]),...rows,cap(ends[1])];
    for(let j=0;j<rs.length;j++){
      const [y,w,d,x=0,z=0,shade=1,fold=0]=rs[j];
      for(let k=0;k<=n;k++){
        const a=k*TAU/n, f=fold*Math.sin(a*3+j*1.84), g=fold*Math.sin(a*5-j*2.1);
        add(x+signpow(Math.cos(a),exponent)*(w+f),y+g,z+signpow(Math.sin(a),exponent)*(d+f),
          shade*(1+.07*Math.sin(2*a+.3)+.08*f),k/n*4,y/36);
      }
    }
    weave(start,n,rs.length);
  }
  // Swept, tapered 3D curve. Radius zero at either extremity closes the volume.
  function sweep(color,points,n=7,flat=1){
    active=accent && color===match?skinIdx:idx;c.set(active===skinIdx?0xffffff:recolor(color));
    const start=pos.length/3, axis=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
    for(let j=0;j<points.length;j++) {
      const a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)];
      const [x,y,z,r=1,s=1]=points[j];
      axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      if(j===0)u.set(0,Math.abs(axis.z)>.9?1:0,Math.abs(axis.z)>.9?0:1);
      u.addScaledVector(axis,-u.dot(axis)).normalize();
      v.crossVectors(axis,u);
      for(let k=0;k<=n;k++){
        const t=TAU*k/n;
        p.set(x,y,z).addScaledVector(u,r*Math.cos(t)*flat).addScaledVector(v,r*Math.sin(t));
        add(p.x,p.y,p.z,s*(.94+.13*Math.sin(t+.33)),k/n,j*.32);
      }
    }
    weave(start,n,points.length);
  }
  function oval(color,x,y,z,rx,ry,rz,n=10){
    loft(color,[[y+ry,.04,.04,x,z],[y+.76*ry,rx*.65,rz*.65,x,z],[y+.36*ry,rx*.94,rz*.94,x,z],
      [y-.18*ry,rx,rz,x,z],[y-.69*ry,rx*.72,rz*.72,x,z,.88],[y-ry,.04,.04,x,z,.68]],1,n);
  }
  function plate(color,x,y,z,rx,ry,rz,cut=.16){
    loft(color,[[y+ry,rx*(1-cut),rz*(1-cut),x,z,1.18],[y+ry*.8,rx,rz,x,z],[y-ry*.8,rx,rz,x,z,.93],[y-ry,rx*(1-cut),rz*(1-cut),x,z,.55]],.38,10);
  }
  function strap(color,y,w,d,h,x=0,z=0){
    loft(color,[[y+h*.5,w*.97,d*.97,x,z,1.2],[y+h*.42,w,d,x,z],[y-h*.44,w,d,x,z,.86],[y-h*.5,w*.97,d*.97,x,z,.57]],.86,12);
  }
  // Beveled piece with an authored outline on the face, shoulder or knee.
  // A cupped/chamfered profile instead of a cylindrical pill primitive.
  function panel(color,points,depth=2,bevel=.13,side=1) {
    active=accent&&color===match?skinIdx:idx;c.set(active===skinIdx?0xffffff:recolor(color));
    const start=pos.length/3,center=[0,0,0],n=points.length;
    for(const a of points)for(let i=0;i<3;i++)center[i]+=a[i]/n;
    const ratios=[.84,1,1-bevel],times=[0,.25,1];
    for(let r=0;r<3;r++)for(let k=0;k<=n;k++){
      const a=points[k%n],u=ratios[r],amt=times[r];
      add(center[0]+(a[0]-center[0])*u+side*depth*amt,center[1]+(a[1]-center[1])*u,center[2]+(a[2]-center[2])*u,
        [.57,.92,1.12][r],k/n,r*.5);
    }
    weave(start,n,3);
    const z=pos.length/3;add(center[0]+depth*side,center[1],center[2],1,.5,.5);
    const m=start+2*(n+1);
    for(let k=0;k<n;k++)active.push(z,m+k,m+k+1);
  }
  function deform(name,delta,drawArea) {
    const start=pos.length/3;drawArea();
    const a=zones.get(name)??[];a.push({start,end:pos.length/3,delta});zones.set(name,a);
  }
  draw({loft,sweep,oval,plate,strap,panel,deform});
  const g=new T.BufferGeometry();
  for(const [attr,ar,num] of [['position',pos,3],['color',colors,3],['uv',uv,2]])g.setAttribute(attr,new T.Float32BufferAttribute(ar,num));
  g.setIndex(idx.concat(skinIdx));
  if(zones.size) {
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[];
    for(const [name,a] of zones){
      const delta=new Float32Array(pos.length);
      for(const {start,end,delta:fn} of a)for(let i=start;i<end;i++){
        const j=i*3;delta.set(fn(pos[j],pos[j+1],pos[j+2]),j);
      }
      const attribute=new T.Float32BufferAttribute(delta,3);attribute.name=name;
      g.morphAttributes.position.push(attribute);
    }
  }
  if(skinIdx.length){g.addGroup(0,idx.length,0);g.addGroup(idx.length,skinIdx.length,1);material=[material,accent];}
  g.computeVertexNormals();g.computeBoundingSphere();
  const o=new T.Mesh(g,material);o.name=name;return o;
}

function face(id,d,{loft,oval,sweep,plate,panel,deform}){
  const big=id===2,v=id===1,mask=id===3, d0=big?1.09:v?.91:1;
  // Head facing local +X, broad planar jaw below the cheek, pursed lips and
  // recessed temples under a split brow. Ears get a raised helix and hollow.
  loft(d.skin,[[25,3,4,-3],[23,12,12,-4],[18,19,17,-3],[10,22,19,-2],[5,22,18,-2],
    [2,20.5,17.6,-1,0,.77],[-3,20,18,0],[-9,18,16,2],[-15,15,15*d0,4],[-20,10,12*d0,8,0,.9],[-23,6,8,12,0,.7]],.86,20);
  for(const s of [-1,1]){
    oval(d.shadow,-3,-3,s*17.7,4.3,6.2,2.4);oval(d.skin,-3,-2,s*18.7,3.6,5,1.8);
    oval(d.shadow,-2.8,-2.3,s*20.5,2.1,3.8,.6,7);
    if(!big&&!mask){
      // Brow, eyelid folds and a recessed iris keep the eye from reading
      // as a white bead stuck onto the head. Geometry closes for blinking.
      sweep(d.shadow,[[11,7,s*16,0],[14,5,s*16,1.25],[18.7,3,s*11,1.6],[20.9,1.6,s*4,1.5],[19,.3,s*2,0]],8,.8);
      deform('blink',(x,y,z)=>[-Math.max(0,x-18)*.23,(2.1+.07*Math.abs(z)-y)*.89,0],()=>{
        sweep(0x2a1a23,[[16.2,4,15*s,0],[20.05,2.9,10*s,1.96],[21.15,1.9,4*s,1.34],[20.5,.7,2*s,0]],8,.95);
        sweep(0xffe4ca,[[18.7,3.4,12*s,0],[21.5,2.51,9*s,1.45],[22,1.69,6*s,1.18],[21.29,1.26,3.8*s,0]],8,.9);
        oval(0x19121b,22.05,2.4,7.7*s,.74,1.5,1.5,9);
        oval(v?0xa43878:0x9b5934,22.66,2.4,7.38*s,.32,1.16,1.08,8);
        oval(0xf0e3d9,22.98,2.77,7.1*s,.18,.32,.35,6);
      });
      deform('strainBrow',(x,y,z)=>[.24,-.7-Math.max(0,9-Math.abs(z))*.13,0],()=>{
        sweep(0x221923,flow([[11,9.7,17*s,0],[14.5,9,15.2*s,1.19],[18.9,7.7,11.6*s,1.44],[21.5,5.6,4.7*s,1.56],[20.55,4.7,1.9*s,0]]),8,.75);
      });

    }
  }
  loft(d.skin,[[6,1,1,18],[1,1.9,1.6,19],[-4,3.6,2.5,20.3],[-6,3,3.8,20.5,0,.91],[-7,1.7,2.6,19,0,.6]],.8,9);
  if(!mask&&!big){
    const lip=v?0x922743:0x694133;
    sweep(d.shadow,[[17.7,-12.1,-8.6,0],[20.2,-11.3,-4.5,1.0],[20.6,-11.5,0,1.44],[20.15,-11.4,4.75,1.02],[17.5,-12.1,8.3,0]],8,.6);
    deform('effort',(x,y,z)=>[.45,-1.4+(y+11)*.68,z*.08],()=>{
      sweep(lip,[[18.2,-11.7,-7.2,0],[20.9,-12,-3.5,v?1.05:.7],[21.0,-12.7,0,v?1.03:.76],[20.6,-12,4.1,v?.97:.6],[18.2,-11.5,7.5,0]],9,.7);
      sweep(v?0xd15168:0x995b46,[[18,-13.1,-6,0],[19.45,-13.35,-2.9,.62],[19.7,-13.6,0,.67],[19.5,-13.3,3.2,.55],[18,-12.8,6.2,0]],8,.65);
    });
  }
  if(id===0){
    sweep(0x873828,[[17,-1,14.2,0],[15,-5,15.9,1.04],[14,-11,14.8,.7],[14,-18,12,0]]);
    // Tapered overlapping locks wrap all the way around the scalp. Dark roots
    // keep the silver outline from becoming a pale single solid cap in rear views.
    const hair=[0xf1e9e0,0xc4b9b6,0x998a8d,0xddd2cb,0xf6eae2,0xb3a4a5];
    loft(0x9c8c8f,[[30,8,9,-5],[26,16,17,-7],[17,21,21,-7],[8,21,21,-8],[-3,15,21,-12],[-13,13,16,-12],[-18,7,11,-12]],.91,20);
    for(let n=0;n<18;n++){
      const t=TAU*n/18,z=Math.sin(t),x=Math.cos(t),v=Math.sin(n*110.8);
      sweep(hair[n%hair.length],flow([
        [4+x*12,23+v*2,z*9,3.6,.72],[x*18-3,23+v*4,z*15,5.8,.87],
        [x*19-9,23+v*5,z*20,5.15,1.1],[x*24-15,24+v*7,z*24,2.7],[x*25-24,27+v*9,z*25,0]],2),7,.83);
    }
    for(let n=0;n<24;n++){
      const side=n%2?-1:1,j=(n/2)|0, z=side*(4+j%6*2.7), y=(j<6?3:17)-1.4*(j%6), e=Math.sin(n*4.7);
      sweep(hair[(n+2)%hair.length],flow([
        [-3-j%7,y+8,z*.53,2.75,.68],[-14-j%7,y+4,z,4.3],
        [-25-j%7*.78,y,z+side*2,3.25],[-31-j%7,y-2,z+side*3,1.4],[-35-j%7,y-5+e*4,z+side*2.0,0]],2),6,.85);
    }
    // Long overlapping locks across the center-back fill the exposed occiput.
    for(let j=0;j<9;j++){
      const z=(j-4)*3.8,k=(j%3)*1.88;
      sweep(hair[(j+3)%hair.length],flow([[.9,25,z*.39,4,.82],[-12.6,23,z*.72,5.6],[-21.6,17-k,z*.92,5.46],
        [-28.3,8-k,z,4.9],[-30.5,-.1-k,z*1.07,3.2],[-31.5,-10-k,z*1.17,1.02],[-35.5,-16-k,z*1.27,0]],2),7,.81);
    }
    for(const s of [-1,1])for(let n=0;n<5;n++){
      const z=s*(2+n*4.2),v=n%3;
      sweep(hair[(n+3)%hair.length],flow([[3-v*2,26,z*.68,3.4,.62],[15-v*2,22,z,4.9],[21-v*2,15-v*1.5,z+s*2,3.3],[19-v*3,9-v*2,z+s*3,1.6],[14-v*2,3-v*1.8,z+s*3,0]],2),8,.82);
    }
    sweep(hair[0],flow([[3,27,1,4.6,.66],[-3,33,2.8,4.6],[-14,36,3.6,3.2],[-24,36,4,1.7],[-32,39,4.8,0]],3),8,.7);
  }
  if(v){
    oval(0x25142c,-9,8,0,19,20,20,16);oval(0x301935,-1,18,0,20,10.5,18,16);
    for(const s of [-1,1]){
      for(let n=0;n<7;n++){
        const y=7+n*2.42,z=s*(8+n*1.31);
        sweep(n%3===2?0x582347:n%2?0x37192f:0x2d192d,flow([[10+n*.4,y,z*.78,2.6],[.5,y+3.4,z,3.8],[-11,y+3.1,s*19.1,2.5],[-21,21,s*(6+n*.48),1.9],[-23,23,s*(3+n*.3),.3]],2),8,.64);
      }
      const loop=[];
      for(let i=0;i<=16;i++){const a=TAU*i/16;loop.push([-1+5*Math.sin(a),-13+7*Math.cos(a),s*20,1]);}
      sweep(0xffbc53,loop,5);
    }
    sweep(d.bright,[[-14,19,0,6],[-20,20,0,9],[-25,21,0,8],[-26,22,0,4]]);
    sweep(0x401134,[[6,24,7,4],[18,19,12,4],[18,8,16,2.8],[12,2,17,1.5],[13,-7,18,.15]]);
  }
  if(big){
    loft(black,[[-3,16,19,-1],[-11,18.2,19,3],[-19,17,17,6],[-25,14,15,9,0,.9,.8],[-32,7,7,12,0,.83,.7]],.75,18);
    deform('effort',(x,y,z)=>[.55,-1.24+(y+10)*.14,z*.05],()=>{
      panel(0x402529,[[23,-8,-5],[24,-7.9,-2.8],[24,-8,3.1],[22.9,-8.5,6.2],[23,-11.2,4],[24,-11.5,-3],[22.9,-10.9,-6]],1.2,.08);
      sweep(0xc2a48b,[[24,-9,-3.8,0],[25.6,-9.2,-1.2,.73],[25.5,-9.3,2.9,.65],[24.1,-9.25,4.6,0]],8,.9);
    });
    for(const s of [-1,1]){
      const shape=[[22.3,.2,s*1.0],[22.7,6.3,s*3.3],[21,9.4,s*11.4],[16,9.6,s*18.1],[11.2,6.95,s*21.2],[13.7,2.1,s*19.8],[17.5,-2.5,s*13.7],[21,-3.1,s*6.6]];
      panel(0x242129,shape,4,.1);
      panel(d.dark,shape.map(([x,y,z])=>[x+3.9,2+(y-2)*.81,z*.89+s*1.14]),1.1,.05);
      panel(d.bright,shape.map(([x,y,z])=>[x+4.88,2+(y-2)*.69,z*.86+s*1.35]),.85,.04);
      panel(0xffe7a1,[[26.35,4.14,s*5.2],[25.65,5.75,s*10.1],[22.86,6.9,s*15.25],[23.3,4.36,s*12.3]],.56,.04);
      sweep(0x1d1b1e,flow([[13.5,6.63,s*20.8,2.4],[4.2,6.8,s*20.7,2.6],[-7.6,8.2,s*20.15,2.7],[-17.3,7.01,s*15,2.5]],2),9,.65);
      plate(iron,7.9,7.04,s*22,3.7,1.82,1.1);
      sweep(0x4a3838,[[13,18,s*11,.24],[6,20,s*16,.48],[.1,21,s*17.2,.35]],8,.6);
      sweep(black,[[2,0,s*15,4],[9,-8,s*17,3],[15,-11,s*15,3],[14,-23,s*13,2]]);
      for(let i=0;i<4;i++)sweep(i%2?0x241e27:black,[[19,-16,s*(i*3),3],[20,-24,s*(i*3),3],[16,-32+i*.5,s*(i*3),0]],5);
    }
  }
  if(mask){
    // Dark seam-lined hood, inset face opening, tapered composite cheek plates.
    loft(d.coat,[[35,4,5,-4],[30,16,17,-7],[23,25,24,-6,0,1,1.2],[12,23,24,-11,0,.91,.75],
      [2,22,26,-13,0,.79,1.2],[-8,20,26,-16,0,.69,1.4],[-17,19,24,-16,0,.81,1.49],[-24,17,22,-13]],.65,20);
    panel(black,[[21,-4,-11],[22,-1,-3],[24,-3,0],[22,-1,3],[21,-4,11],[14,-11,16],[15,-19,9],[19,-25,0],[15,-19,-9],[14,-11,-16]],3,.085);
    for(const s of [-1,1]){
      sweep(d.coat,flow([[-14,-20,s*16,7.4],[-5,-9,s*23,7.6],[5,6,s*23,6.74],[15,17,s*17.4,7.54],[25,22,s*6,5.94],[26,21,0,4]],2),9,.88);
      sweep(0x565366,flow([[-12,-21,s*22,0],[2,-13,s*24.4,.84],[10,-3,s*24.3,1.15],[18,9,s*21.5,1.1],[26,20,s*11,.83],[29,22,0,.5]],2),7,.73);
      sweep(black,flow([[-18,-10,s*20,0],[-16,2,s*25,1.26],[-9,15,s*23,1.19],[2,24,s*20,.85],[8,29,s*13,.26]],2),7,.75);
      sweep(0x4b465a,[[0,-19,s*19,0],[-8,-9,s*25,.8],[.8,-1,s*23.6,.63],[-8,16,s*24,0]],7,.65);
      panel(0x353342,[[22,-3,s*6],[21,-5,s*12],[14.5,-9,s*18],[16.5,-14,s*17],[20,-19,s*9],[23,-17,s*5]],2.5,.09);
      for(let k=0;k<3;k++){
        const z=8.4+k*2.5;
        panel(0x12121a,[[24.2-k*.9,-8.7,s*z],[22.1-k*.8,-11.0,s*(z+2)],[21.1-k*.8,-13.6,s*(z+1)], [23.3-k*.8,-11.13,s*(z-.24)]],.8,.06);
      }
      sweep(0x25232f,flow([[24,2,0,1.1],[23.4,2.4,s*8,2.65],[17.6,4.6,s*14.8,3.1],[11,6,s*18,0]],2),9,.55);
      deform('focus',(x,y,z)=>[0,-.61*(1-Math.min(1,Math.abs(z)/16)),0],()=>{
        panel(0x58e9ef,[[26.8,1.25,s*1.25],[26.5,3.28,s*4.7],[24.65,4.0,s*10.35],[19.6,5.3,s*15.8],[23.25,2.87,s*12.0],[26.3,1.2,s*4.8]],1.45,.1);
      });
      // Dark fringe sweeps from under the hood, outside the inset lens.
      for(let k=0;k<5;k++){
        const z=s*(3+k*2.7);
        sweep(k%3===1?0x302b38:0x1b1a26,flow([[10,20,z,.6],[20.8,14.5,z,2.5],[23.1,9.5,z+s*.85,1.85],[24.5,5-k*.65,z+s*1.74,0]],2),7,.64);
      }
    }
  }
}

function jacket(id,d,{loft,oval,sweep,strap,plate,panel}){
  const big=id===2, v=id===1, scarf=id===0||id===3;
  // The jacket hangs over the waist; a wide clavicle contracts to the lumbar seam.
  loft(v?d.skin:d.coat,[[14,12,15,-1],[9,18,30,-1],[2,24,40],[ -14,29,42,1],[-26,28,39,2],[-42,24,34,0,0,.84],[-60,21,29,0,0,.9],[-73,22,29,0,0,.8],[-80,v?16:24,v?24:32,-2],[-100,v?11:22,v?14:30,-4,0,.76]],.86,18);
  if(v){
    loft(0x42223e,[[3,19,31,3],[-11,27,39,3],[-22,29,38,5],[-34,25,35,3,0,.85],[-42,25,34,0,0,.75],[-51,25,34]],.93);
    strap(black,-49,25.5,34,5);
    loft(d.coat,[[13,16,20,-3],[8,21,38,-4],[-9,26,42,-9],[-20,25,38,-9],[-42,22,38,-8],[-51,20,37,-10,0,.74]],.78);
  }
  for(const s of [-1,1]){
    if(!big){
      const color=v?d.coat:d.coat, y=v?-48:-93;
      sweep(color,[[-3,11,s*28,9],[13,0,s*31,10],[20,-16,s*26,11],[17,-39,s*25,9],[14,y,s*30,8]],9,.78);
      sweep(v?0xee5a91:d.trim,[[16,4,s*23,.9],[28,-11,s*18,1.3],[29,-20,s*19,.86],[23,-38,s*20,.98],[21,y,s*25,1]]);
      sweep(v?0xea4480:0x494557,[[0,14,s*23,7],[19,3,s*24,8],[31,-11,s*14,5],[29,-25,s*16,0]],6,.6);
      plate(glint,26,-4,23*s,1.4,1.3,1.4);
      if(!v){
        sweep(d.coat,[[3,-65,s*25,6],[-4,-84,s*30,10],[-9,-102,s*35,8],[-15,id===3?-131:-108,s*41,0]],7,.57);
      }
    }else{
      sweep(black,[[13,-44,36*s,7],[27,-15,22*s,8],[18,6,26*s,9],[0,11,27*s,8],[-22,1,26*s,9],[-24,-28,s*26,8]]);
      sweep(d.bright,[[29,-22,s*26,4],[25,-3,s*25,7],[11,11,s*27,7],[-7,13,s*26,7],[-25,3,s*25,6],[-27,-19,s*25,6]]);
      plate(iron,19,6,s*26,7,3,9);plate(black,20,8,s*26,5,2,6);
      plate(d.bright,8,-67,s*29,9,10,5);
    }
  }
  if(big){
    const skirt=[[24,-4,-18],[22,-15,-32],[24,-32,-26],[28,-37,-11],[29,-36,13],[23,-28,29],[21,-12,31],[25,-3,16]];
    panel(0x231f24,skirt,6,.07);
    panel(d.bright,skirt.map(([x,y,z])=>[x+5,-17+(y+17)*.89,z*.9]),4,.07);
    panel(d.dark,[[28,-7,-15],[31,-8,-12],[33,-13,12],[29,-12,24],[28,-6,15]],2,.08);
    for(let k=0;k<5;k++)plate(black,33,-26,8-k*4,2.1,2.6,1.25);
    for(let i=0;i<2;i++) plate(black,21,-48-i*13,0,4,6,18);
    for(const s of [-1,1]){
      sweep(0x28242b,flow([[-21,8,s*27,5.6],[-27,-13,s*22,6],[-30,-31,s*14,6.32],[-23,-50,-s*5,6],[-23,-67,-s*22,4.1]],2),8,.82);
      sweep(d.dark,[[-23,10,s*22,2.3],[-28,-18,s*17,1.7],[-31,-33,s*9,1.45],[-25,-50,-s*9,1.2]],7,.72);
      plate(iron,-31,-23,s*16,2.9,4.2,4.9,.12);
      plate(black,-33,-23,s*16,1,2.6,3.2,.15);
    }
    panel(d.dark,[[-28,0,-15],[-29,-10,-22],[-29,-24,-19],[-29,-32,-9],[-29,-32,9],[-29,-24,19],[-29,-10,22],[-28,0,15]],3,.09,-1);
    panel(d.bright,[[-30,-5,-11],[-31,-11,-16],[-31,-21,-12],[-31,-24,0],[-31,-21,12],[-31,-11,16],[-30,-5,11]],1.65,.12,-1);
    for(let k=0;k<3;k++)plate(0x382a23,-33,-10-k*4,0,1.8,1,8.8,.21);
  }
  if(scarf){
    const c=id===3?0x0c818a:0xef4b0a;
    for(let k=0;k<3;k++){
      const y=13-6*k,x=k*4;
      loft(k===0?d.dark:c,[[y+6,23,25,x,0,1.3],[y+3,25,26,x,0,1,.55],[y-4,24,24,x,0,.73,1.1],[y-9,22,24,x,0,.52]],.93,17);
    }
    sweep(c,[[15,14,-16,6],[26,1,-7,9],[30,-14,2,9],[28,-29,12,6],[23,-47,22,0]],8,1.6);
  }
  if(id===3){
    sweep(black,[[-1,5,-34,5],[21,-13,-29,6],[32,-28,-12,6],[23,-49,14,5],[12,-70,29,5]]);
    plate(iron,27,-18,-24,5,6,7);
    sweep(black,flow([[-7,7,-31,4.4],[-22,-11,-23,4.85],[-27,-28,-7,5.25],[-23,-53,12,4.7],[-18,-75,23,4]],2),9,.72);
  }
  strap(black,-78,25,33,12);plate(d.trim,24,-78,2,3.5,6.2,9);plate(black,26,-78,2,2.7,4.1,6.3);
}

function arm(id,d,upper,{loft,sweep,strap,plate}){
  const jacketed=id===1||id===3;
  if(upper) {
    loft(jacketed?d.coat:d.skin,[[17,5,6],[15,12,11],[9,18.4,17.5],[1,20.4,20.2],[-10,21,19.7,0,0,1.06],[-17,20,18,-1],[-24,16.3,16.1,-1,0,.84],[-36,17.7,17.1,1],[-47,18,16,1.8],[-57,14,13,-1,0,.85],[-65,12,12,-2],[-72,8,9,-1,0,.68],[-76,3,3]],.97);
    if(jacketed){
      for(let k=0;k<3;k++)strap(k===1?d.coat: id===1?0x81204e:0x292837,-44-6*k,20.5-k,19-k,7);
      sweep(id===1?0xe96497:0x605971,[[1,15,10,.2],[0,3,21,1],[-2,-12,20,1.1],[1,-24,17,.81],[2,-46,16,.7]]);
      if(id===3){plate(black,2,-24,16,10,10,3);plate(d.trim,2,-18,19,8,1,1);}
    }else{
      // Origin and insertion of the deltoid, biceps and triceps are offset.
      sweep(d.skin,[[6,-14,3,8],[7,-26,4,10],[8,-37,4,11],[7,-47,4,10],[2,-62,3,2]],9);
      sweep(d.skin,[[-10,-4,3,7],[-10,-17,5,10],[-8,-33,6,10],[-9,-48,6,7],[-8,-55,2,1]],9);
      sweep(id===2?0xb77449:0xeaa475,[[-1,11,13,0],[4,3,20,1.6],[4,-8,20,1.2],[2,-17,18,0]],6);
      sweep(d.shadow,[[-12,-8,15,0],[-9,-18,17,.64],[-5,-24,16,.55],[1,-26,16,0]],5);
      sweep(d.shadow,[[15,-13,12,0],[11,-23,13,.65],[4,-32,17,.4],[0,-40,16,0]]);
    }
  }else {
    loft(d.skin,[[10,6,6],[6,11,11],[0,12.5,12.5,0,0,.9],[-11,15.7,15.7,1],[-21,15.8,15.1,1.4],[-32,14,12.8,2],[-52,9,10],[-62,8,9],[-69,7,8]],.97);
    sweep(d.skin,[[10,-2,0,3],[10,-15,4,6],[9,-24,5,6],[7,-41,5,3],[5,-53,2,0]],7);
    sweep(id===2?0xc58051:0xdb916c,[[5,-6,13,0],[6,-15,15,.85],[6,-23,14,.8],[5,-32,12,.7],[7,-42,9,0]],6);
    sweep(d.shadow,[[-6,-12,13,0],[-4,-26,14,.76],[-2,-34,12,.6],[-4,-41,9,0]],5);
    if(id===3)strap(d.coat,-3,15,15,16);
    strap(black,-55,12.1,12.3,24);
    for(let i=0;i<3;i++)strap(i===1||id===3?coal:d.dark,-47-i*7,12.8-i*.2,13-i*.2,6.5);
    strap(id===3?d.trim:d.bright,-50,12.8,13.2,1.85);
    if(id===2||id===3){plate(iron,1,-55,12,6,5.7,1.8);plate(black,1,-55,13,4,3.5,1.6);}
  }
}
function glove(id,d,{loft,sweep,plate,strap}){
  const c=id===2?d.bright:id===1?d.dark:coal;
  loft(c,[[6,8,9],[0,11,11],[-11,13,13,1],[-21,13,13,2],[-27,10,10,2],[-29,7,8,2]],.62,12);
  strap(black,0,12,12,5);
  for(let k=0;k<4;k++){
    const x=10-6*k;
    sweep(id===2?d.dark:0x302632,[[x,-13,8,3],[x,-21,9,4],[x,-26,6,3.6],[x,-28,0,3.65],[x,-25,-5,2.8]],7);
    sweep(id===2?d.bright:id===3?0x58464b:d.skin,[[x,-26,4,3],[x,-29,0,3.1],[x,-26,-6,2.7]],6);
  }
  plate(c,1,-15,11,10,6,3);strap(d.dark,-4,12,13,4);
  for(let k=0;k<4;k++)plate(id===2?d.dark:0x534052,8-k*4.5,-18,14.2,1.6,2.1,.6);
  sweep(c,[[5,-6,-5,6],[12,-10,-4,6],[15,-16,-4,5],[12,-22,-6,3.6]],9);
}
function cargo(id,d,s,{loft,sweep,plate,panel,strap}){
  const fat=[1.04,.92,1.03,.98][id],fold=[1.22,.62,.80,1.1][id];
  const z=21.5*s*fat;
  const seam=id===1?0x7f5166:id===2?0x6b5d54:0x5f5461;
  sweep(seam,flow([[14,-1,z*.79,.26],[14,-13,z*.82,.74],[13.5,-29,z*.92,.75],[13,-46,z*.77,.7],[12,-61,z*.75,.61],[9,-76,z*.73,.1]],2),6,.66);
  sweep(0x27212b,flow([[10,-52,z*.74,0],[6,-55,z*.83,1.2],[-3,-60,z*.88,1.13],[-10,-61,z*.78,.17]],2),6,.56);
  if(id===0){
    // Bulky gusseted utility pouch with split flap and hand-riveted seam.
    sweep(0x24232b,flow([[-6,-9,z*.94,0],[-10,-25,z,7],[-11,-39,z*1.08,7.1],[-12,-55,z,.5]],2),8,.81);
    plate(0x433a42,-8,-34,z*1.03,11,17,5,.18);
    plate(0x53434a,-8,-19,z*1.15,12,5,3,.18);
    sweep(d.trim,[[-19,-20,z*1.21,.56],[-12,-23,z*1.25,.62],[-1,-23,z*1.24,.72],[3,-20,z*1.18,.49]],6,.58);
    plate(d.trim,-9,-24,z*1.28,1.4,1.25,.8);
  }else if(id===1){
    // Lighter split-panel cargo with a flat zipper, pink accent and fabric loop.
    sweep(0x4b384d,flow([[13,-5,z*.9,0],[10,-15,z*1.02,3.8],[1,-29,z*1.09,4.3],[-7,-39,z,2]],2),7,.55);
    sweep(d.bright,[[12,-15,z*1.09,.53],[6,-22,z*1.19,.75],[.4,-29,z*1.16,.61],[-4,-33,z*1.08,.45]],6,.8);
    sweep(0xc899a9,[[9,-20,z*1.17,.66],[9,-23,z*1.2,.57]],6);
    strap(0x2d2431,-45,21*fat,21.5*fat,4.3);
    plate(0xa67a87,-5,-45,z*1.05,3.75,3.25,1.5);plate(0x2a222d,-5,-45,z*1.114,2.25,2.05,1.17);
  }else if(id===2){
    // Thicker armored cargo, contrasting twin webbing lines.
    plate(black,-1,-26,z,13,19,4.9,.20);plate(0x574950,-1,-27,z*1.14,11.55,14.2,3.6,.20);
    strap(d.dark,-38,22.75,23.2,4.1);strap(black,-46,21.5,21.75,4.3);
    plate(0xb38b5b,-6,-39,z*1.18,4,3.61,1.6);plate(black,-6,-39,z*1.252,2.65,2.29,.85);
    sweep(0xa08759,[[-11,-15,z*1.28,.7],[.0,-17,z*1.31,.9],[11,-15,z*1.24,.57]],6,.8);
  }else{
    // Rei's wrap buckles sit on crossed straps rather than the other cargo silhouette.
    sweep(0x25252e,flow([[-12,-9,z*.92,1.3],[-3,-21,z*1.06,2.65],[4,-33,z*1.04,3.1],[11,-49,z*.85,1.72]],2),7,.69);
    sweep(0x6d6978,[[-11,-10,z,.55],[-6,-19,z*1.14,.67],[1,-28,z*1.19,.8],[6,-40,z*.99,.55]],6,.7);
    plate(0x282b3a,-7,-34,z*.95,8,17,3,.3);
    sweep(d.dark,[[-14,-30,z*1.08,0],[-7,-30,z*1.22,.86],[1,-28,z*1.11,0]],6,.59);
    plate(d.trim,1,-24,z*1.21,4.7,3.4,1.35,.25);plate(black,1,-24,z*1.262,3.0,2.0,1.03,.31);
  }
}
function greave(id,d,s,{loft,plate,sweep,strap,panel}){
  sweep(0x605565,[[10,-7,s*14,.2],[7,-15,s*17,.76],[5,-27,s*16,.8],[3,-40,s*15,.3]],7,.6);
  if(id===0){
    sweep(0x76606b,flow([[10,-18,s*16,0],[6,-22,s*18,1],[-1,-25,s*18,.89],[-9,-28,s*13,0]],2),8,.69);
    sweep(d.trim,[[11,-39,s*11,0],[4,-40,s*16,.48],[-3,-43,s*16,.64],[-10,-46,s*9,0]],7,.69);
    strap(0x25212a,-49,14.85,14.9,6.5);
  }
  if(id===1){
    strap(0x332a36,-51,14.3,14.64,5.5);
    sweep(0x602b49,[[2,-7,s*15,.36],[-2,-25,s*15.6,.67],[-4,-38,s*15.9,.66],[-4,-51,s*14.6,.22]],6,.64);
  }
  if(id===2){
    strap(black,-31,17.5,17.95,5.1);
    panel(black,[[12,13,-8],[14,10,-13],[15,-9,-12],[14,-18,-6],[14,-16,8],[14,-5,14],[12,11,11]],6,.12);
    panel(0x695340,[[17,10,-8],[19,7,-10],[20,-6,-9],[18,-12,-5],[18,-12,6],[18,-2,10],[17,8,9]],2.5,.18);
    sweep(d.bright,flow([[1,2,15*s,1.63],[-3,-12,17*s,1.5],[-5,-26,17.7*s,1.5],[-5,-31,16.4*s,0]],2),8,.71);
  }
  if(id===3){
    panel(black,[[13,12,-4],[12,8,-11],[15,-4,-9],[17,-17,-4],[17,-17,5],[15,-4,10],[12,8,11]],6,.10);
    panel(0x3b3b4d,[[17.5,9,-4],[17,5,-8],[19,-4,-5.3],[21,-13,0],[19,-4,6],[17,5,8]],2.1,.13);
    sweep(d.dark,flow([[3,1,15*s,.74],[.6,-13,16.8*s,1.51],[-2.3,-26,17.0*s,1.29],[-4,-38,16.3*s,0]],2),7,.67);
    for(let k=0;k<3;k++)strap(k===1?0x3a3846:0x25232d,-39-k*7.8,16-k*1.31,16.8-k*1.45,3.55);
  }
}
function shoe(id,d,s,{loft,sweep,strap,plate}){
  // Curved heel cup, broad toe and flat negative-Y outsole. Origin = ankle.
  const v=id===1,h=v?12:id===3?30:23;
  loft(coal,[[h,13,13,-1],[h-5,14,14,-1],[6,14,14,-2],[0,17,14,1],[-4,25,14,9],[-6,29,14.6,13],[-11,30,15,14],[-14,30,15,14]],.71,16);
  loft(sole,[[-10,29,15,14],[-12,31,16,14],[-16,31,16,14],[-17,30,15,14]],.61,16);
  loft(v?d.bright:id===3?iron:0x8c715f,[[-11,31.45,16.4,14],[-12.8,31.45,16.4,14]],.59,16);
  if(!v)for(let k=0;k<2;k++){
    const y=h-4-k*8;
    strap(id===0?0x9f3f19:0x392f37,y,16.5,16.6,6,-1);
    plate(d.trim,4,y,16.7*s,3.5,3.4,1.1);plate(black,4,y,17.65*s,1.9,2,1);
  }
  for(let i=0;i<4;i++){
    const x=15+4*i,y=4-i*2.0;
    sweep(v?d.bright:d.trim,[[x-3,y-4,-13,1.15],[x,y-2,-8,1.15],[x+1,y,0,1.3],[x,y-2,8,1.15],[x-3,y-4,13,1.15]],5);
  }
  for(let i=0;i<7;i++)plate(black,-12+8*i,-15,0,2.2,2,14.4);
  if(v)sweep(d.bright,[[-12,5,12*s,1.6],[1,0,14*s,2.6],[11,-5,15*s,2.7],[27,-9,14*s,0]],6);
}

// Re-dye strong fabric/armor colors rather than changing skin tones or
// swapping the fighter's identifiable design. Locks, metal and trim keep
// independent hues and brightness. Generated only at mesh creation.
function paletteVariant(T,id,d){
  const tint=new T.Color(), memo=new Map(),hsl={};
  const skin=new Set([d.skin,d.shadow,0xb77449,0xeaa475,0xc58051,0xdb916c,0x873828,0x562823,0xad174e,0x922743,0x694133,0xd15168,0x995b46,0x402529,0xc2a48b]);
  const hue=[.60,.07,.52,.77][id];
  return c=>{
    if(skin.has(c))return c;
    if(memo.has(c))return memo.get(c);
    tint.setHex(c).getHSL(hsl);
    const {h,s,l}=hsl;
    const hot=id===0?h<.115:id===1?h>.76:id===2?h>.06&&h<.2:h>.38&&h<.61;
    if(!hot||s<.34||l<.045)return c;
    tint.setHSL(hue,.66+.29*s,Math.min(.8,l*.92+.052));
    const a=tint.getHex();memo.set(c,a);return a;
  };
}

function stream(T,root,mat,id,k,recolor) {
  const geo=new T.BufferGeometry(),n=15, count=6,verts=new Float32Array(n*count*3),indices=[],colors=[],uv=[];
  const co=new T.Color(recolor(id===0?0xff550d:0x23bfc6));
  for(let i=0;i<n;i++)for(let j=0;j<count;j++){
    const a=i*count+j, b=i*count+((j+1)%count);
    if(i<n-1)indices.push(a,b,a+count,b,b+count,a+count);
    const f=[1.33,.97,.57,.98,1.2,.78][j]*(k?.69:1);
    colors.push(co.r*f,co.g*f,co.b*f);uv.push(j/count,i/4);
  }
  const attribute=new T.BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',attribute);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const cloth=new T.Mesh(geo,mat);cloth.name='scarf-tail-'+k;cloth.frustumCulled=false;root.add(cloth);
  return function update(chain,C,H,time) {
    const tilt=Math.atan2(C[0]-H[0],C[1]-H[1]);
    const x=C[0]+15*Math.sin(tilt)-10,y=C[1]+15*Math.cos(tilt),z=C[2]-13;
    for(let i=0;i<n;i++)for(let j=0;j<count;j++){
      const a=TAU*j/count,u=i/(n-1),p=chain[i],q=chain[Math.max(0,i-1)];
      const angle=.49*Math.sin(7.2*u-4.6*time+k),w=Math.cos(a)*Math.cos(angle)*(.77+.055*Math.cos(15*u-8*time));
      const notch=i===n-1&&(j===2||j===4)?.75:0;
      attribute.setXYZ(i*count+j,x+p.x+(q.x-p.x)*notch+p.nx*w,
        Math.max(1.8,y-p.y-(q.y-p.y)*notch-p.ny*w),
        z+u*(13*Math.sin(5*u-3*time+k)-k*6)+Math.sin(angle)*Math.cos(a)*8+Math.sin(a)*(.88+.30*Math.sin(19*u-7*time)));
    }
    attribute.needsUpdate=true;geo.computeVertexNormals();
  };
}

// One batched deformation mesh for cuffs, elbows, knee cloth and shoulder
// inserts. Quadratic axis bends inside the joint while outer folds fan out.
// Rigid details are still rigid (glove plates, hard buckles, kneepads).
function articulatedSeams(T,root,material,id,d,recolor){
  const rings=7, radial=12, offsets=radial+1;
  const geo=new T.BufferGeometry(),idx=[],colors=[],uv=[];
  const shoulder=id===1||id===3?d.coat:d.skin;
  const elbows=id===1||id===3?[d.coat,d.skin]:[d.skin,d.skin];
  const specs=[
    [elbows[0],elbows[1],12.5,11.8,13,14],
    [elbows[0],elbows[1],12.5,11.8,13,14],
    [shoulder,shoulder,17.6,16.5,17,16],
    [shoulder,shoulder,17.6,16.5,17,16],
    [d.pants,d.pants,20.7,21.2,20,23],
    [d.pants,d.pants,20.7,21.2,20,23],
  ];
  const buf=new T.BufferAttribute(new Float32Array(specs.length*rings*offsets*3),3).setUsage(T.DynamicDrawUsage);
  for(let k=0;k<specs.length;k++){
    const hi=new T.Color(recolor(specs[k][0])),lo=new T.Color(recolor(specs[k][1])), c=new T.Color();
    for(let i=0;i<rings;i++)for(let j=0;j<=radial;j++){
      const u=i/(rings-1),angle=TAU*j/radial;
      const c0=k*rings*offsets+i*offsets+j,b=c0+offsets;
      if(i<rings-1&&j<radial)idx.push(c0,c0+1,b,b,c0+1,b+1);
      c.copy(hi).lerp(lo,Math.max(0,Math.min(1,(u-.2)*1.65)));
      const value=.93+.06*Math.cos(angle)+.023*Math.cos(angle*3+i);
      colors.push(c.r*value,c.g*value,c.b*value);
      uv.push(j/radial*2,u);
    }
  }
  geo.setAttribute('position',buf);geo.setIndex(idx);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mesh=new T.Mesh(geo,material);mesh.name='Flexing sleeve & joint envelopes';mesh.frustumCulled=false;
  root.add(mesh);
  const a=new T.Vector3(),b=new T.Vector3(),k0=new T.Vector3(),start=new T.Vector3(),end=new T.Vector3(),
    forward=new T.Vector3(),across=new T.Vector3(),depth=new T.Vector3(),v=new T.Vector3(),p=new T.Vector3();
  const front=new T.Vector3(0,0,1),up=new T.Vector3(0,1,0),left=new T.Vector3();
  function bend(key,base,joint,tip,bulk){
    const [,,radius,width,from,to]=specs[key];
    k0.fromArray(joint);
    a.copy(k0).sub(base.isVector3?base:left.fromArray(base)).normalize();
    b.fromArray(tip).sub(k0).normalize();
    start.copy(k0).addScaledVector(a,-from);
    end.copy(k0).addScaledVector(b,to);
    const flex=Math.max(0,1-a.dot(b));
    for(let i=0;i<rings;i++){
      const u=i/(rings-1),v0=1-u;
      p.copy(start).multiplyScalar(v0*v0).addScaledVector(k0,2*u*v0).addScaledVector(end,u*u);
      forward.copy(a).multiplyScalar(v0*from).addScaledVector(b,u*to).normalize();
      if(forward.lengthSq()<1e-5)forward.copy(a.lengthSq()>.5?a:up);
      across.crossVectors(front,forward);
      if(across.lengthSq()<.045)across.crossVectors(up,forward);
      across.normalize();depth.crossVectors(forward,across).normalize();
      const flare=(1+(.04*flex-.03)*Math.sin(Math.PI*u))*bulk;
      for(let j=0;j<=radial;j++){
        const t=TAU*j/radial;
        const wrinkle=key<2?.31:key>5?.64:.61;
        const edge=wrinkle*Math.sin(2.5*Math.PI*u+2*t)*Math.sin(Math.PI*u)*flex;
        v.copy(p).addScaledVector(across,(radius*flare+edge)*Math.cos(t)).addScaledVector(depth,(width*flare+edge)*Math.sin(t));
        buf.setXYZ(key*rings*offsets+i*offsets+j,v.x,v.y,v.z);
      }
    }
  }
  const clavicle=new T.Vector3(),seat=new T.Vector3();
  return(p)=>{
    const j=p.j;
    for(let i=0;i<2;i++){
      const a=i?p.farShoulder:p.nearShoulder,h=i?p.farHip:p.nearHip, elbow=j[i?3:5], knee=j[i?7:9];
      const upperBulk=id===2?1.29:d.width;
      bend(i,a,elbow,j[i?4:6],upperBulk);
      clavicle.fromArray(j[1]).lerp(left.fromArray(a),.43);
      bend(i+2,clavicle,a,elbow,upperBulk);
      seat.fromArray(j[0]).lerp(left.fromArray(h),.34);seat.y+=6;
      bend(i+4,seat,h,knee,d.width*(id===1?.92:1));
    }
    buf.needsUpdate=true;geo.computeVertexNormals();
  };
}

// Deforming garment skin on the same anatomical rig used by all the
// original poses. Each leg has one continuous indexed outer surface from
// thigh to cuff, including a knee blend zone; its details remain rigid.
const clothRows=[
  // Normalized distance, sagittal width, lateral width, y-shape, wear/fold weight.
  [-.19,11,12,0,.0],[-.12,20,20,0,.2],[.015,24,22.5,1,.3],[.18,24.5,22.7,1,.25],
  [.35,23.1,21.5,1,.45],[.53,21.7,20.8,.7,.53],[.69,20.2,19.4,.4,.84],[.83,17.6,17.1,.3,1.1],[.94,17.35,16.6,0,.75],
  [1.04,17.4,16.8,.4,.51],[1.17,17.6,16.4,-1,.78],[1.29,18.35,16.3,-2,.78],[1.42,17.6,16.3,-2,1.15],
  [1.55,16.4,15.1,-1,.92],[1.68,13.7,13.3,-.5,.57],[1.78,12.1,11.7,0,.27],[1.85,10.6,10.1,.1,.04],
  [1.95,9.4,9.1,0,0],[2.055,8.85,8.8,0,0],
];
function movingTrousers(T,root,mat,id,d){
  const n=16,r=clothRows.length,v=n+1,offset=r*v,idx=[],colors=[],uv=[];
  const geo=new T.BufferGeometry(),attr=new T.BufferAttribute(new Float32Array(2*offset*3),3).setUsage(T.DynamicDrawUsage);
  const tpl=new T.Color(d.pants),skin=new T.Color(d.skin),c=new T.Color();
  const taper=[1.026,.93,1.04,.96][id], crinkle=[1.35,.68,.94,1.26][id];
  for(let k=0;k<2;k++)for(let i=0;i<r;i++)for(let j=0;j<=n;j++){
    const az=j/n*TAU,u=clothRows[i][0];
    const a=k*offset+i*v+j,b=a+v;
    if(i<r-1&&j<n)idx.push(a,a+1,b,b,a+1,b+1);
    c.copy(id===1&&i>15?skin:tpl);
    const shade=.93+.081*Math.cos(az)+.028*Math.sin(i*1.16+az*3)*crinkle;
    colors.push(c.r*shade,c.g*shade,c.b*shade);
    uv.push(j/n*2,u*1.4);
  }
  geo.setAttribute('position',attr);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  const mesh=new T.Mesh(geo,mat);mesh.name='Continuous trouser skin';mesh.frustumCulled=false;
  root.add(mesh);
  const h=new T.Vector3(),knee=new T.Vector3(),ankle=new T.Vector3(),axis=new T.Vector3(),pos=new T.Vector3(),
    q0=new T.Quaternion(),q1=new T.Quaternion(),q=new T.Quaternion(),yaw=new T.Quaternion(),up=new T.Vector3(0,1,0),roll=new T.Euler(0,0,0,'ZXY'),
    dir=new T.Vector3(),x0=new T.Vector3(),left=new T.Vector3();
  const aim=(from,to,t,q)=>{
    dir.copy(to).sub(from);const len=dir.length()||1;
    roll.set(-Math.asin(Math.max(-1,Math.min(1,dir.z/len))),0,Math.atan2(dir.x,-dir.y),'ZXY');
    q.setFromEuler(roll).multiply(yaw.setFromAxisAngle(up,t));
  };
  return p=>{
    for(let side=0;side<2;side++){
      const j=p.j,boot=side?p.farFoot:p.nearFoot;
      h.fromArray(side?p.farHip:p.nearHip);knee.fromArray(j[side?7:9]);ankle.fromArray(j[side?8:10]);
      aim(h,knee,boot.yaw*.45,q0);aim(knee,ankle,boot.yaw*.76,q1);
      for(let i=0;i<r;i++){
        const [t,rx,rz,bias,fold]=clothRows[i];
        const m=Math.max(0,Math.min(1,(t-.80)/.43));q.copy(q0).slerp(q1,m*m*(3-2*m));
        if(t<1)axis.copy(h).lerp(knee,t);else axis.copy(knee).lerp(ankle,t-1);
        x0.set(1,0,0).applyQuaternion(q);left.set(0,0,1).applyQuaternion(q);
        for(let j=0;j<=n;j++){
          const a=j/n*TAU,crease=fold*Math.sin(3*a+i*1.63)*crinkle;
          pos.copy(axis).addScaledVector(x0,bias+(rx*taper+crease)*d.width*Math.cos(a))
            .addScaledVector(left,(rz*taper+crease*.85)*d.width*Math.sin(a));
          attr.setXYZ(side*offset+i*v+j,pos.x,pos.y,pos.z);
        }
      }
    }
    attr.needsUpdate=true;geo.computeVertexNormals();
  };
}

function handClosure(T,mesh){
  // Deform the solid knuckles slightly in open-palm, hit and victory poses.
  // The wrist and guard position remain the fixed gameplay anchors.
  const g=mesh.geometry,attr=g.getAttribute('position'),rest=attr.array.slice();
  attr.setUsage(T.DynamicDrawUsage);
  let previous=-1;
  return open=>{
    open=Math.round(open*48)/48;
    if(open===previous)return;
    previous=open;
    for(let i=0;i<attr.count;i++){
      const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2];
      const distal=Math.max(0,Math.min(1,(-y-14)/16));
      const a=distal*open*.51,cy=y+15;
      attr.setXYZ(i,x+Math.sign(x-1)*distal*open*.55,cy*Math.cos(a)-z*Math.sin(a)-15,cy*Math.sin(a)+z*Math.cos(a));
    }
    attr.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
  };
}

export function createFighterModel(T,id=0,alt=false){
  const d=designs[id], form=figure[id], root=new T.Group(),w=d.width;
  root.name=d.name;
  const cloth=wornCloth(T);
  const recolor=alt?paletteVariant(T,id,d):c=>c;
  const mat=new T.MeshStandardMaterial({map:cloth,vertexColors:true,roughness:.71,metalness:.055,side:T.DoubleSide});
  const mainTint=id===2?d.bright:d.coat;
  const accent=applySheetSurface(T,new T.MeshStandardMaterial({color:mainTint,vertexColors:true,roughness:id===2?.42:.61,metalness:id===2?.48:.12,side:T.DoubleSide}),id);
  mat.onBeforeCompile=accent.onBeforeCompile=ink;
  if(alt){
    accent.onBeforeCompile=shader=>{
      ink(shader);
      // Re-dye the reference swatch while preserving texture and worn detail.
      const hue=new T.Color([0x8dacf9,0xe58427,0x50beca,0x8e78d5][id]);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        #ifdef USE_MAP
          float dye = max(.015, dot(diffuseColor.rgb,vec3(.36,.5,.14)));
          diffuseColor.rgb = min(vec3(1.),dye*(vec3(.25)+vec3(${hue.r.toFixed(5)},${hue.g.toFixed(5)},${hue.b.toFixed(5)})*2.));
        #endif
      `);
    };
    accent.customProgramCacheKey=()=>`Rift alternate cloth ${id}`;
  }
  const add=(name,draw,parent=root,sheet=false)=>{
    const part=sculpt(T,mat,name,draw,sheet?accent:null,mainTint,recolor);parent.add(part);return part;
  };
  const torso=add('Jacket',fn=>jacket(id,d,fn),root,true);
  const hips=add('Pelvis',({loft})=>loft(d.pants,[[20,21,28],[10,25,34],[0,26,37],[-14,23,33],[-22,18,24],[-25,10,13]],.8));
  const neck=add('Neck',({loft})=>loft(id===3?black:d.skin,[[6,13,15],[0,14,16],[-18,12,14],[-32,14,16],[-40,19,24]],1));
  const head=add('Head',fn=>face(id,d,fn));
  const locks=[];
  if(id===1)for(let i=0;i<8;i++){
    const side=i%2?-1:1,z=(i-3.5)*2.55,k=Math.sin(i*2),offset=Math.cos(i*4);
    const lock=add('Ponytail-'+i,({sweep})=>{
      const dark=[0x2b1629,0x6e1846,0x38162f,0x531d3e,0x37172f,0x952452,0x46253c,0x572845][i];
      const strand=[[1,1,0,3.4,.71],[-11,8+k*3.6,z*.75,6.6,.86],[-22,6+k*7,z*1.18,6.7],
        [-30,-12+k*8,z*1.5+side*1.7,5.95],[-31,-26+k*10,z*1.85,5.3],[-27,-41+k*13,z*1.65+offset*2,4.05],
        [-31,-59+k*11,z*1.94,3.61],[-27,-69+k*15,z*2.08,2.23],[-36,-82+k*12,z*2.16+side*3.2,0]];
      sweep(dark,flow(strand,2),9,.8);
      if(i%2===0){
        const glimmer=i<3?0xa8325e:0x702e56;
        sweep(glimmer,flow(strand.slice(1,-1).map(([x,y,z,r],k)=>[x-1,y,z+side*r*.79,k===0?.23:.7]),2),6,.65);
      }
    },head);
    lock.position.set(-20,21,0);locks.push(lock);
  }
  const trails=id===0||id===3?[0,1].map(k=>stream(T,root,mat,id,k,recolor)):[];
  const flexSeams=articulatedSeams(T,root,mat,id,d,recolor);
  const lowerCloth=movingTrousers(T,root,mat,id,d);
  const sides=[1,-1].map(s=>{
    const label=s===1?'Near ':'Far ';
    const fist=add(label+'hand',fn=>glove(id,d,fn));
    return {
      arm:add(label+'upper arm',fn=>arm(id,d,true,fn),root,id===1||id===3),
      fore:add(label+'forearm',fn=>arm(id,d,false,fn)),
      fist,close:handClosure(T,fist),
      thigh:add(label+'thigh',fn=>cargo(id,d,s,fn)),
      calf:add(label+'shin',fn=>greave(id,d,s,fn)),
      boot:add(label+'shoe',fn=>shoe(id,d,s,fn)),
    };
  });
  const tip=new T.Vector3(),axis=new T.Vector3(0,1,0),q=new T.Quaternion();
  function bone(o,p,b,len,radius,yaw=0){
    o.position.fromArray(p);tip.fromArray(b).sub(o.position);
    const h=tip.length(),angle=Math.atan2(tip.x,-tip.y);
    o.rotation.set(-Math.asin(Math.max(-1,Math.min(1,tip.z/(h||1)))),0,angle,'ZXY');
    if(yaw)o.quaternion.multiply(q.setFromAxisAngle(axis,yaw));
    o.scale.set(radius,Math.max(.26,h/len),radius);
  }
  const fallback={},wristHinge=new T.Vector3(0,0,1);
  const secondary={t:NaN,tilt:0,rate:0,yaw:0,yawRate:0};
  function update(p,time=0,f=fallback){
    const dt=Math.min(1/24,Math.max(0,time-secondary.t)),load=Math.max(0,p.drive||0),shock=p.recoil||0;
    const velocity=(f.vx||0)*(f.facing||1),targetTilt=Math.max(-.6,Math.min(.6,-velocity*.067))-.21*load+.27*shock;
    const targetYaw=(p.torsoYaw-1.13)*.68;
    if(!Number.isFinite(dt)||time-secondary.t>.16||secondary.t>time){
      secondary.rate=secondary.yawRate=0;secondary.tilt=targetTilt;secondary.yaw=targetYaw;
    }else{
      secondary.rate+=((targetTilt-secondary.tilt)*99-secondary.rate*15)*dt;
      secondary.yawRate+=((targetYaw-secondary.yaw)*72-secondary.yawRate*13)*dt;
      secondary.tilt+=secondary.rate*dt;secondary.yaw+=secondary.yawRate*dt;
    }
    secondary.t=time;
    const j=p.j,[H,C,N]=j;
    const lean=Math.atan2(C[0]-H[0],C[1]-H[1]);
    bone(torso,C,H,96,w,p.torsoYaw-Math.PI*.5);
    hips.position.fromArray(H);hips.rotation.set(0,p.hipYaw-Math.PI*.5,-lean*.63,'ZYX');hips.scale.set(w,1,w);
    bone(neck,N,C,39,w);
    head.position.fromArray(N);head.position.y+=id===2?7:3;
    head.rotation.set(0,(p.headYaw-Math.PI*.5)*.63-(id===3?.33:id===2?.18:.13), -lean*(f.pose==='down'?.95:.31)-.048+shock*.11,'ZYX');
    head.scale.fromArray(form.head);
    // A short asymmetric blink cycle; the eyelids/mouth are actual local
    // vertex morphs and run independently of the body/spine pose.
    if(head.morphTargetDictionary){
      const phase=(time+id*.63)%3.6, blink=Math.max(0,1-Math.abs(phase-2.41)/.085);
      const exert=Math.min(1,.74*load+.65*shock+(f.pose==='guard'?.15:0));
      const channels={blink:Math.min(1,blink+.54*shock),strainBrow:exert,effort:exert,focus:Math.min(1,.75*load+.55*shock)};
      for(const key in channels){const m=head.morphTargetDictionary[key];if(m!==undefined)head.morphTargetInfluences[m]=channels[key];}
    }

    flexSeams(p);lowerCloth(p);
    for(let i=0;i<2;i++){
      const o=sides[i],elbow=j[i?3:5],wrist=j[i?4:6],knee=j[i?7:9],ankle=j[i?8:10];
      const foot=i?p.farFoot:p.nearFoot;
      const r=id===2?1.29:w;
      bone(o.arm,i?p.farShoulder:p.nearShoulder,elbow,65,r);
      bone(o.fore,elbow,wrist,64,r*form.fore);
      o.fist.position.fromArray(wrist);o.fist.quaternion.copy(o.fore.quaternion);
      const wristTurn=(i?-1:1)*((id===1?.2:.11)+.21*load+.16*shock);
      o.fist.quaternion.multiply(q.setFromAxisAngle(axis,wristTurn)).multiply(q.setFromAxisAngle(wristHinge,-.09*load+.16*shock));
      o.fist.scale.setScalar(r*form.hand);
      o.close(f.pose==='throw'?.5+.37*load:f.pose==='down'?.76:f.pose==='win'?.1:.47*shock);
      bone(o.thigh,i?p.farHip:p.nearHip,knee,73,w,foot.yaw*.45);
      bone(o.calf,knee,ankle,74,w*form.lowerLeg,foot.yaw*.76);
      o.boot.position.fromArray(ankle);
      o.boot.rotation.set(0,foot.yaw,foot.pitch,'YXZ');o.boot.scale.set(w*form.toe,1,w*form.heel);
    }
    for(let i=0;i<locks.length;i++){
      locks[i].rotation.z=secondary.tilt*(.85+i*.045)+.055*Math.sin(time*5+i*.73);
      locks[i].rotation.x=secondary.yaw+.07*Math.cos(time*3+i*.45);
    }
    if(trails.length){
      const chains=sampleScarf(id,f,p.t??(f.pose==='down'?Math.min(1,(f.poseFrames||0)/28):0),time);
      for(let i=0;i<2;i++)trails[i](chains[i],C,H,time);
    }
  }
  return {root,plants:{},update,dispose(){root.traverse(o=>o.geometry?.dispose());mat.dispose();cloth.dispose();accent.dispose();}};
}


