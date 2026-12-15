import * as T from './vendor/three.module.js';
const MODEL=new URL('./assets/fighters3d/vesper-v7/vesper-body.glb?v=8',import.meta.url);
const UNITS=184, HALF_PI=Math.PI/2;
const sides=['R','L'];
const required=['Pelvis','Spine','Chest','Neck','Head',...sides.flatMap(s=>['Clavicle','UpperArm','Forearm','Hand','Thigh','Shin','Foot','Toe'].map(n=>n+'.'+s))];
const hairNames=['Ponytail.01','Ponytail.02','Ponytail.03'];
const child={Pelvis:'Spine',Spine:'Chest',Chest:'Neck',Neck:'Head',...Object.fromEntries(sides.flatMap(s=>[['Clavicle','UpperArm'],['UpperArm','Forearm'],['Forearm','Hand'],['Thigh','Shin'],['Shin','Foot']].map(([a,b])=>[a+'.'+s,b+'.'+s])))};
const semantic=new Map([...required,...hairNames].map(n=>[T.PropertyBinding.sanitizeNodeName(n),n]));
const boneName=node=>semantic.get(node.name)||node.userData?.name||node.name;
const defs=[{s:'R',elbow:5,wrist:6,knee:9,ankle:10,arm:'nearShoulder',hip:'nearHip',shoe:'nearFoot'},{s:'L',elbow:3,wrist:4,knee:7,ankle:8,arm:'farShoulder',hip:'farHip',shoe:'farFoot'}];
let checkout=null,pending=null;
export const useVesperV7=(search=globalThis.location?.search||'')=>['vesper-v7','vesper-v8'].includes(new URLSearchParams(search).get('art'));
export const hasVesperV7=()=>checkout!==null;
function buildable(scene){
  if(!scene)return false;
  const names=new Set();let mesh=false;
  scene.traverse(n=>{if(n.isBone)names.add(boneName(n));if(n.isSkinnedMesh&&n.skeleton?.bones?.length)mesh=true});
  return mesh&&required.every(n=>names.has(n));
}
export function preloadVesperV7(){
  if(pending)return pending;
  pending=(async()=>{
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8500);
    try{
      const [{GLTFLoader},{clone}]=await Promise.all([import('./vendor/GLTFLoader.js'),import('./vendor/SkeletonUtils.js')]);
      const response=await fetch(MODEL,{signal:controller.signal});
      if(!response.ok)return false;
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength>8*1024*1024)return false;
      const {scene}=await new GLTFLoader().parseAsync(bytes,new URL('.',MODEL).href);
      if(!buildable(scene))return false;
      checkout={scene,clone};
      return true;
    }catch{return false}finally{clearTimeout(timeout)}
  })();
  return pending;
}
export function makeVesperV7(alt=false){
  try{return checkout&&buildSkinnedVesper(checkout.clone(checkout.scene),alt)}catch{return null}
}
// Fit a two-link bend around the pose's locked endpoint in its authored plane.
export function fitRigBend(start,hinge,end,l1,l2,dst){
  const a=end.clone().sub(start),distance=a.length();
  if(distance<.01)return dst.copy(hinge);
  const d=Math.min(distance,l1+l2-.08),ratio=distance/Math.max(d,.01);
  const along=Math.max(0,Math.min(d,(d*d+l1*l1-l2*l2)/(2*d)));
  const height=Math.sqrt(Math.max(0,l1*l1-along*along))*ratio;
  a.multiplyScalar(1/distance);
  const bend=hinge.clone().sub(start);bend.addScaledVector(a,-bend.dot(a));
  if(bend.lengthSq()<.001){bend.set(0,0,1).addScaledVector(a,-a.z);if(bend.lengthSq()<.001)bend.set(0,1,0).addScaledVector(a,-a.y)}
  return dst.copy(start).addScaledVector(a,along*ratio).addScaledVector(bend.normalize(),height);
}
export function buildSkinnedVesper(scene,alt=false){
  if(!buildable(scene))return null;
  const root=new T.Group(),unit=new T.Group();
  root.name='Vesper / skinned V8';unit.rotation.y=HALF_PI;unit.scale.setScalar(UNITS);
  root.add(unit);unit.add(scene);root.updateMatrixWorld(true);
  const bones={},skeletons=new Set(),alternateMaterials=new Map();
  function alternate(m){
    if(!/^(02|03|04|06|09|10)\b|berry|raspberry|fuchsia|binding|wrap|pony/i.test(m.name))return m;
    if(alternateMaterials.has(m))return alternateMaterials.get(m);
    const copy=m.clone();copy.customProgramCacheKey=()=> 'vesper-v7-teal';
    copy.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\nfloat v7light=dot(diffuseColor.rgb,vec3(.299,.587,.114));\ndiffuseColor.rgb=vec3(.34,1.58,1.48)*v7light;');
    };
    alternateMaterials.set(m,copy);return copy;
  }
  scene.traverse(n=>{
    if(n.isBone)bones[boneName(n)]=n;
    if(n.isSkinnedMesh){
      n.frustumCulled=false;n.castShadow=true;n.receiveShadow=true;skeletons.add(n.skeleton);
      if(alt)n.material=Array.isArray(n.material)?n.material.map(alternate):alternate(n.material);
    }
  });
  const V=()=>new T.Vector3(),Q=()=>new T.Quaternion(),bind={};
  for(const n of [...required,...hairNames]){
    const node=bones[n];if(!node)continue;
    const pos=node.getWorldPosition(V()),rot=node.getWorldQuaternion(Q()),dir=V();
    bones[child[n]]?.getWorldPosition(dir).sub(pos).normalize();
    bind[n]={node,pos,rot,dir,original:node.quaternion.clone()};
  }
  const spans=(a,b,c,s)=>[bind[a+'.'+s].pos.distanceTo(bind[b+'.'+s].pos),bind[b+'.'+s].pos.distanceTo(bind[c+'.'+s].pos)];
  const armSpan=sides.map(s=>spans('UpperArm','Forearm','Hand',s)),calfSpan=sides.map(s=>spans('Thigh','Shin','Foot',s)),sole=sides.map(s=>bind['Foot.'+s].pos.y-17);
  const j=Array.from({length:11},V);
  const spine=V(),neck=V(),shoulder=V(),socket=V(),elbow=V(),knee=V(),ankle=V(),top=V(),delta=V(),position=V();
  const rotation=Q(),q=Q(),twist=Q(),wanted=Q(),rootQ=Q();
  const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),e=new T.Euler(0,0,0,'YXZ');
  function mount(n,where,orientation){
    const node=bind[n].node;
    node.parent.updateWorldMatrix(true,false);
    node.position.copy(node.parent.worldToLocal(position.copy(where).applyMatrix4(root.matrixWorld)));
    node.parent.getWorldQuaternion(rotation).invert();
    node.quaternion.copy(rotation.multiply(wanted.copy(rootQ).multiply(orientation)));
    node.updateWorldMatrix(false,false);
  }
  function point(n,from,to,roll=0){
    const b=bind[n];delta.subVectors(to,from);
    if(delta.lengthSq()<.0001)q.copy(b.rot);
    else{
      delta.normalize();q.setFromUnitVectors(b.dir,delta).multiply(b.rot);
      if(roll)q.premultiply(twist.setFromAxisAngle(delta,roll));
    }
    mount(n,from,q);
  }
  function face(n,where,yaw=0,pitch=0,roll=0){
    q.setFromEuler(e.set(pitch,yaw,roll,'YXZ')).multiply(bind[n].rot);mount(n,where,q);
  }
  function update(p,time=0,f={}){
    root.updateWorldMatrix(true,false);root.getWorldQuaternion(rootQ);
    for(let i=0;i<11;i++)j[i].fromArray(p.j[i]);
    const [pelvis,chest,head]=j;
    spine.copy(pelvis).lerp(chest,.36);neck.copy(chest).lerp(head,.75);
    const lean=Math.atan2(chest.x-pelvis.x,chest.y-pelvis.y);
    const body=(p.torsoYaw??HALF_PI)-HALF_PI,hips=(p.hipYaw??HALF_PI)-HALF_PI;
    face('Pelvis',pelvis,hips,0,-lean*(p.pelvisFollow??.46));
    point('Spine',spine,chest,body*.35);point('Chest',chest,neck,body);point('Neck',neck,head);
    face('Head',head,((p.headYaw??HALF_PI)-HALF_PI)*.8,0,-lean*(p.headFollow??.27)+(p.recoil||0)*.09);
    for(let i=0;i<2;i++){
      const d=defs[i],s=d.s,sign=i?-1:1,shoe=p[d.shoe]||{yaw:0,pitch:0,plant:1},n=k=>k+'.'+s;
      shoulder.fromArray(p[d.arm]);socket.fromArray(p[d.hip]);top.copy(chest).lerp(shoulder,.3);top.y+=9;
      fitRigBend(shoulder,j[d.elbow],j[d.wrist],...armSpan[i],elbow);
      point(n('Clavicle'),top,shoulder);point(n('UpperArm'),shoulder,elbow,sign*.09);
      point(n('Forearm'),elbow,j[d.wrist]);
      const hand=n('Hand'),fore=n('Forearm');
      bones[fore].getWorldQuaternion(q).premultiply(twist.copy(rootQ).invert());
      q.multiply(twist.copy(bind[fore].rot).invert()).multiply(bind[hand].rot).multiply(twist.setFromAxisAngle(X,sign*.07));
      mount(hand,j[d.wrist],q);
      ankle.copy(j[d.ankle]);ankle.y+=sole[i];
      const pitch=shoe.pitch||0,footY=bind[n('Foot')].pos.y;
      // A pitched toe can reach below the stage plane during an otherwise
      // floor-level sweep. Correct presentation only, never the hit target.
      const low=(pitch<0?40:-23)*Math.sin(pitch)-footY*Math.cos(pitch);
      ankle.y+=Math.max(0,-(f.y||0)-ankle.y-low);
      fitRigBend(socket,j[d.knee],ankle,...calfSpan[i],knee);
      point(n('Thigh'),socket,knee);point(n('Shin'),knee,ankle);
      q.setFromAxisAngle(Y,shoe.yaw||0).multiply(twist.setFromAxisAngle(Z,shoe.pitch||0)).multiply(bind[n('Foot')].rot);
      mount(n('Foot'),ankle,q);
      const toe=bind[n('Toe')];
      toe.node.quaternion.copy(toe.original);
      if(shoe.toeCurl){
        // Convert the stage's side axis to the toe's bind-local axes.
        delta.copy(Z).applyQuaternion(twist.copy(toe.rot).invert());
        toe.node.quaternion.multiply(twist.setFromAxisAngle(delta,shoe.toeCurl));
      }
      toe.node.updateWorldMatrix(false,false);
    }
    for(let i=0;i<hairNames.length;i++){
      const b=bind[hairNames[i]];if(!b)continue;
      const [pitch,yaw,roll]=p.ponytail?.[i]??[0,body*.08,.05*Math.sin(time*6.5-i*.85)];
      b.node.quaternion.copy(b.original).multiply(q.setFromEuler(e.set(pitch,yaw,roll,'YXZ')));
      b.node.updateWorldMatrix(false,false);
    }
  }
  function dispose(){for(const sk of skeletons)sk.dispose();for(const m of alternateMaterials.values())m.dispose();}
  return {root,plants:{},isVesperV7:true,update,dispose};
}
