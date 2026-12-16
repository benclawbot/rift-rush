// Kai and Rei, offline art only. All edits happen BEFORE rasterisation.
// Coordinates: floor = Y0, origin = gameplay root, opponent = +X, camera = +Z.
const tau=Math.PI*2,rad=Math.PI/180;
const mix=(a,b,t)=>a+(b-a)*t, cap=(a,lo=0,hi=1)=>Math.max(lo,Math.min(hi,a));
const ease=v=>{const x=cap(v);return x*x*(3-2*x)};
const blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]);
const times=(v,s)=>v.map(x=>x*s),unit=v=>times(v,1/(Math.hypot(...v)||1));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const at=(o,len,angle,z=0)=>{
  const r=Math.sqrt(len*len-z*z);
  return add(o,[r*Math.sin(angle*rad),-r*Math.cos(angle*rad),z]);
};
const locomotion=['idle','guard','lowguard','crouch','walk','walkBack'];
export const stepLength=96;

// Solve in the authored bending plane: never fake a folded elbow by
// shortening the upper arm, or turn a supporting knee inside out.
function hinge(socket,end,pole,upper,lower){
  const line=sub(end,socket),span=Math.max(.001,Math.hypot(...line)),axis=unit(line);
  const side=unit(sub(pole,times(axis,dot(pole,axis))));
  const mid=cap((upper*upper-lower*lower+span*span)/(2*span),0,span);
  return add(add(socket,times(axis,mid)),times(side,Math.sqrt(Math.max(0,upper*upper-mid*mid))));
}
function step(k,d){
  // Phase zero crosses the exact neutral X coordinates. A flat foot moves
  // backwards in local space by precisely one cell of real travel.
  const n=(k+16)%16,s=stepLength/4;
  if(n<=8)return [d*s*(1-n/4),0,0];
  const u=(n-8)/8,rise=Math.sin(Math.PI*u);
  return [-d*s*Math.cos(Math.PI*u),9*rise,(-6+5*Math.sin(Math.PI*(u-.5)))*rise];
}
function stance(f,tight=false){
  const rei=f.id===3, k=f.clipFrame, walking=f.clip.startsWith('walk'),idle=f.clip==='idle';
  const direction=f.clip==='walk'?1:-1;
  const phase=(idle||walking)?tau*k/16:0;
  const block=f.clip.endsWith('guard')?ease(k/5):0;
  const duck=['crouch','lowguard'].includes(f.clip)?ease(k/5):0;
  // On reversal, exchange the supporting foot instead of teleporting both.
  const lead=walking?step(k+(direction>0?12:4),direction):[0,0,0];
  const rear=walking?step(k+(direction>0?4:12),direction):[0,0,0];
  if(tight)lead[0]=Math.min(0,lead[0]);
  const load=Math.sin(phase),lift=1-Math.cos(phase*2);
  const x=(rei?-43:-40)+load*(walking?4:3.5)-4*block-4*duck;
  const y=(rei?153:162)-(walking?4:2.4)*lift-8*block-49*duck;
  const tilt=(rei?15:10)+1.6*load+7*duck+block*4;
  const h=[x,y,0],c=at(h,rei?94:97,180-tilt),n=at(c,rei?36:34,176-tilt*.48,3);
  const yaw=(rei?-29:-22)-4*load+block*10;
  const ns=add(c,[35*Math.sin(yaw*rad),-3,35*Math.cos(yaw*rad)]);
  const fs=add(c,[-35*Math.sin(yaw*rad),-6,-35*Math.cos(yaw*rad)]);
  const nh=add(h,[7,0,21]),fh=add(h,[-7,-5,-21]);
  const a=[(rei?9:7)+lead[0],17+lead[1],30],fa=[(rei?-101:-97)+rear[0],17+rear[1],-28];
  const knee=hinge(nh,a,[1,.42,.94+duck*.42],rei?80:84,rei?78:82);
  const fk=hinge(fh,fa,[.26,.02,-1.45],rei?80:84,rei?78:82);
  // A bent close arm and a higher, slightly open lead give separate fist
  // silhouettes. Raise both without changing either segment length on block.
  const upper=rei?58:62,lower=rei?51:54;
  const e=at(ns,upper,mix((rei?-6:-11)+load*5,5,block),16);
  const w=at(e,lower,mix((rei?124:131)+4*Math.sin(phase*2),160,block),-3);
  const fe=at(fs,upper,mix((rei?20:23)-3*load,31,block),-12);
  const fw=at(fe,lower,mix((rei?158:155)+3*load,166,block),10);
  return {j:[h,c,n,fe,fw,e,w,fk,fa,knee,a],nearShoulder:ns,farShoulder:fs,nearHip:nh,farHip:fh,
    torsoYaw:(90+yaw)*rad,hipYaw:1.83,headYaw:rei?.80:1.01,
    nearFoot:{pitch:lead[2]*rad,yaw:-.31},farFoot:{pitch:rear[2]*rad,yaw:-1.04}};
}
function blendPose(p,b,t){
  p.j=p.j.map((v,i)=>blend(v,b.j[i],t));
  for(const key of ['nearShoulder','farShoulder','nearHip','farHip'])p[key]=blend(p[key],b[key],t);
  for(const key of ['torsoYaw','hipYaw','headYaw'])p[key]=mix(p[key],b[key],t);
  for(const part of ['nearFoot','farFoot'])for(const k of ['pitch','yaw'])p[part][k]=mix(p[part][k],b[part][k],t);
}
export function direct(f,p,variant){
  if(f.id!==0&&f.id!==3)return;
  if(locomotion.includes(f.clip)){
    blendPose(p,stance(f,variant==='tight'),1);
    return;
  }
  const k=f.clipFrame, move=f.action?.move,first=move?.strikes[0]?.frame??0;
  // Settle in and out over existing anticipation and recovery cells.
  // Never touch the simulation clock, action data or active tick.
  const neutral=stance({...f,clip:'idle',clipFrame:0});
  const ground=!!move&&f.grounded&&!['sweep','uppercut'].includes(f.clip);
  const dash=f.clip.startsWith('dash'),duration=dash?16:move?.duration;
  if(ground||dash){
    const blendIn=1-ease(k/(dash?5:Math.min(first,7)));
    const blendOut=1-ease((duration-1-k)/7);
    const restore=Math.max(blendIn,blendOut);
    if(restore)blendPose(p,neutral,restore);
  }
  if(['punch','heavy','kick'].includes(f.clip)){
    const rei=f.id===3,heavy=f.clip==='heavy',kick=f.clip==='kick';
    const left=rei&&!heavy,close=variant==='close',mid=variant==='mid';
    const contact=move.strikes[0],end=first+(contact.active||1)-1;
    const weight=ease((k-first*.35)/(first*.65))*(1-ease((k-end)/((move.duration-1-end)*.76)));
    const load=Math.sin(Math.PI*cap(k/first)),draw=load*(1-weight);
    const [h,,,,,,,,fa,,a]=neutral.j;
    const step=close?0:mid?14:36,reach=close?99:mid?139:176;
    const shift=weight*step, bend=(heavy?12:6)*draw;
    const lift=kick?15*weight:-bend;
    const follow=kick?(close?-8:mid?-4:rei?20:13)*weight:shift+8*weight;
    const hip=add(h,[follow-9*draw,lift,0]);
    const angle=kick?(rei?15:10)-weight*(rei?37:36):10+weight*(heavy?16:10)+(rei?3:0)-draw*6;
    const turn=kick?-18:mix((rei?-29:-22)-(left?-18:24)*draw,left?-32:34,weight);
    const chest=at(hip,rei?94:97,180-angle),head=at(chest,rei?36:34,173-angle*.5,3);
    const ns=add(chest,[35*Math.sin(turn*rad),-3,35*Math.cos(turn*rad)]);
    const fs=add(chest,[-35*Math.sin(turn*rad),-6,-35*Math.cos(turn*rad)]);
    const nh=add(hip,[7,0,21]),fh=add(hip,[-7,-5,-21]);
    const rear=fa.slice();let foot=add(a,[shift,0,0]);
    if(kick){
      const chamber=ease(k/(first*.65))*(1-ease((k-end)/(move.duration-1-end)));
      foot=blend(foot,[-18,112,43],chamber);
      foot=blend(foot,[close?70:mid?106:135,(rei?164:173)+(close?9:0),49],weight);
      p.nearFoot.pitch=mix(-.34*chamber,.95,weight);
      p.nearFoot.yaw=mix(-.31,-.24,weight);
      p.farFoot.yaw=mix(-1.04,-1.52,weight);
    }else{
      Object.assign(p.nearFoot,neutral.nearFoot);Object.assign(p.farFoot,neutral.farFoot);
    }
    const backKnee=hinge(fh,rear,[.26,.02,-1.45],rei?80:84,rei?78:82);
    const frontKnee=hinge(nh,foot,[1,.42+(kick?weight*1.42:0),.94+(kick?.7*weight:0)],rei?80:84,rei?78:82);
    const arms=[];
    for(const near of [false,true]){
      const shoulder=near?ns:fs,attack=near!==left;
      const upper=rei?58:62,lower=rei?51:54;
      const upperRest=near?(rei?-6:-11):rei?20:23,lowerRest=near?(rei?124:131):rei?158:155;
      const elbow=at(shoulder,upper,upperRest,near?16:-12);
      const hand=at(elbow,lower,lowerRest,near?-3:10);
      if(kick||!attack){
        const posture=kick?(near?-52:34):near?4:28;
        // Interpolate angles, not joint positions: preserve both segment lengths.
        const guard=at(shoulder,upper,mix(upperRest,posture,weight),near?16:-12);
        const glove=at(guard,lower,mix(lowerRest,kick&&near?247:145,weight),near?-3:10);
        arms.push(guard,glove);
        continue;
      }
      const aim=[reach-22,heavy?221:rei?235:251,near?40:-22];
      const requested=blend(add(hand,[-draw*(heavy?44:27),-draw*(heavy?28:5),0]),aim,weight);
      const span=sub(requested,shoulder);
      const target=add(shoulder,times(unit(span),cap(Math.hypot(...span),upper-lower+1,upper+lower-.4)));
      const pole=blend(unit(sub(elbow,shoulder)),near?[-.35,-1,.58]:[-.1,-1,-.42],ease(weight+draw));
      const bent=hinge(shoulder,target,pole,upper,lower);
      arms.push(bent,target);
      p.contact=add(target,times(unit(sub(target,bent)),22)).slice(0,2).map(v=>Math.round(v*10)/10);
    }
    p.nearShoulder=ns;p.farShoulder=fs;p.nearHip=nh;p.farHip=fh;
    p.j=[hip,chest,head,...arms,backKnee,rear,frontKnee,foot];
    p.torsoYaw=(90+turn)*rad;p.hipYaw=1.83+.18*weight;p.headYaw=(rei?.80:1.01)+.08*weight;
  }
}

