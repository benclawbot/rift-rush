// Presentation-space only. Fighters retain their original inputs, collision
// positions, facing, damage, action frames and launch paths.
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const smooth=n=>{n=clamp(n,0,1);return n*n*(3-2*n);};
const mix=(a,b,t)=>a+(b-a)*t;
const PI=Math.PI;
const kickMoves=new Set(['kick','sweep','airKick','afterimage','neonCyclone']);
function point(f,yaw,v){
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  return [f.x+v[0]*cos+v[2]*sin,(f.y||0)+v[1],-v[0]*sin+v[2]*cos];
}
function local(f,yaw,v){
  const dx=v[0]-f.x,cos=Math.cos(yaw),sin=Math.sin(yaw);
  return [dx*cos-v[2]*sin,v[1]-(f.y||0),dx*sin+v[2]*cos];
}
export function steppedPivot(state,f,tick,reduced=false){
  const desired=f.facing<0?-PI:0;
  if(state.fighter!==f||!Number.isFinite(state.tick)||tick<state.tick||tick-state.tick>12||reduced){
    Object.assign(state,{fighter:f,tick,goal:desired,from:desired,yaw:desired,start:tick,plant:null,span:1});
    return desired;
  }
  if(state.goal!==desired){
    state.from=state.yaw;state.goal=desired;state.start=tick-1;
    state.span=f.action?5:f.grounded?10:9;
    state.plant=f.grounded&&!f.action?state.sole||null:null;
  }
  state.tick=tick;
  const blend=smooth((tick-state.start)/state.span);
  state.yaw=mix(state.from,state.goal,blend);
  state.progress=blend;
  if(blend>=1||f.action||!f.grounded)state.plant=null;
  return state.yaw;
}
export function plantDuringPivot(state,f,pose,yaw){
  if(state.plant){
    const {i,at}=state.plant,k=i===8?7:9;
    const p=local(f,yaw,at),amount=1-smooth((state.progress-.48)/.52);
    for(const d of [0,2]){
      const change=clamp(p[d]-pose.j[i][d],-67,67)*amount;
      pose.j[i][d]+=change;pose.j[k][d]+=change*.52;
    }
  }
  const i=(pose.farFoot?.plant||0)>(pose.nearFoot?.plant||0)?8:10;
  const foot=i===8?pose.farFoot:pose.nearFoot;
  state.sole=f.grounded&&!f.action&&foot?.plant>=.95?{i,at:point(f,yaw,pose.j[i])}:null;
}
function layTip(f,pose,yaw,tip,joint,world,strength,limit){
  const goal=local(f,yaw,world),from=pose.j[tip];
  for(let d=0;d<3;d++){
    const step=clamp(goal[d]-from[d],-limit,limit)*strength;
    from[d]+=step;pose.j[joint][d]+=step*.47;
  }
}
function shiftUpper(pose,x,y,z){
  for(let k=0;k<=6;k++){
    const rate=k===0?.22:1;
    pose.j[k][0]+=x*rate;pose.j[k][1]+=y*rate;pose.j[k][2]+=z*rate;
  }
  for(const sh of [pose.nearShoulder,pose.farShoulder])if(sh){sh[0]+=x;sh[1]+=y;sh[2]+=z;}
}
export function reconcileContact(fighters,poses,yaws,hit){
  if(!hit||hit.projectile||!Number.isInteger(hit.owner)||!Number.isInteger(hit.target)||hit.owner===hit.target)return null;
  const i=hit.owner,j=hit.target,a=fighters[i],b=fighters[j],pa=poses[i],pb=poses[j];
  if(!a||!b||!pa||!pb||!['hit','block','throw'].includes(hit.kind))return null;
  const ya=yaws[i],yb=yaws[j],direction=Math.sign(b.x-a.x)||a.facing||1;
  const age=hit.age||0;
  const center=point(b,yb,pb.j[1]),hips=point(b,yb,pb.j[0]),jaw=point(b,yb,pb.j[2]);
  if(hit.kind==='throw'){
    // Hold the two wrists on alternate sides of the shoulders through hold,
    // then track the beginning of the existing launch and release cleanly.
    const lift=mix(0,15,smooth((age-6)/7)),hold=1-smooth((age-10)/11);
    if(!hold||Math.abs(b.x-a.x)>191||(b.y||0)>94)return null;
    shiftUpper(pb,-16*hold, lift*.25,-17*hold);
    const c=point(b,yb,pb.j[1]);
    for(const [w,e,d] of [[6,5,1],[4,3,-1]]){
      const send=d===1?(1-smooth((age-16)/6))*smooth((age-10)/6):0;
      layTip(a,pa,ya,w,e,[c[0]-direction*(34+d*10+send*28),c[1]-26+d*9-send*15,c[2]+d*35],Math.max(hold*.91,send*.58),91);
      // The defender braces against the attacking forearms just before release.
      const wrist=point(a,ya,pa.j[w]);
      layTip(b,pb,yb,w,e,[wrist[0]+direction*10,wrist[1]+8,wrist[2]+d*12],hold*.57,75);
    }
    return {x:c[0]-direction*33,height:c[1]-23,z:30,strike:'throw'};
  }
  if(age>8||Math.abs(a.x-b.x)>242)return null;
  const low=hit.move==='sweep',launcher=hit.move==='uppercut',leg=kickMoves.has(hit.move);
  const tip=leg?10:6,joint=leg?9:5;
  const strength=1-smooth((age-1)/8);
  const height=low?hips[1]*.56:launcher?mix(center[1],jaw[1],.68):leg?mix(hips[1],center[1],.64):mix(center[1],jaw[1],.32);
  // The weighted Vesper boot needs to clear the near arm's silhouette to
  // read on the side camera. Actor endpoints and sparks remain paired.
  const surface=pa.artDirectedKick&&hit.move==='kick';
  const reach=hit.kind==='block'?44:surface?39:30;
  const contact=[mix(hips[0],center[0],.75)-direction*reach,height,surface?42:17];
  const before=point(a,ya,pa.j[tip]);
  // Never move a glove across the whole arena to cover an early event.
  const within=Math.abs(before[0]-contact[0])<107&&Math.abs(before[1]-contact[1])<124;
  if(!within)return null;
  if(launcher){
    // Preserve the upward follow-through after a brief lower contact key.
    layTip(a,pa,ya,tip,joint,contact,strength*.53,78);
  }else layTip(a,pa,ya,tip,joint,contact,strength*.90,85);
  if(hit.kind==='block'){
    layTip(b,pb,yb,6,5,[contact[0]+direction*9,contact[1]+7,contact[2]+1],strength*.92,89);
    layTip(b,pb,yb,4,3,[contact[0]+direction*22,contact[1]+24,contact[2]-19],strength*.65,87);
    shiftUpper(pb,-direction*Math.cos(yb)*5*strength,-4*strength,-5*strength);
  }
  const tipWorld=point(a,ya,pa.j[tip]);
  const x=mix(tipWorld[0],contact[0],.54);
  return {x,height:mix(tipWorld[1],contact[1],.58),z:Math.max(22,tipWorld[2]),strike:low?'sweep':launcher?'rise':leg?'kick':'punch'};
}

export function sidestepDepth(f,rival,reduced=false){
  const a=f.action;
  if(reduced||f.id!==3||!a||!['mirageStep','phantomRush'].includes(a.name))return 0;
  const hit=a.move?.strikes?.[0]?.frame;
  if(!Number.isFinite(hit)||!Number.isFinite(a.frame))return 0;
  return -102*(1-smooth((Math.abs(rival.x-f.x)-8)/103))*(1-smooth((a.frame-(hit-5))/4));
}
