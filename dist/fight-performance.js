// Character performance layered onto the simulated action clock. Keys drive
// the spine, gaze, elbow/knee pole hints and shoulder roll, never hand/foot tips
// or gameplay. Coordinates are local +X toward rival, +Y up, +Z toward camera.
const joints=[0,1,2,3,5,7,9];
const zero=Object.freeze({twist:0,hip:0,chin:0,roll:0,armDepth:0,recoil:0});
const ease=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
// Offset columns: pelvis, chest, head, back elbow, lead elbow, back knee,
// lead knee. Cue columns: shoulder yaw, pelvis yaw, gaze, shoulder rise, reach Z.
const key=(joint,cue)=>({joint,cue});
const casts=[
  {
    // Kai: a short shoulder roll behind a stable pocket guard.
    coil:key([[-7,-8],[-14,-8],[-5,-5],[6,-3],[-11,4],[-3,-3],[3,2]],[-.13,-.08,.034,-3,-5]),
    hit:key([[4,2],[8,1],[4,1],[-4,-4],[6,-1],[0,0],[3,2]],[.09,.075,-.035,5,5]),
    release:key([[-3,-6],[-7,-4],[-3,-4],[0,2],[-8,-7],[-2,-3],[-4,-2]],[-.07,-.03,.02,-4,-4]),
  },
  {
    // Vesper: chamber over a clearly loaded supporting leg, flick a tight
    // counterarm and stack head over planted boot before regaining height.
    coil:key([[-13,-20],[-10,-14],[-7,-10],[9,4],[-13,8],[4,-7],[11,16]],[.14,-.15,-.05,-8,-8]),
    hit:key([[-9,7],[-20,3],[-13,1],[9,8],[-13,5],[-7,5],[9,8]],[-.18,.15,.08,10,7]),
    release:key([[-12,-14],[-6,-11],[-4,-9],[8,-5],[-10,-4],[-8,-5],[-7,13]],[.10,-.10,-.06,-7,-8]),
  },
  {
    // Onyx: settle a broad heavy base before the rib cage commits; the
    // shoulder comes through earlier and the body stays planted on release.
    coil:key([[-11,-23],[-16,-22],[-8,-16],[-13,-6],[-19,-2],[-12,-8],[12,-8]],[-.20,-.11,.04,-14,-7]),
    hit:key([[5,-6],[16,-9],[7,-5],[-15,-5],[9,7],[-6,-4],[10,-3]],[.17,.09,-.02,16,9]),
    release:key([[-10,-14],[-12,-13],[-7,-10],[10,-11],[-13,-12],[-9,-6],[5,-5]],[-.14,-.09,.06,-9,-11]),
  },
  {
    // Rei: compress from the rear hip, open one side and withdraw the elbows
    // like a spring. The late center falls back under the head, not away.
    coil:key([[-12,-13],[-21,-8],[-11,-6],[13,7],[-19,5],[-10,-3],[11,4]],[-.15,-.12,.055,-12,-7]),
    hit:key([[8,-4],[12,0],[7,-2],[-5,-8],[5,5],[-4,-6],[7,-2]],[.12,.12,-.05,9,8]),
    release:key([[-9,-9],[-11,-5],[-5,-3],[11,3],[-15,-3],[-9,-4],[5,5]],[-.09,-.10,.02,-8,-8]),
  },
];
const airHand=new Set(['airPunch','airHeavy']);
const kick=f=>f.pose==='kick'||f.pose==='sweep'||(f.pose==='airkick'&&!airHand.has(f.action?.name))||
  (f.id===1 && (f.pose==='special'||f.pose==='super'));

export function performanceEnvelope(action){
  const hits=action?.move?.strikes, frame=action?.frame;
  if(!hits?.length||!Number.isFinite(frame)||!(action.move.duration>0))return [0,0,0];
  const first=hits[0].frame;
  if(frame<first){
    const u=frame/Math.max(1,first);
    return [ease((u-.06)/.34)*(1-ease((u-.57)/.43)),ease((u-.51)/.49),0];
  }
  const end=hit=>hit.frame+(hit.active||1)-1;
  for(let k=0;k<hits.length;k++){
    const left=end(hits[k]),right=hits[k+1]?.frame;
    if(frame<=left)return [0,1,0];
    if(right!=null&&frame<right){
      const u=(frame-left)/(right-left);
      const tuck=Math.sin(Math.PI*ease(u));
      return [tuck*.77,1-tuck,0];
    }
  }
  const last=end(hits.at(-1));
  const u=(frame-last)/Math.max(1,action.move.duration-1-last);
  if(u>=1)return [0,0,0];
  return [0,1-ease((u-.025)/.49),Math.sin(Math.PI*ease((u-.10)/.89))];
}

/** Apply before limb solves; endpoint arrays and combat state are immutable. */
export function applyFightPerformance(f,j) {
  if(!f.action||f.pose==='throw')return zero;
  const [a,b,c]=performanceEnvelope(f.action);
  if(a+b+c===0)return zero;
  const look=casts[f.id] || casts[0], phases=[look.coil,look.hit,look.release];
  const leg=kick(f), upper=f.pose==='uppercut', punch=f.pose==='punch'||f.action?.name==='airPunch';
  const heavy=f.pose==='heavy'||f.pose==='special'||f.pose==='super'||f.action?.name==='airHeavy';
  // Vesper's chambers deliberately differ from her hand strikes; Onyx's
  // lighter normals should not look like downsized shoulder super attacks.
  const weight=f.id===1?(leg?1.06:.44):f.id===2?(punch?.60:leg?.48:1):f.id===3?(leg?.49:heavy?1.05:.65):punch?1:leg?.60:.76;
  const wa=a*weight,wb=b*weight,wc=c*weight;
  const cue=k=>phases[0].cue[k]*wa+phases[1].cue[k]*wb+phases[2].cue[k]*wc;
  for(let k=0;k<joints.length;k++){
    const i=joints[k],p0=phases[0].joint[k],p1=phases[1].joint[k],p2=phases[2].joint[k];
    const x=p0[0]*wa+p1[0]*wb+p2[0]*wc,y=p0[1]*wa+p1[1]*wb+p2[1]*wc;
    const up=upper&&k<3 ? (5*wb-3*wa) : 0;
    // For low guards/low attacks a scaled center avoids planting a knee
    // under the stage; arches mainly belong to the camera-facing limbs.
    const lean=f.pose==='sweep'?.72:1;
    j[i][0]+=x*lean;
    j[i][1]+=(y+up)*lean;
  }
  // Avoid a camera-facing depth translation of the contact point itself.
  const armDepth=phases[0].cue[4]*wa+phases[2].cue[4]*wc;
  return {twist:cue(0),hip:cue(1),chin:cue(2),roll:cue(3),armDepth,recoil:0};
}
