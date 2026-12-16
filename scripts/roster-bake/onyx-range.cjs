// Onyx is unusually wide: the old lead boot alone reached past the
// centreline of a point-blank mirror match. Author whole tighter poses
// off-line, sharing the original clock and the distance selector used by
// the other fighters. Never change the source keys or combat geometry.
const variants=new Map();
for(const key of ['idle','guard','lowguard','crouch','walk','walkBack','kickGuard']){
  variants.set('tight'+key[0].toUpperCase()+key.slice(1),{key,tight:true});
}
for(const key of ['punch','kick','heavy'])for(const range of ['close','mid']){
  variants.set(range+key[0].toUpperCase()+key.slice(1),{key,close:range==='close'});
}

function addRanges(book){
  if(book.slug!=='onyx')return;
  for(const [variant,{key}] of variants){
    book.clips[variant]=book.clips[key];
    book.ticks[variant]=book.ticks[key];
  }
}

const q=x=>Math.round(x*10)/10;
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
function compress(sample,{key,tight,close}){
  const {f,profile}=sample;
  const p=structuredClone(sample.p),rect=structuredClone(sample.rect);
  const {j,nearShoulder,farShoulder,nearHip,farHip}=p;
  const [hip,chest,head,leadElbow,leadHand,elbow,hand,backKnee,heel,knee,foot]=j;
  const oldToe=foot[0],oldWrist=hand[0];
  // Bring the boot in and seat the hip over the newly bent knee.
  const narrow=tight||close;
  const guard=key==='kickGuard';
  const move=f.action?.move,beat=move?.strikes[0],t=f.clipFrame;
  const end=beat&&beat.frame+(beat.active??1)-1;
  const hit=beat?smooth((t-beat.frame*.42)/(beat.frame*.58))*
      (1-smooth((t-end)/(move.duration-1-end))):0;
  const kick=key==='kick';
  const step=narrow?47:17;
  const torso=narrow?30:12;
  const reach=(close?98:137)+(key==='punch'?9:0);
  const shorten=beat?sample.rect.contact[0]-reach:0;
  const travel=Math.max(0,shorten-torso)*hit;
  const lean=kick?0:travel*.45;
  for(const point of [hip,nearHip,farHip,chest,nearShoulder,farShoulder,head,leadElbow,leadHand,elbow,hand]){
    point[0]-=torso+lean;
  }
  if(tight){
    // Leave the raised intercept where the incoming boot will meet it.
    if(guard){
      const cover=smooth(t/8);
      // Angle the lower arm across incoming waist-level kicks without
      // lowering the original high knuckle intercept.
      elbow[0]+=48*cover;
      elbow[1]-=6*cover;
      hand[0]+=torso*cover;
    }
    if(!guard){
      leadHand[0]=Math.min(key.endsWith('guard')?34:64,leadHand[0]);
      leadElbow[0]=Math.min(28,leadElbow[0]);
    }
  }
  heel[0]-=narrow?32:11;
  backKnee[0]-=torso+lean*.5;
  if(tight){
    foot[0]=Math.min(9,oldToe-step);
    knee[0]=Math.min(23,knee[0]+(foot[0]-oldToe)*.79);
  }else if(kick){
    const tuck=Math.max(0,shorten-step)*hit;
    foot[0]-=step+tuck;
    knee[0]-=step*.85+tuck*.53;
    knee[1]+=(close?45:27)*hit;
  }else{
    foot[0]-=step+hit*(close?7:10);
    knee[0]-=step+hit*(close?17:14);
    hand[0]-=travel-lean;
    elbow[0]-=(travel-lean)*.58;
    elbow[1]-=(close?35:19)*hit;
    hand[1]-=hit*(key==='heavy'?0:5);
  }
  rect.feet[0][0]=q(foot[0]);
  rect.feet[1][0]=q(heel[0]);
  rect.tip[0]=q(rect.tip[0]+foot[0]-oldToe);
  if(kick)rect.contact=rect.tip.slice();
  else if(!guard){
    rect.contact[0]=q(rect.contact[0]+hand[0]-oldWrist);
    rect.contact[1]=q(rect.contact[1]+hand[1]-sample.p.j[6][1]);
  }
  return {p,rect,f,profile};
}
module.exports={variants,addRanges,compress};