// Articulate the upper leather around the ankle instead of planting a
// vertical cylinder on a diagonal shin. Do not shear the laces or the sole.
const bindings=new WeakMap();
function shapeBoot(T,mesh,knee,ankle){
  const g=mesh.geometry,v=g.attributes.position;
  if(!bindings.has(mesh))bindings.set(mesh,v.array.slice());
  const bind=bindings.get(mesh);
  const axis=new T.Vector3().fromArray(sub(knee,ankle)).normalize()
      .applyQuaternion(mesh.quaternion.clone().invert());
  const up=new T.Vector3(0,1,0),q=new T.Quaternion().setFromUnitVectors(up,axis);
  const turn=new T.Quaternion(),point=new T.Vector3();
  const bend=Math.min(.9,.9/Math.max(.001,Math.acos(cap(axis.y,-1,1))));
  for(let i=0;i<v.count;i++){
    point.fromArray(bind,3*i);const h=point.y;
    if(h<=0)continue;
    const hold=ease(h/15);
    point.x*=1-.085*hold;point.z*=1-.07*hold;
    point.applyQuaternion(turn.identity().slerp(q,bend*hold));
    v.setXYZ(i,point.x,point.y,point.z);
  }
  v.needsUpdate=true;g.computeVertexNormals();
}
function cloth(root,k,p,f){
  // Rebuild the two loose ribbon centrelines from the same collar.
  // Fixed-length segments travel in a phase-delayed, seamless 16-cell loop.
  const g=root.getObjectByName('scarf-tail-'+k).geometry,v=g.attributes.position;
  const phase=f.clipFrame*tau/16,run=f.clip.startsWith('walk');
  const speed=run?(f.clip==='walk'?.21:-.14):0;
  const [h,c]=p.j,tilt=Math.atan2(c[0]-h[0],c[1]-h[1]);
  let x=c[0]+15*Math.sin(tilt)-10,y=c[1]+15*Math.cos(tilt),z=c[2]-13;
  const length=((f.id===0?171:160)-k*23)/14;
  for(let i=0;i<15;i++){
    const u=i/14,r=phase-u*6.3+1.6*k;
    const a=(k?.45:-.09)+u*(k?.53:.85)-speed*(.45+u)+
      (.12+.29*u)*(Math.sin(r)+.44*Math.sin(2*r-.9*k));
    const twist=.68*Math.cos(r+.5),width=(k?8:12)*(1-u*.46);
    for(let j=0;j<6;j++){
      const across=Math.cos(tau*j/6),slit=i===14&&(j===2||j===4)?.69:0;
      const w=across*width*Math.cos(twist);
      v.setXYZ(i*6+j,x+Math.sin(a)*w+slit*length*Math.cos(a),y-Math.cos(a)*w+slit*length*Math.sin(a),
        z+across*width*Math.sin(twist)+Math.sin(tau*j/6));
    }
    x-=length*Math.cos(a);y-=length*Math.sin(a);z+=length*.16*Math.cos(r+k);
  }
  v.needsUpdate=true;g.computeVertexNormals();
}
export function finish(T,model,p,f){
  if(f.id!==0&&f.id!==3)return;
  for(const [label,knee,ankle] of [['Near ',9,10],['Far ',7,8]]){
    const node=n=>model.root.getObjectByName(label+n);
    shapeBoot(T,node('shoe'),p.j[knee],p.j[ankle]);
    node('hand').scale.multiplyScalar(.89);
    for(const n of ['upper arm','forearm']){
      const s=node(n).scale;s.x*=.91;s.z*=.93;
    }
  }
  if(locomotion.includes(f.clip)||['kick','punch','heavy'].includes(f.clip))for(let k=0;k<2;k++)cloth(model.root,k,p,f);
}
