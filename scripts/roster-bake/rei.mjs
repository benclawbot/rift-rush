// Rei / Shadow runner. Offline pose and costume authoring for atlas export.
// Keyed in stage coordinates on the 60 Hz combat clock. No skinning or IK in play.
const rad=Math.PI/180,S=a=>Math.sin(a*rad),C=a=>Math.cos(a*rad);
const plus=(a,b)=>a.map((x,i)=>x+b[i]),mul=(v,x)=>v.map(n=>n*x);
const len=v=>Math.hypot(...v),unit=v=>mul(v,1/Math.max(.0001,len(v)));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function at(keys,k){
  for(let i=1;i<keys.length;i++){
    const [a,from]=keys[i-1],[b,to]=keys[i];if(k>b)continue;
    const u=clamp((k-a)/(b-a),0,1);
    return mix(from,to,u*u*(3-2*u));
  }
  return keys.at(-1)[1].slice();
}
// columns: pelvis x/y, lean, shoulder turn, hip turn, front arm, lead arm,
// front ankle x/y pitch, rear ankle x/y pitch, forward gust.
const idle=[-12,151,17,-32,11,-4,122,39,142, 57,17,0,-69,17,0,0];
const crouch=[-21,92,28,-36,10,-23,96,25,124, 69,17,0,-77,17,0,0];
const guard=[-15,146,19,-20,8,12,159,47,168, 57,17,0,-69,17,0,0];
const lowguard=[-16,101,22,-24,7,13,158,43,165, 68,17,0,-73,17,0,0];
const flight=[-10,142,12,-23,18,-24,91,37,137, 26,88,-22,-103,59,-38,5];
const brace=[-30,133,10,-40,4,-17,105,26,135, 57,17,0,-69,17,0,-3];
const rush=[-23,104,52,-36,16,-61,-13,24,92, 69,17,0,-125,32,-23,14];
const hit=[-19,142,-16,-17,4,-16,62,53,115, 57,17,0,-65,17,0,-7];
const fallen=[12,33,-90,-10,3,77,106,104,113, 117,37,13,161,20,62,-.4];
const stand=[-16,71,38,-35,16,-40,-8,20,48, 57,17,0,-54,31,-19,1];
const stagger=[-16,125,-31,-19,11,17,86,60,130, 97,45,-8,-8,33,-12,-7];
const legsUp=[6,95,-74,-6,6,79,115,101,174, 139,173,62,112,31,25,-3];
const arc=[12,65,-92,-5,5,102,142,126,173, 139,125,52,155,31,48,-1];
const floor=[13,34,-87,-15,6,53,111,109,143, 123,66,21,161,22,61,0];
const rise=[3,44,-52,-31,6,19,83,66,126, 86,22,7,121,28,25,0];
const combos={
  punch:[[0,idle],[2,brace],[4,[-6,155,18,-38,9,-11,123,47,122, 57,17,0,-72,17,0,2]],
    [6,[-4,147,12,-42,1,-1,143,67,88, 56,17,0,-76,17,0,6]],
    [7,[-2,147,12,-45,1,-2,145,68,90, 56,17,0,-76,17,0,6]],
    [11,[-6,141,16,-34,10,-2,110,31,125, 57,17,0,-72,17,0,-3]],[16,idle]],
  kick:[[0,idle],[3,[-23,145,7,-31,10,-11,107,51,146, 31,61,-22,-69,17,0,-3]],
    [6,[-20,161,-9,-28,24,-34,74,47,126, 19,121,-16,-73,17,0,2]],
    [8,[-11,166,-24,-16,30,-49,39,31,119, 109,158,27,-76,17,0,6]],
    [9,[-15,164,-31,-11,34,-61,-6,33,129, 154,153,64,-81,17,0,8]],
    [11,[-15,164,-29,-14,34,-60,-9,32,126, 153,159,66,-85,17,0,6]],
    [15,[-24,147,-9,-27,22,-31,63,41,129, 30,105,-15,-85,17,0,-4]],
    [18,[-21,139,14,-34,14,-15,98,36,128, 45,43,-23,-78,27,-9,-3]],[22,idle]],
  heavy:[[0,idle],[6,[-32,124,4,-51,3,-44,48,39,128, 57,17,0,-74,17,0,-6]],
    [9,[1,117,28,-17,27,-33,78,27,114, 74,27,-8,-85,17,0,7]],
    [12,[11,130,25,20,28,72,94,28,139, 87,17,0,-87,21,-5,11]],
    [14,[13,128,27,21,27,70,91,21,126, 87,17,0,-88,21,-5,9]],
    [19,[9,116,39,17,24,43,76,2,106, 81,17,0,-82,17,0,-2]],
    [25,brace],[30,idle]],
  sweep:[[0,idle],[4,[-29,92,-8,-16,10,-37,32,35,119, 52,17,0,-79,17,0,-5]],
    [7,[-23,82,-29,-10,23,-41,0,29,111, 25,47,-31,-87,17,0,2]],
    [11,[2,68,-47,-8,27,-36,-9,40,107, 162,19,4,-85,17,0,6]],
    [13,[1,68,-49,-7,27,-39,-12,44,109, 161,18,5,-88,17,0,5]],
    [18,[-11,68,-11,-16,24,-42,4,29,114, 73,31,-8,-85,17,0,-3]],
    [22,crouch],[28,idle]],
  uppercut:[[0,idle],[5,[-31,94,12,-41,8,-26,36,26,127, 59,17,0,-73,17,0,-4]],
    [8,[4,111,31,-5,16,21,99,15,130, 66,17,0,-85,17,0,3]],
    [10,[17,157,18,18,23,104,143,36,91, 67,17,0,-78,34,-24,9]],
    [11,[19,162,16,20,24,108,145,37,92, 67,17,0,-77,37,-27,8]],
    [15,[17,165,1,23,22,124,152,24,77, 64,17,0,-65,35,-23,2]],
    [20,[-7,135,9,-18,14,48,143,26,112, 60,17,0,-72,17,0,-4]],[28,idle]],
  airPunch:[[0,flight],[3,[-16,142,7,-41,12,-31,77,46,141, 21,93,-34,-94,51,-20,2]],
    [7,[2,122,53,11,26,23,27,8,77, 29,84,-16,-114,64,-28,11]],
    [8,[3,122,54,13,24,23,26,6,75, 26,81,-17,-113,62,-28,10]],
    [13,[-7,138,27,-18,22,-6,73,31,121, 13,85,-21,-118,59,-33,4]],[18,flight]],
  airKick:[[0,flight],[4,[-14,150,-7,-31,17,-27,73,47,139, 12,113,-31,-97,60,-37,5]],
    [9,[-12,141,-40,-11,31,-64,-10,38,118, 155,93,-23,-111,63,-32,9]],
    [11,[-9,138,-44,-14,34,-66,-13,39,115, 155,85,-25,-114,63,-31,7]],
    [16,[-13,144,-17,-24,22,-37,44,43,122, 57,103,-28,-108,59,-37,4]],[23,flight]],
  airHeavy:[[0,flight],[5,[-14,141,-12,-24,13,145,173,136,191, 21,94,-18,-95,62,-23,1]],
    [8,[-4,135,22,-5,15,95,119,96,133, 24,85,-14,-91,67,-21,4]],
    [11,[2,124,57,1,23,28,35,34,38, 38,64,-27,-117,56,-31,11]],
    [13,[1,121,60,1,24,23,33,29,38, 33,61,-26,-118,57,-35,9]],
    [20,[-6,127,40,-23,18,-13,47,17,90, 24,62,-25,-111,52,-33,3]],[28,flight]],
  throw:[[0,idle],[4,brace],[9,[9,128,22,-12,20,48,69,73,105, 81,17,0,-82,17,0,8]],
    [13,[11,111,17,-23,15,22,95,51,141, 77,17,0,-78,17,0,2]],
    [17,[-17,143,-31,-39,6,75,146,107,154, 60,17,0,-68,17,0,-7]],
    [20,[-22,142,-14,-38,12,35,135,68,148, 57,17,0,-65,17,0,-3]],[27,idle]],
  mirageStep:[[0,idle],[4,crouch],[8,rush],[12,[-19,80,64,-27,25,-63,-29,1,38, 73,17,0,-149,27,-14,16]],
    [15,[14,101,32,20,25,65,89,10,81, 102,17,0,-114,31,-17,13]],
    [18,[26,129,25,29,26,88,112,19,112, 103,17,0,-94,42,-27,11]],
    [23,[19,114,19,9,19,49,123,21,100, 97,17,0,-84,17,0,-3]],
    [30,brace],[35,idle]],
  phantomRush:[[0,idle],[3,crouch],[6,rush],[11,[-14,85,60,-43,21,-72,-25,6,44, 73,17,0,-149,33,-22,16]],
    [14,[-7,102,43,-28,24,-42,45,14,100, 97,17,0,-138,31,-18,16]],
    [17,[21,101,38,22,23,78,99,17,115, 104,17,0,-116,26,-10,13]],
    [20,[16,109,20,-21,20,2,123,9,86, 104,17,0,-114,21,-6,5]],
    [23,[34,101,34,-39,9,7,99,72,88, 114,17,0,-104,27,-12,12]],
    [26,[19,115,24,-26,17,-9,92,24,111, 115,17,0,-94,17,0,4]],
    [30,[38,119,33,-3,25,76,97,85,113, 113,17,0,-94,36,-25,14]],
    [34,[32,138,26,2,23,87,111,95,121, 111,17,0,-86,39,-27,10]],
    [40,[2,122,24,-23,16,-9,86,28,102, 71,17,0,-76,17,0,-4]],[47,idle]],
  dash:[[0,idle],[3,rush],[6,[-17,106,47,-23,21,-74,-28,38,112, 32,52,-39,-135,40,-27,16]],
    [10,[3,113,42,-19,26,-55,21,32,128, 88,17,0,-104,39,-24,11]],[15,idle]],
  dashBack:[[0,idle],[4,[-16,122,-17,-13,8,9,133,51,121, 95,26,-12,-104,37,-25,-10]],
    [9,[-20,140,-13,-12,5,23,138,50,129, 81,42,-27,-105,17,0,-9]],[15,idle]],
  jump:[[0,brace],[4,[-7,161,9,-28,11,-12,125,58,145, 39,58,-26,-81,46,-19,4]],
    [12,flight],[19,[-8,145,22,-33,14,-16,108,34,119, 47,55,-17,-95,52,-30,7]],[24,brace]],
  hurt:[[0,hit],[4,[-20,141,-26,-11,6,-33,36,59,108, 65,17,0,-68,17,0,-8]],[12,brace],[24,idle]],
  airHurt:[[0,stagger],[8,legsUp],[16,stagger],[24,flight]],
  down:[[0,hit],[4,stagger],[8,legsUp],[11,fallen],[13,floor],[16,fallen],[19,fallen],[21,rise],[23,stand],[27,idle]],
  throwTaken:[[0,hit],[5,stagger],[12,legsUp],[18,arc],[22,fallen],[24,floor],[27,fallen],[30,fallen],[33,rise],[36,stand],[39,idle]],
  win:[[0,idle],[5,brace],[11,[1,162,-6,-42,6,41,154,57,155, 51,17,0,-61,17,0,-3]],
    [16,[-6,146,9,-21,11,-31,44,30,84, 68,17,0,-67,17,0,4]],
    [21,[-19,99,38,-46,18,-39,9,27,105, 71,17,0,-103,17,0,9]],[25,[-14,104,33,-41,17,-32,13,26,117, 71,17,0,-103,17,0,3]]]
};
function shape(f){
  const name=f.clip,k=f.clipFrame;
  if(combos[name])return at(combos[name],k);
  if(name==='walk'||name==='walkBack'){
    const d=name==='walk'?1:-1, a=360*k/16, size=168/4;
    function step(n){
      const v=n/8-1;
      if(v<=0)return [d*size*(1-2*n/8),17,0];
      return [d*size*(-C(v*180)),17+25*S(v*180),-22*S(v*180)];
    }
    const front=step((k+8)%16),back=step(k);
    return [-7+5*S(a),136-5*C(a*2),16+4*d,-29-7*S(a),14+5*S(a),
      -8-12*C(a),119+9*S(a),37+10*C(a),141-6*S(a),57+front[0],front[1],front[2],-65+back[0],back[1],back[2],7.2*d];
  }
  if(name==='guard'||name==='lowguard'||name==='crouch'){
    const state={guard,lowguard,crouch}[name];return at([[0,idle],[4,state],[8,state.map((x,i)=>x+([1,5,6,8].includes(i)?3:0))]],k);
  }
  const a=360*k/16;
  return [-12+7*S(a),147+4*C(2*a),17+3*S(a),-32-5*S(a),11+3*S(a),-4-7*S(a),122+6*S(2*a),39+5*S(a),142-6*S(a),57,17,0,-69,17,0,2*S(a)];
}
function anklePair(base,x,y,pitch,near,air){
  const z=near?32:-30;
  const foot={pitch:pitch*rad,yaw:(near?-13:-46)*rad};
  const target=[x,air?y:Math.max(y,16*C(pitch)+Math.max(-39*S(pitch),15*S(pitch))),z];
  const line=plus(target,mul(base,-1)),axis=unit(line),span=len(line);
  const fold=clamp((x-base[0])/97,0,1);
  const bias=near?[1-.84*fold,.08+.92*fold,.29]:[.42,Math.max(0,(x-base[0])/72),-1.42];
  const out=unit(plus(bias,mul(axis,-bias.reduce((q,n,i)=>q+n*axis[i],0))));
  const knee=plus(mix(base,target,.5),mul(out,Math.sqrt(Math.max(2.5,81.5**2-(span/2)**2))));
  return {knee,foot,target};
}
function launch(pt,a,len,z){
  const r=Math.sqrt(len*len-z*z);return plus(pt,[r*S(a),-r*C(a),z]);
}
function side(pt,a,turn,w){
  return plus(pt,[S(turn)*w*C(a),-S(turn)*w*S(a)-4,C(turn)*w]);
}
function prepare(T,model){
  if(!model||model.reiStyled)return;
  model.reiStyled=true;
  const root=model.root;
  const line=(parent,pts,r,color,lit=false)=>{
    const path=new T.CatmullRomCurve3(pts.map(x=>new T.Vector3(...x)));
    const mat=lit?new T.MeshBasicMaterial({color,toneMapped:false}):new T.MeshStandardMaterial({color,roughness:.78});
    const m=new T.Mesh(new T.TubeGeometry(path,20,r,6,false),mat);root.getObjectByName(parent).add(m);
  };
  const shield=(parent,pts,color)=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));const indices=[];
    for(let i=1;i<pts.length-1;i++)indices.push(0,i,i+1);
    geo.setIndex(indices);geo.computeVertexNormals();
    root.getObjectByName(parent).add(new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.89,side:T.DoubleSide})));
  };
  for(const side of [1,-1]){
    const pts=[[28,1,0],[25,3,12*side],[15,5,20*side],[11,-5,22*side],[14,-17,18*side],[24,-24,8*side],[26,-23,0]];
    shield('Head',pts,0x171725);
    line('Head',[[28,3,0],[27,4,11*side],[18,6,20*side],[13,7,22*side]],1.75,0x19d8f6,true);
    line('Head',[[28,3,0],[26.7,4.5,11.6*side],[18,6.5,20*side]],.86,0xd0faff,true);
    line('Head',[[12,-19,20*side],[20,-4,23*side],[26,15,18*side],[34,22,0]],1.61,0x4b4352);
    line('Jacket',[[19,5,side*29],[27,-17,side*23],[30,-25,side*10],[24,-47,-14*side],[11,-76,-32*side]],3.8,0x1c1823);
    line('Jacket',[[18,10,side*27],[27,4,side*21],[31,-5,side*16],[28,-28,20*side],[21,-52,27*side]],1.9,0x0a686e);
    shield('Jacket',[[0,-55,30*side],[15,-64,31*side],[19,-99,37*side],[-23,-125,44*side],[-15,-89,36*side]],0x292835);
    line('Jacket',[[18,-88,36*side],[8,-103,40*side],[-22,-121,44*side]],1,0x766a73);
  }
  for(const name of ['Near ','Far ']){
    line(name+'upper arm',[[0,20,0],[14,15,12],[16,4,17],[13,-12,18]],1.8,0x88828d);
    line(name+'upper arm',[[-8,-10,19],[-3,-15,22],[5,-18,20]],1.1,0x30b8ba);
    line(name+'shin',[[-5,-6,15],[.5,-23,18],[4,-39,15]],1.25,0x0a595a);
  }
}
export function sampleRosterPose(T,f,m,time,p,model){
  prepare(T,model);
  const [x,y,a,twist,yaw,near,fore,far,back,fx,fy,fp,bx,by,bp,gust]=shape(f);
  const h=[x,y,0],c=plus(h,[94*S(a),94*C(a),0]),face=a<0?a*.83+4:a*.67+4;
  const n=plus(c,[36*S(face),36*C(face),3]);
  p.nearShoulder=side(c,a,twist,35);p.farShoulder=side(c,a,twist,-35);
  p.nearHip=side(h,a*.56,yaw,21);p.farHip=side(h,a*.56,yaw,-21);
  const e=launch(p.nearShoulder,near,62,15),hand=launch(e,fore,54,-8);
  const fe=launch(p.farShoulder,far,62,-13),fh=launch(fe,back,54,12);
  const leg=anklePair(p.nearHip,fx,fy,fp,true,!f.grounded),other=anklePair(p.farHip,bx,by,bp,false,!f.grounded);
  p.j=[h,c,n,fe,fh,e,hand,other.knee,other.target,leg.knee,leg.target];
  p.nearFoot=leg.foot;p.farFoot=other.foot;
  p.torsoYaw=(90+twist)*rad;p.hipYaw=(90+yaw)*rad;p.headYaw=.82+twist*.003;
  const lead=f.clip==='punch'||(f.clip==='phantomRush'&&f.clipFrame>=20&&f.clipFrame<=26);
  const hit=launch(lead?fh:hand,lead?back:fore,20,0);
  if(f.action&&!['kick','airKick','sweep'].includes(f.clip))p.contact=hit.slice(0,2).map(v=>Math.round(v*10)/10);
  f.vx=gust;
  f.vy=f.clip==='jump'?18-36*f.t:f.clip==='throwTaken'&&!f.grounded?f.vy:0;
  if(f.pose==='down')p.t=clamp((140-c[1])/100,0,1);
  return p;
}
