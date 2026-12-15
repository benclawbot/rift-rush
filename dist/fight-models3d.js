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
    roughnessFactor = mix(roughnessFactor,.48,warmSkin);
  `).replace('#include <opaque_fragment>',`
    float edge = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float band = smoothstep(-.23, -.12, normal.y - .22*normal.x);
    outgoingLight *= mix(.73,1.05,band);
    float edgeLit = smoothstep(.18,.86,normal.y+.35*abs(normal.x));
    outgoingLight += vec3(.32,.27,.38) * smoothstep(.53,.86,edge)*edgeLit;
    outgoingLight *= 1. - .52*smoothstep(.77,.9,edge);
    #include <opaque_fragment>
  `);
}

function sculpt(T,material,name,draw,accent,match,recolor=c=>c) {
  const pos=[],colors=[],uv=[],idx=[],skinIdx=[];let active=idx;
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
  draw({loft,sweep,oval,plate,strap});
  const g=new T.BufferGeometry();
  for(const [attr,ar,num] of [['position',pos,3],['color',colors,3],['uv',uv,2]])g.setAttribute(attr,new T.Float32BufferAttribute(ar,num));
  g.setIndex(idx.concat(skinIdx));
  if(skinIdx.length){g.addGroup(0,idx.length,0);g.addGroup(idx.length,skinIdx.length,1);material=[material,accent];}
  g.computeVertexNormals();g.computeBoundingSphere();
  const o=new T.Mesh(g,material);o.name=name;return o;
}

function face(id,d,{loft,oval,sweep,plate}){
  const big=id===2,v=id===1,mask=id===3, d0=big?1.09:v?.91:1;
  // Head facing local +X, broad planar jaw below the cheek, pursed lips and
  // recessed temples under a split brow. Ears get a raised helix and hollow.
  loft(d.skin,[[25,3,4,-3],[23,12,12,-4],[18,19,17,-3],[10,22,19,-2],[5,22,18,-2],
    [2,20.5,17.6,-1,0,.77],[-3,20,18,0],[-9,18,16,2],[-15,15,15*d0,4],[-20,10,12*d0,8,0,.9],[-23,6,8,12,0,.7]],.86,20);
  for(const s of [-1,1]){
    oval(d.shadow,-3,-3,s*17.7,4.3,6.2,2.4);oval(d.skin,-3,-2,s*18.7,3.6,5,1.8);
    oval(d.shadow,-2.8,-2.3,s*20.5,2.1,3.8,.6,7);
    if(!big&&!mask){
      sweep(black,[[16,4,15*s,.25],[19.8,2.8,10*s,2.35],[20.1,1.8,4*s,1.2],[20,.5,2*s,0]]);
      sweep(0xffedd6,[[17.5,3.9,14*s,0],[21.4,2.8,10*s,1.85],[21.7,1.6,5*s,1.35],[20.4,1,4*s,0]]);
      oval(black,22.1,2.5,8*s,1,1.65,1.7,8);
      oval(v?0xf738a3:0xeb8924,23.0,2.4,8*s,.55,.94,.85,6);
      sweep(black,[[11,9,17*s,0],[15,8.6,15*s,1.3],[19,6.8,11*s,1.85],[20.8,4.2,4*s,2],[20,4,2*s,0]]);
    }
  }
  loft(d.skin,[[6,1,1,18],[1,1.9,1.6,19],[-4,3.6,2.5,20.3],[-6,3,3.8,20.5,0,.91],[-7,1.7,2.6,19,0,.6]],.8,9);
  sweep(v?0xad174e:0x562823,[[17,-12,-9,0],[20,-11,-4,v?1.55:.82],[20.1,-11.7,0,v?1.6:.82],[20,-11,4,v?1.5:.8],[17,-12,9,0]]);
  if(id===0){
    sweep(0x873828,[[17,-1,14.2,0],[15,-5,15.9,1.04],[14,-11,14.8,.7],[14,-18,12,0]]);
    // Silver swept crown and individually curved locks, with a darker undercut.
    oval(0xa29496,-9,8,0,22,22,22,16);
    for(let i=0;i<16;i++){
      const t=TAU*i/16,z=Math.sin(t),x=Math.cos(t),a=Math.sin(i*89);
      sweep([0xece2df,0xb1a4af,0xc3b4b6,0xfff3e6][i%4],[
        [x*15-2,10+a*3,z*11,4,.65],[x*20-4,17+a*3,z*17,7.8],
        [x*24-10,24+a*6,z*22,4.6],[x*29-17,30+a*10,z*28,0]],7,.85);
    }
    for(let s of [-1,1]){
      for(let n=0;n<4;n++){
        const y=15-5*n;
        sweep(n%2?0xbeb1ad:0xe0d8d3,[[-5,y+2,s*15,5],[-17,y,s*17,6],[-27,y-3,s*16,4],[-34-n*1.5,y-3-3*n,s*13,0]]);
      }
      for(let n=0;n<3;n++){
        const z=s*(3+n*6);
        sweep(n%2?0xc8bec3:0xefe7da,[[3,24,z*.7,6],[16,21,z,6.8],[22-n*3,15,z+s*3,3.5],[22-n*5,3+2*n,z+s*3,0]]);
      }
    }
    for(const sign of [-1,1])for(let i=0;i<4;i++){
      const t=i*2.1;
      sweep(i%2?0xc4b6b3:0xf6ebdf,[[8-t,17,sign*13,4],[4-t,14,sign*20,4],[6-2*t,8,sign*21,2],[10-3*t,3-i*3,sign*19,0]]);
    }
    sweep(0xfef9ec,[[6,22,2,8],[4,31,3,6],[-8,41,3,3],[-13,47,4,0]]);
  }
  if(v){
    oval(0x25142c,-9,8,0,19,20,20,16);oval(0x301935,-1,18,0,20,10.5,18,16);
    for(const s of [-1,1]){
      for(let n=0;n<4;n++){
        const y=11+n*3;
        sweep(n%2?0x481d44:0x341332,[[15,y,n*s*4,5],[7,y+4,s*(14-n),5],[-12,y+3,s*16,3.5],[-23,20,s*3,2]]);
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
    oval(d.shadow,20,-10,0,4,4,10);oval(0xeed4b4,23.2,-10,0,1,1.6,7);
    for(const s of [-1,1]){
      sweep(0x12141a,[[23,2,0,5],[22,3,s*10,6],[17,4,s*16,6],[9,5,s*19,4],[-10,6,s*18,2]],8,.63);
      sweep(d.bright,[[27,2,s*1,3.5],[26,3,s*8,5.3],[21,4,s*16,5.3],[12,5,s*21.5,3.5],[9,5,s*21,0]],7,.95);
      sweep(0xffed93,[[28.4,4,s*2,0],[26.7,6,s*11,.97],[17,8,s*21,.2]]);
      plate(iron,3,6,s*19,4,2.3,1);
      sweep(black,[[2,0,s*15,4],[9,-8,s*17,3],[15,-11,s*15,3],[14,-23,s*13,2]]);
      for(let i=0;i<4;i++)sweep(i%2?0x241e27:black,[[19,-16,s*(i*3),3],[20,-24,s*(i*3),3],[16,-32+i*.5,s*(i*3),0]],5);
    }
  }
  if(mask){
    // Hood open round the face: rear shell, crown peak and sewn side gussets.
    loft(d.coat,[[34,3,5,-5],[29,17,17,-7],[22,26,24,-6],[10,20,26,-12],[-2,17,27,-15],[-13,19,26,-17],[-23,19,25,-14]],.78,16);
    loft(black,[[1,17,19,4],[-4,18,20,6],[-12,15,17,9],[-21,12,13,10],[-26,4,6,16]],.65,14);
    for(const s of [-1,1]){
      sweep(d.coat,[[-14,-20,s*17,9],[-1,-6,s*21,9],[9,12,s*19,9],[18,19,s*12,8],[27,19,0,4]],8);
      sweep(iron,[[-3,-19,s*22,0],[9,-4,s*24,1.3],[18,10,s*20,1.15],[27,16,s*9,1.3],[31,16,0,.5]]);
      sweep(black,[[23,2,0,3.1],[21,3,s*10,5.4],[13,5,s*17,6],[1,4,s*17,0]]);
      sweep(0x5dffff,[[26.8,2,0,.8],[26,2,s*7,2.1],[22.3,4,s*14,2.85],[14,7,s*19,0]],6,1);
      for(let n=0;n<3;n++)sweep(iron,[[23-n*2,-5,s*(9+n*2),.52],[18-n*2,-13,s*(11+n*2),.78]]);
    }
  }
}

function jacket(id,d,{loft,oval,sweep,strap,plate}){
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
    plate(d.dark,25,-22,0,8,20,32);plate(d.bright,28,-19,0,7,16,31,.28);
    plate(black,34,-30,0,3,5,18);plate(d.bright,33,-36,0,4,4,15);
    for(let i=0;i<2;i++) plate(black,21,-48-i*13,0,4,6,18);
    plate(d.dark,-24,-19,0,6,16,25);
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
function cargo(id,d,s,{loft,sweep,plate,strap}){
  loft(d.pants,[[17,10,12],[10,20,20],[0,24,23],[-16,24,22,1,0,1.02,1.1],[-26,25,22.5,2,0,.85],[-39,22,20.6,0,0,.97,1.4],
    [-55,19,19,-1,0,.65,2.2],[-58,21,20,0,0,1.15,2.2],[-65,16,17,0,0,.8],[-74,17,16,0,0,.9],[-83,13,13,0,0,.66],[-88,6,6]],.9);
  sweep(0x584f61,[[15,-13,s*18,.3],[14,-30,s*19,.9],[13,-42,s*16,.85],[12,-55,s*14,.5]]);
  sweep(black,[[11,-46,s*16,.2],[6,-51,s*19,1.7],[-4,-54,s*20,1.1],[-12,-57,s*18,.15]]);
  const z=21*s;
  plate(black,-4,-30,z,15,17,4);plate(d.pants,-4,-29,z+s*2,14,16,4);plate(id===3?coal:0x554956,-4,-19,z+s*4,14,5,4);
  sweep(d.trim,[[-17,-22,z+s*6,.69],[-5,-23,z+s*8,.66],[8,-22,z+s*7,.73]]);
  plate(id===3?d.bright:d.trim,2,-21,z+s*9,1.4,1.3,.6);
  if(id===1||id===2){
    strap(black,-42,23,22,5);plate(d.trim,0,-42,z+s*6,4,4,2);plate(black,0,-42,z+s*7,2,2,2);
  }
}
function greave(id,d,s,{loft,plate,sweep,strap}){
  loft(d.pants,[[12,11,12],[7,15,16],[0,17,17,0,0,.87],[-9,18,17,0,0,.93,1.2],[-15,17,16,-1,0,.69],[-22,19,17,-2,0,1,1.5],
    [-32,17,16,-3,0,.76],[-38,18,18,-2,0,1.2,2.6],[-44,14,14,-1,0,.7],[-50,15,14,-1,0,.85],[-57,11,11],[-68,10,10],[-78,10,9]],.9);
  strap(black,-48,15,15,8);
  sweep(0x574e60,[[10,-6,s*14,.2],[7,-15,s*17,.8],[5,-26,s*17,.9],[3,-40,s*15,.35]]);
  sweep(0x1b1827,[[12,-22,s*12,.2],[5,-25,s*17,1.2],[-5,-31,s*16,.8],[-13,-31,s*13,.1]]);
  if(id===2||id===3){plate(black,13,-2,1,6,16,14);plate(id===2?0x66503d:0x39394d,17,-2,1,4,13,12);
    sweep(id===3?d.dark:d.bright,[[1,4,17*s,2],[-3,-12,16*s,2.5],[-5,-27,17*s,2],[-3,-42,16*s,0]],5);}
  if(id===1)strap(d.skin,-61,11.55,11.15,15);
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
  const skin=new Set([d.skin,d.shadow,0xb77449,0xeaa475,0xc58051,0xdb916c,0x873828,0x562823,0xad174e]);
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
      const angle=.57*Math.sin(6*u-4*time+k),w=Math.cos(a)*Math.cos(angle)*.78;
      const notch=i===n-1&&(j===2||j===4)?.75:0;
      attribute.setXYZ(i*count+j,x+p.x+(q.x-p.x)*notch+p.nx*w,
        Math.max(1.8,y-p.y-(q.y-p.y)*notch-p.ny*w),
        z+u*(13*Math.sin(5*u-3*time+k)-k*6)+Math.sin(angle)*Math.cos(a)*10+1.3*Math.sin(a));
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
    [d.pants,d.pants,17,15.3,16,17],
    [d.pants,d.pants,17,15.3,16,17],
    [shoulder,shoulder,18.4,16.8,15,15],
    [shoulder,shoulder,18.4,16.8,15,15],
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
        const wrinkle=key<2?.36:.75;
        const edge=wrinkle*Math.sin(2.5*Math.PI*u+2*t)*Math.sin(Math.PI*u)*flex;
        v.copy(p).addScaledVector(across,(radius*flare+edge)*Math.cos(t)).addScaledVector(depth,(width*flare+edge)*Math.sin(t));
        buf.setXYZ(key*rings*offsets+i*offsets+j,v.x,v.y,v.z);
      }
    }
  }
  const clavicle=new T.Vector3();
  return(p)=>{
    const j=p.j;
    for(let i=0;i<2;i++){
      const a=i?p.farShoulder:p.nearShoulder,h=i?p.farHip:p.nearHip, elbow=j[i?3:5], knee=j[i?7:9];
      const upperBulk=id===2?1.29:d.width;
      bend(i,a,elbow,j[i?4:6],upperBulk);
      bend(i+2,h,knee,j[i?8:10],d.width);
      clavicle.fromArray(j[1]).lerp(left.fromArray(a),.43);
      bend(i+4,clavicle,a,elbow,upperBulk);
    }
    buf.needsUpdate=true;geo.computeVertexNormals();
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
  if(id===1)for(let i=0;i<7;i++){
    const z=(i-3)*3.4,k=Math.sin(i*2);
    const lock=add('Ponytail-'+i,({sweep})=>{
      sweep([0x341527,0x6e1846,0x34142d,0x54143d,0x3c0a25,0xa31656,0x501739][i],
        [[1,0,0,4],[-14,7+k*5,z,8],[-28,1+k*9,z*1.25,8],[-34,-20+k*12,z*1.6,7],[-30,-42,z*1.4,5.5],[-32,-58+k*16,z*1.7,5],[-40,-74+k*9,z*2,3],[-36,-84+k*12,z*2,0]],8);
    },head);
    lock.position.set(-20,20,0);locks.push(lock);
  }
  const trails=id===0||id===3?[0,1].map(k=>stream(T,root,mat,id,k,recolor)):[];
  const flexSeams=articulatedSeams(T,root,mat,id,d,recolor);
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
    flexSeams(p);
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


