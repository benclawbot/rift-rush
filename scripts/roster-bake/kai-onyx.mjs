// Offline-only clean-up pass for Kai and Onyx. The authored motion and combat
// clocks remain the source of the contact ticks; these keys affect art only.
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function key(v,x,y,z,t){v[0]=mix(v[0],x,t);v[1]=mix(v[1],y,t);v[2]=mix(v[2],z,t)}
function travel(v,x,y,z=0){v[0]+=x;v[1]+=y;v[2]+=z}
function roll(p,x,y,twist){
  travel(p.j[0],x*.65,y*.72);travel(p.nearHip,x*.65,y*.72);travel(p.farHip,x*.65,y*.72);
  for(const v of [p.j[1],p.j[2],p.nearShoulder,p.farShoulder])travel(v,x,y);
  p.torsoYaw+=twist;
  travel(p.nearShoulder,twist*31,twist*8,twist*12);
  travel(p.farShoulder,-twist*31,-twist*8,-twist*12);
}
export function sampleRosterPose(T,f,motion,time,p){
  if(f.id!==0&&f.id!==2)return p;
  const [h,c,n,fe,fw,e,w,fk,fa,k,a]=p.j, stone=f.id===2;
  const {nearHip:nh,farHip:fh,nearShoulder:ns,farShoulder:fs,nearFoot:shoe,farFoot:boot}=p;
  const clip=f.clip||f.action?.name||f.pose, frame=f.clipFrame??f.poseFrames;
  const move=f.action?.move, hit=move?.strikes[0],first=hit?.frame??0,last=first+(hit?.active||1)-1;
  const t=f.t, active=move?smooth((frame/first-.52)/.48)*(1-smooth((frame-last)/(move.duration-1-last)/.56)):0;
  const coil=move?Math.sin(Math.PI*smooth(frame/first)):0;
  const strike=clip==='airKick'||clip==='kick';
  const hang=f.pose==='down';
  // Knees follow the sole rather than rotating behind the planted foot.
  // The rear boot is seen at a three-quarter angle, not parallel to the lead.
  shoe.yaw=mix(shoe.yaw,-.19,shoe.plant);
  boot.yaw=mix(boot.yaw,-.87,boot.plant);
  if(!hang){
    const wb=boot.plant,wn=shoe.plant;
    const back=Math.max(fa[0]+8,.5*(fa[0]+fh[0])+6);
    fk[0]=mix(fk[0],back,wb*.7);
    fk[1]=mix(fk[1],Math.max(36,(fh[1]+fa[1])*.5-1),wb*.78);
    fk[2]=mix(fk[2],fa[2]-34,wb*.75);
    k[0]=mix(k[0],Math.min(a[0]+(stone?20:19),Math.max(a[0]+9,k[0])),wn*.56);
    k[1]=mix(k[1],Math.max(33,(nh[1]+a[1])*.5+5),wn*.33);
    if(f.pose==='lowguard'||f.pose==='crouch'){
      key(fk,fa[0]+10,58,fa[2]-64,.7);
      key(k,a[0]+23,79,a[2]+15,.8);
    }
  }
  if(f.pose==='idle'||f.pose==='walk'||f.pose==='guard'||f.pose==='lowguard'||f.pose==='crouch'){
    const idle=f.pose==='idle',guard=f.pose.endsWith('guard'), b=frame*Math.PI/8;
    const pulse=Math.sin(b), rate=Math.sin(b*2+.88),rock=idle?pulse*(stone?5:8):0;
    roll(p,rock,idle?(stone?3.5:5)*rate:0, (stone?-.13:-.18)+rock*.012);
    const guarded=clip==="kickGuard"?1:guard?smooth(frame/5):0;
    key(w,c[0]+(stone?18:24)+8*guarded-(idle?rate*5:0),c[1]-(stone?33:21)+guarded*37+(idle?pulse*7:0),43,.95);
    key(e,c[0]-(stone?55:39)+guarded*31,c[1]-(stone?85:78)+guarded*16,53,.89);
    key(fw,c[0]+(stone?89:73)-guarded*19+(idle?rate*6:0),c[1]-2+guarded*21-(idle?rate*6:0),-26,.92);
    key(fe,c[0]+(stone?71:55),c[1]-65+guarded*12,-54,.95);
    p.headYaw-=.11;
    if(idle){travel(n,-rock*.44,-2*rate);travel(k,rock*.5,rate*2);travel(fk,rock*.44,rate*2)}
  }
  // Camera-side forearm intercept; the outward knuckle meets the boot
  // at (27,238) in a mirrored gap-119 block. Play backwards to recover.
  if(stone&&clip==="kickGuard"){
    const intercept=smooth(t);
    key(w,24,220,50,intercept);
    key(e,-3,171,58,intercept);
    key(fw,63,287,-24,intercept);
    key(fe,57,222,-45,intercept);
    roll(p,-6*intercept,-9*intercept,-.05*intercept);
    p.contact=[27,238];
  }
  if(clip==='punch'||clip==='heavy'){
    // An extended lead arm should have a continuous line through the wrist,
    // while the off hand stays in view to protect the chin.
    const isJab=clip==='punch';
    key(e,mix(ns[0],w[0],.51),mix(ns[1],w[1],.51)+(isJab?-6:5),mix(ns[2],w[2],.5)+22,active);
    key(fw,n[0]+35,n[1]-40,-23,active);
    key(fe,c[0]+34,c[1]-69,-48,active);
    travel(n,-8*active,2*active);
  }
  if(strike){
    // Unfold from the thigh at the contact frame. A tucked heel at the apex
    // was reading as a seated pose. The far leg stays behind the silhouette.
    key(k,mix(nh[0],a[0],.51),mix(nh[1],a[1],.51)+9,(a[2]+nh[2])/2+18,active);
    shoe.pitch=mix(shoe.pitch,clip==='kick'?.79:.51,active);
    key(e,ns[0]-36,ns[1]-60,47,active);
    key(w,e[0]-48,e[1]+22,32,active);
    key(fw,c[0]+92,c[1]+6,-19,active);
    if(clip==='kick')boot.yaw=mix(boot.yaw,-1.38,active);
    else key(fk,fh[0]-40,fh[1]-63,-56,active);
    // Show the knee leading the boot before the full extension.
    travel(k,11*coil,10*coil);
  }
  if(clip==='sweep'){
    key(k,mix(nh[0],a[0],.53),mix(nh[1],a[1],.53)+6,47,active);
    key(fk,-50,34,-86,active);
    key(e,-144,83,39,active);
    key(w,-132,26,45,active);
    key(fw,c[0]+87,c[1]+4,-31,active);
    key(fe,c[0]+48,c[1]-54,-41,active);
    shoe.pitch=mix(shoe.pitch,.02,active);
  }
  if(clip==='uppercut'){
    key(e,ns[0]+61,ns[1]+36,55,active);
    travel(n,-16*active,-4*active);
    key(fw,c[0]-53,c[1]-67,-24,active);
    key(fe,c[0]-21,c[1]-92,-61,active);
  }
  if(clip==='throw'){
    key(fe,fs[0]+56,fs[1]-56,-43,active);
    key(e,ns[0]+36,ns[1]-62,62,active);
    key(fw,151,276,-21,active);
    key(w,138,214,44,active);
  }
  if(clip==='airPunch'||clip==='airHeavy'){
    key(fk,fh[0]-46,fh[1]-63,-48,active);
    key(k,nh[0]+65,nh[1]-12,50,active);
    key(a,nh[0]+3,nh[1]-78,37,active);
    shoe.pitch=mix(shoe.pitch,-.52,active);
    if(clip==='airPunch')key(fw,c[0]+47,c[1]-37,-24,active);
    else key(fw,w[0]+27,w[1]+19,-22,active);
  }
  // The amber fighter cups a small charge low, then throws both hands into
  // a wide, two-level release on Storm. The opposing gauntlets never merge.
  if(clip==='riftBurst'||clip==='riftStorm'||f.id===0&&['super','special'].includes(clip)){
    const storm=f.pose==='super';
    key(fw,-3,storm?244:198,-27,coil);
    key(w,-55,storm?148:160,39,coil);
    key(e,-103,162,56,coil);
    key(fe,37,storm?204:147,-60,coil);
    p.torsoYaw-=.21*coil;
    key(w,storm?157:116,storm?156:151,53,active);
    key(fw,storm?153:126,storm?248:203,-25,active);
    key(e,storm?85:57,storm?170:181,71,active);
    key(fe,storm?94:85,storm?204:182,-48,active);
    travel(n,-5*active,-6*active);
  }
  // Onyx's shoulder rush is a compact brace; the finisher fully uncoils
  // from a low squat into a long hammer strike.
  if(clip==='faultLine'||clip==='faultBreaker'||f.id===2&&['super','special'].includes(clip)){
    const breaker=f.pose==='super';
    key(w,breaker?-109:-9,breaker?266:244,39,coil);
    key(e,breaker?-106:-71,breaker?198:177,53,coil);
    key(fw,63,breaker?167:215,-21,coil);
    key(fe,39,150,-51,coil);
    travel(n,-10*coil,-7*coil);
    if(breaker){
      key(w,214,201,56,active);key(e,174,223,63,active);
      key(fw,164,266,-18,active);key(fe,182,201,-57,active);
      p.contact=[w[0]+20,w[1]-10];
    }else{
      key(w,161,241,51,active);key(e,116,166,74,active);
      key(fw,111,154,-22,active);key(fe,69,156,-59,active);
      p.contact=[w[0]+9,w[1]+11];
    }
    travel(n,-18*active,4*active);
  }
  if(hang){
    // Seal the hard landing before the get-up clip. Flatten the legs against
    // the stage and counter-rotate the boots instead of burying the soles.
    const spill=clip==='throwTaken', phase=spill?frame/39:t;
    const fall=smooth((phase-.04)/.46);
    const rise=spill?smooth((phase-.77)/.23):smooth((phase-.69)/.31);
    const down=fall*(1-rise);
    const arc=spill?Math.sin(Math.PI*Math.min(1,phase/.56)):0;
    const rest=Math.max(down,spill&&frame>=22?1-rise:0);
    key(h,-16,32,0,rest);key(n,-147,38,5,rest);key(c,-111,47,2,rest);
    key(ns,-102,47,34,rest);key(fs,-98,41,-27,rest);
    key(nh,-3,31,20,rest);key(fh,-19,29,-20,rest);
    key(e,-62,21,40,rest);key(w,-4,31,52,rest);
    key(fe,-133,29,-40,rest);key(fw,-192,32,-33,rest);
    key(k,66,37+27*arc,38,rest);key(a,139,18+66*arc,35,rest);
    key(fk,40,74+26*arc,-55,rest);key(fa,100,22+53*arc,-32,rest);
    shoe.pitch=mix(shoe.pitch,1.38,rest);boot.pitch=mix(boot.pitch,1.01,rest);
    for(const point of [k,fk,e,fe])point[1]=Math.max(23,point[1]);
  }
  return p;
}
