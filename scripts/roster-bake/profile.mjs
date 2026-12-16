// Offline-only character sculpt. N is Kai's skull centre, but the base
// of Vesper's skull. Bind each fighter to the upper chest in *its own* frame.
// Do not interpolate atlas pixels or change any gameplay coordinates.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function smooth(t){t=clamp(t,0,1);return t*t*(3-2*t)}
const atan=([x,y],[x0,y0])=>Math.atan2(x-x0,y-y0);
const rad=Math.PI/180;

export function seatHead(p,f){
  const [hip,chest,old]=p.j;
  // Slight forward carriage for the chin. The bulky beard needs room
  // above the breastplate; the hood needs clearance for the scarf.
  const [length,carry]=[[39.5,7],[39,3],[41,10],[40.5,4]][f.id];
  const lean=atan(chest,hip),delta=atan(old,chest)-lean;
  // Preserve the authored follow-through in a small arc about the nape.
  // In particular, a knock-back must rotate rather than telescope the neck.
  const relative=Math.atan2(Math.sin(delta),Math.cos(delta));
  const fall=f.pose==='down', horizontal=fall?smooth((Math.abs(lean)-.55)/.6):0;
  // For the knockdown (not her authored throw) the old roll held the
  // face almost upright against a horizontal shoulder. Let the skull turn
  // with the spine and settle back onto the ponytail.
  const recline=f.id===1&&f.clip==='down'?horizontal:0;
  if(recline)p.headFollow=.27+.52*recline;
  const angle=-recline*.24+lean+(1-horizontal)*(carry*rad+clamp(relative*.36,-5*rad,9*rad))+horizontal*clamp(relative,-.35,.35);
  const depth=clamp(old[2]-chest[2],-4,4);
  const r=Math.sqrt(length*length-depth*depth);
  p.j[2]=[chest[0]+r*Math.sin(angle),chest[1]+r*Math.cos(angle),chest[2]+depth];
  return {lean,angle,length};
}

function sculptKaiHair(root){
  const head=root.getObjectByName('Head').geometry;
  const hair=head.attributes.position;
  // Keep the swept white outline, but control the long rear locks and crest
  // independently of his brow, eyelids, scar and chin.
  for(let i=0;i<hair.count;i++){
    const x=hair.getX(i),y=hair.getY(i);
    hair.setX(i,x+.3*Math.max(0,-x-21));
    hair.setY(i,y-.34*Math.max(0,y-24));
  }
  hair.needsUpdate=true;head.computeVertexNormals();head.computeBoundingSphere();
}
function sculptThroat(root,heavy){
  const neck=root.getObjectByName('Neck').geometry;
  const {position,color}=neck.attributes;
  // The top inserts behind the jaw; a tapered throat broadens under the
  // scarf. Shade the upper rings under the ear even when the key is behind.
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),base=smooth((-y-13)/21);
    const x=position.getX(i),z=position.getZ(i);
    if(heavy)position.setXYZ(i,x*(.88+.14*base)-3.8*(1-base),y,z*(.94+.06*base));
    else position.setXYZ(i,x*(.72+.12*base)-4.2*(1-base),y,z*(.78+.15*base));
    const shade=.53+.36*base;
    color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*shade);
  }
  position.needsUpdate=color.needsUpdate=true;
  neck.computeVertexNormals();neck.computeBoundingSphere();
}

function tailorHood(root){
  const hood=root.getObjectByName('Head').geometry;
  const v=hood.attributes.position;
  // Pull the back, side folds and crown closer to the skull, not the visor
  // or mask plates. Keep shared fabric seams together with a smooth taper.
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
    const cloth=1-smooth((x-4)/17);
    v.setXYZ(i,x+.27*Math.max(0,-x-13),y-.31*Math.max(0,y-19),z*(1-.075*cloth));
  }
  v.needsUpdate=true;hood.computeVertexNormals();hood.computeBoundingSphere();
}

function sculptVesper(root){
  const seams=[];
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const {geometry:g,material}=mesh;
    const {position:v,skinIndex,skinWeight}=g.attributes;
    if(/^(01|14)/.test(material.name)){
      // Her neck straddles two separately mapped meshes. Widen both
      // continuously, including their shared rings beneath the jaw.
      for(let i=0;i<v.count;i++){
        const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
        if(y<1.45||y>1.68||Math.abs(x)>.12)continue;
        const neck=smooth((y-1.455)/.055)*(1-smooth((y-1.565)/.05));
        const flare=1-smooth((y-1.51)/.05);
        const nose=smooth((z-.091)/.037)*smooth((y-1.625)/.03)*(1-smooth((y-1.665)/.015));
        v.setXYZ(i,x*(1+neck*(.12+.13*flare)),y,z+(z+.014)*neck*(.23+.17*flare)-nose*.009);
      }
      // Retain the artist’s packed Int8 normals (rebuilding in place would quantize face lighting).
      v.needsUpdate=true;g.computeBoundingSphere();
    }
    // Keep the original close-kick waistband weights from the six master
    // clips; those cells were formerly copied rather than regenerated.
    if(!/^(05|01)/.test(material.name))return;
    const ids=skinIndex.clone(),weights=skinWeight.clone();
    const bone=n=>mesh.skeleton.bones.findIndex(b=>b.name.replaceAll('.','')===n);
    const left=bone('ThighL'),right=bone('ThighR'),pelvis=bone('Pelvis');
    if(Math.min(left,right,pelvis)<0)throw Error('Vesper waistband bones unavailable');
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),y=v.getY(i);
      if(y<.75||y>1.008||Math.abs(x)>.255)continue;
      const seam=Math.max(0,1-Math.abs(x)/.105);
      const w=smooth((y-.804+seam*.049)/.171);
      ids.setXYZW(i,pelvis,x<0?right:left,0,0);weights.setXYZW(i,w,1-w,0,0);
    }
    seams.push(active=>{
      g.setAttribute('skinIndex',active?ids:skinIndex);
      g.setAttribute('skinWeight',active?weights:skinWeight);
    });
  });
  // Uniform scale about the skull base also carries her hair and ear studs.
  root.getObjectByName('Head').scale.setScalar(1.055);
  return f=>{
    const close=f.clip==='closeKick'&&f.clipFrame>=6&&f.clipFrame<=16;
    for(const bind of seams)bind(close);
  };
}

export function sculpt(root,id){
  if(id===1)return sculptVesper(root);
  if(id===0)sculptKaiHair(root);
  if(id===0||id===2)sculptThroat(root,id===2);
  if(id===3)tailorHood(root);
  const head=root.getObjectByName('Head');
  return (f,profile)=>{
    head.scale.multiplyScalar(id===0?.97:id===2?1.045:.981);
    if(f.pose!=='down'){
      const recoil=f.pose==='hurt'?smooth(-profile.lean/.25):0;
      head.rotation.z=clamp(-profile.lean*.52-.072+recoil*.102,-.34,.27);
    }
  };
}
