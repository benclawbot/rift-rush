// Vesper: action sequence authored for pre-rendered atlas. Angles use stage coordinates.
const d=Math.PI/180, sin=a=>Math.sin(a*d),cos=a=>Math.cos(a*d);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const add=(v,w)=>v.map((a,i)=>a+w[i]);
const sub=(v,w)=>v.map((a,i)=>a-w[i]);
const len=v=>Math.hypot(...v);
const times=(v,s)=>v.map(a=>a*s);
const vec=(v,r)=>times(v,r/Math.max(1e-6,len(v)));
const axis=(a,y,z=0)=>[sin(a)*y,cos(a)*y,z];
const launch=(angle,r,z=0)=>[sin(angle)*Math.sqrt(r*r-z*z),-cos(angle)*Math.sqrt(r*r-z*z),z];
const side=(o,yaw,w,a,off)=>add(o,[sin(yaw)*w*cos(a)+off*sin(a),-sin(yaw)*w*sin(a)+off*cos(a),cos(yaw)*w]);
const eased=(keys,t)=>{
 if(t<=keys[0][0])return keys[0].slice(1);
 for(let i=1;i<keys.length;i++){
   if(t>keys[i][0])continue;
   const a=keys[i-1],b=keys[i],z=keys[i-2]||a,w=keys[i+1]||b;
   const dt=b[0]-a[0],u=(t-a[0])/dt;
   return a.slice(1).map((x,j)=>{
     const k=j+1,y=b[k],sa=(x-z[k])*(y-x)<=0?0:(y-z[k])/(b[0]-z[0]),sb=(w[k]-y)*(y-x)<=0?0:(w[k]-x)/(w[0]-a[0]);
     return x+(y-x)*u*u*(3-2*u)+dt*(sa*(1-u)-sb*u)*u*(1-u);
   });
 }
 return keys.at(-1).slice(1);
};
// x, hip, rib tilt, shoulders open, hip open, head tilt, near arm and forearm, far arm and forearm, hair flung
const idle=[-5,165,9,-34,3,7,4,134,51,149,0];
const baseFeet=[44,24,-18,0,-57,24,-43,0];
// The left support shoe stays planted through frame 18, then takes a short recovery step.
const kickKeys=[
 [0,...idle],
 [3,-18,153,13,-39,0,8,-7,127,43,146,-.08],
 [6,-31,164,-1,-30,15,5,-15,108,52,145,.1],
 [8,-19,173,-23,-19,29,-4,-27,87,41,125,.24],
 [9,-9,170,-32,-11,32,-7,-42,62,27,120,.28],
 [11,-13,169,-34,-10,33,-10,-48,45,20,115,.21],
 [13,-19,169,-26,-12,32,-10,-43,59,21,128,.07],
 [16,-30,165,-6,-23,16,3,-22,103,42,146,-.14],
 [19,-25,155,10,-35,1,8,7,139,55,148,-.15],
 [21,-17,152,13,-38,0,7,12,145,51,149,-.07],
 [24,...idle],
];
const kickFeet=[
 [0,...baseFeet],[2,...baseFeet],
 [4,22,54,-15,-24,-61,24,-43,0],
 [6,20,106,-8,-21,-65,24,-43,0],
 [7,50,141,-7,-21,-67,24,-43,0],
 [8,102,163,-5,-6,-69,24,-43,0],
 [9,157,179,-3,67,-71,24,-43,0],
 [11,154,183,-4,67,-75,24,-43,0],
 [13,119,152,-10,22,-77,24,-43,0],
 [16,23,103,-14,-26,-77,24,-43,0],
 [19,38,43,-18,-17,-77,24,-43,0],
 [20,44,24,-18,0,-75,29,-42,-2],
 [22,44,24,-18,0,-65,35,-42,-10],
 [24,...baseFeet]
];
const throwKeys=[
 [0,2,158,-8,-25,5,-4,-5,123,38,134,-.10],
 [3,4,159,-21,-27,3,-15,0,103,60,120,-.30],
 [6,11,151,-40,-24,2,-36,30,108,87,126,-.1],
 [10,14,136,-62,-26,3,-61,77,126,113,165,.2],
 [14,14,111,-79,-22,4,-73,101,144,145,188,.34],
 [18,13,68,-91,-19,7,-79,96,132,116,168,.11],
 [22,11,32,-90,-15,7,-83,84,128,87,97,-.13],
 [24,13,37,-94,-15,5,-87,83,146,81,101,-.22],
 [27,12,32,-91,-14,2,-82,78,127,84,99,-.24],
 [29,8,33,-87,-18,0,-70,74,123,87,115,-.22],
 [31,-5,39,-65,-28,4,-41,42,98,87,131,.41],
 [33,-18,54,-28,-39,6,-6,-19,16,62,115,.21],
 [35,-24,95,17,-43,6,7,-40,-6,66,125,.08],
 [37,-16,126,22,-39,4,10,-9,83,68,136,-.11],
 [39,...idle]
];
// Angles for free-flight leg: knee leads, then its foot; lag behind the hips alternates.
const thrownLegs=[
 [0,...baseFeet],
 [3,75,29,-14,-5,-38,20,-33,0],
 [6,112,71,-8,15,-7,6,-22,-12],
 [10,151,154,-6,48,47,3,-19,17],
 [14,152,181,-10,77,102,12,-21,24],
 [18,123,136,-12,73,150,15,-19,58],
 [22,111,52,-15,36,161,20,-19,71],
 [24,117,80,-17,59,159,26,-19,73],
 [27,124,35,-18,34,161,20,-19,63],
 [29,119,25,-15,7,157,20,-21,48],
 [31,96,24,-14,0,130,23,-26,17],
 [33,62,24,-14,0,70,24,-29,0],
 [35,41,24,-19,0,-28,26,-37,-1],
 [37,44,24,-18,0,-57,24,-43,0],
 [39,...baseFeet]
];
export function sample(type,t){
 let body=idle.slice(),feet=baseFeet.slice();
 const phase=360*t/16;
 if(type==='idle'||type==='walk'){
    body[0]+=Math.sin(phase*d)*3.4;body[1]+=sin(phase*2)*3;
    body[2]+=sin(phase-22)*1.7;body[3]+=sin(phase)*3;body[6]+=sin(phase+20)*5;body[7]+=sin(phase*2)*2.3;
    body[8]+=sin(phase+30)*4;body[9]+=sin(phase*2)*3.3; body[10]=sin(phase-60)*.07;
 } 
 if(type==='walk'){
    const motion=p=>{
      // Forward support leg spans the rear half of the stride. The other boot passes.
      const k=p%16;
      if(k<=8)return [15-30*k/8,0,0];
      const w=(k-8)/8;return [-15+30*w-Math.sin(2*Math.PI*w)*6,15*sin(w*180),-17*sin(180*w)*cos(w*90)];
    };
    const [fr,fl,ft]=motion((t+8)%16),[br,bl,bt]=motion(t);
    feet=[44+fr,24+fl,-18,ft,-57+br,24+bl,-43,bt];
    body[1]=157+4*sin(2*phase-90);
    body[2]+=4;body[3]+=6*sin(phase);body[6]-=10*cos(phase);body[8]+=8*cos(phase);
    body[10]-=.11;
 } else if(type==='punch'){
    body=eased([[0,...idle],[3,-10,160,4,-28,2,5,9,141,34,135,-.09],
      [5,1,165,10,-40,-8,9,11,147,64,130,-.03],[7,14,164,19,-53,-12,12,23,156,92,96,.19],
      [8,13,163,20,-54,-14,13,26,154,94,99,.16],[11,6,160,13,-39,-9,9,12,146,65,132,.03],[15,-6,161,6,-29,2,7,4,139,43,154,-.15],[18,...idle]],t);
    feet[4]=-57+8*sin(180*t/18);
 } else if(type==='kick'||type==='closeKick'){
    body=eased(kickKeys,t);feet=eased(kickFeet,t);
    feet[4]=t<20?-57-clamp(2*(t-2),0,20):feet[4];
    if(type==='closeKick'&&t>=6&&t<=16){
      feet=eased([[5,...eased(kickFeet,5)],[7,40,142,-8,-4,-67,24,-43,0],[9,61,202,-6,48,-71,24,-43,0],[11,60,201,-5,49,-75,24,-43,0],[13,49,168,-5,22,-77,24,-43,0],[15,39,116,-13,-16,-77,24,-43,0],[17,...eased(kickFeet,17)]],t);
      feet[4]=-57-clamp(2*(t-2),0,20);
      body[0]-=35*sin((t-5)*15);
      body[2]+=4*sin((t-5)*15);
      body[8]+=52*sin((t-5)*15);body[9]+=31*sin((t-5)*15);
      body[6]+=8*sin((t-5)*15);body[7]+=13*sin((t-5)*15);
    }
 }
 else if(type==='throwTaken'){body=eased(throwKeys,t);feet=eased(thrownLegs,t)}
 const [x,y,a,twist,yaw,ha,r1,r2,l1,l2,hair]=body;
 const pelvis=[x,y,0],chest=add(pelvis,axis(a,65)),head=add(chest,axis((a+ha)/2+4,44));
 const nearShoulder=side(chest,twist,34.5,a,14),farShoulder=side(chest,twist,-34.5,a,14);
 const nearHip=side(pelvis,yaw,19,a*.54,-3),farHip=side(pelvis,yaw,-19,a*.54,-3);
 const nearElbow=add(nearShoulder,launch(r1,52.9,17)),farElbow=add(farShoulder,launch(l1,52.9,-7));
 const nearFist=add(nearElbow,launch(r2,41.5,-18)),farFist=add(farElbow,launch(l2,41.5,14));
 const leg=(start,[x,y,rot,pitch],near)=>{
    const z=near?31:-27;
    const v=sub([x,y,z],start),ankle=add(start,vec(v,Math.min(154.5,len(v))));
    const k=clamp((x-start[0])/74,0,1),
        bend=near?[(1-k)*1+k*.15,.06+.94*k,type==='closeKick'&&t>=6&&t<=16?1.2:.28]:[.47,Math.max(0, (x-start[0])/60),-1.35];
    const step=vec(sub(ankle,start),1);
    const up=vec(sub(bend,times(step,bend.reduce((q,n,i)=>q+step[i]*n,0))),1);
    const knee=add(add(start,times(sub(ankle,start),.5)),times(up,Math.sqrt(Math.max(0,77.5*77.5-(len(sub(start,ankle))/2)**2))));
    const foot={yaw:rot*d,pitch:pitch*d}; 
    return {shoe:[ankle[0],ankle[1]-7.288,ankle[2]],foot,knee,ground:[ankle[0],ankle[1]-24.288,ankle[2]],tip:[ankle[0]+36*cos(pitch)*cos(rot)+15*sin(pitch),ankle[1]+36*sin(pitch)-15*cos(pitch)]};
 };
 const n=leg(nearHip,feet,true),f=leg(farHip,feet.slice(4),false);
 const j=[pelvis,chest,head,farElbow,farFist,nearElbow,nearFist,f.knee,f.shoe,n.knee,n.shoe];
 const pose={j,nearShoulder,farShoulder,nearHip,farHip,nearFoot:n.foot,farFoot:f.foot,torsoYaw:(90+twist)*d,hipYaw:(90+yaw)*d,headYaw:1.16,headFollow:Math.abs(a)<.002?0:ha/a,pelvisFollow:.54,ponytail:[0,1,2].map(i=>[hair*(1+i*.21),.065*sin(phase*.64-i*34),-.05*cos(phase*.74-i*25)])};
 const round=a=>a.map(x=>Math.round(x*10)/10);
 return {pose,feet:[round(n.ground),round(f.ground)],tip:type==="punch"?round([farFist[0]+14,farFist[1]]):round(n.tip)};
}

