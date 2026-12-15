// Original hand-inked cast effects. No combat state, time, textures or extra
// render passes. One caller-provided age drives the silhouettes and fallout.
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const TAU=Math.PI*2;
const rand=(seed,n)=>{const q=Math.sin(seed*.171+n*78.233)*43758.5453;return q-Math.floor(q);};
const hull=(c,path,style)=>{
  c.beginPath();c.moveTo(path[0],path[1]);
  for(let i=2;i<path.length;i+=2)c.lineTo(path[i],path[i+1]);
  c.closePath();c.fillStyle=style;c.fill();
};
function stroke(c,shape,color,t=0,grain=0,cut=0){
  const x=(n)=>shape[n]+Math.sin(n*.69-t*7.6)*grain;
  const y=(n)=>shape[n]+Math.sin(n*.44+t*9.7)*grain*.53;
  c.beginPath();c.moveTo(x(0),y(1));
  for(let n=2;n<shape.length;n+=6)c.bezierCurveTo(x(n),y(n+1),x(n+2),y(n+3),x(n+4),y(n+5));
  c.closePath();
  // Small dry breaks are part of the shape, not an alpha knockout of the
  // characters or arena beneath it.
  if(cut)for(let i=0;i<3;i++){
    const cx=-56+32*i+12*Math.sin(t*7+i),cy=-41+9*i+8*Math.cos(t*8+i);
    c.moveTo(cx,cy);c.lineTo(cx+20*cut,cy-8*cut);c.lineTo(cx+8*cut,cy+1);c.closePath();
  }
  c.fillStyle=color;c.fill(cut?'evenodd':'nonzero');
}
const grad=(c,x,y,a,b,...stops)=>{
  const g=c.createLinearGradient(x,y,a,b);for(let i=0;i<stops.length;i+=2)g.addColorStop(stops[i],stops[i+1]);return g;
};
function haze(c,x,y,rx,ry,alpha,col,soft){
  if(alpha<.01)return;
  c.save();c.translate(x,y);c.scale(rx,ry);c.globalAlpha=alpha;
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,col);g.addColorStop(.37,soft);g.addColorStop(1,'#0000');
  oval(c,0,0,1,1,g);c.restore();
}
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
function filament(c,x,y,dx,dy,bend,w,color){
  c.beginPath();c.moveTo(x,y);
  c.bezierCurveTo(x+dx*.26+bend,y+dy*.25,x+dx*.74+bend,y+dy*.70,x+dx,y+dy);
  c.bezierCurveTo(x+dx*.75+bend+w,y+dy*.65,x+dx*.38+bend+w,y+dy*.27,x,y);
  c.fillStyle=color;c.fill();
}
function oval(c,x,y,w,h,col){
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=col;c.fill();
}
const FLARE=[
  -26,38,
  -35,18,-67,-6,-48,-39,
  -48,-14,-30,-10,-27,-23,
  -25,-45,-42,-56,-30,-83,
  -26,-63,-9,-73,-14,-99,
  -16,-132,19,-155,18,-191,
  44,-160,27,-136,33,-114,
  50,-133,49,-144,50,-159,
  71,-126,53,-107,56,-88,
  70,-101,76,-92,81,-117,
  95,-78,62,-61,67,-41,
  86,-49,94,-50,99,-73,
  108,-48,80,-19,74,-15,
  65,1,63,19,37,36,
  18,51,-11,56,-26,38,
];
const FIRE_SILK=[
  -14,30,
  -13,11,-37,-8,-22,-35,
  -20,-18,-9,-11,-7,-15,
  9,-32,-18,-59,0,-75,
  7,-62,14,-65,15,-80,
  17,-103,12,-122,27,-148,
  26,-120,49,-91,28,-62,
  43,-70,51,-81,49,-92,
  69,-69,47,-48,44,-36,
  61,-44,70,-46,76,-60,
  81,-32,48,-21,48,-5,
  41,21,15,42,-14,30,
];
const CINDER=[
  -8,16,
  -17,5,-14,-9,-8,-12,
  -6,4,6,5,9,-7,
  14,-20,1,-32,22,-51,
  16,-34,33,-28,26,-13,
  40,-17,45,-25,46,-34,
  57,-17,33,12,29,19,
  17,27,0,28,-8,16,
];
function fire(c,u,alpha,power,low,seed){
  const plume=clamp(u/.19),pull=clamp((u-.35)/.55),fade=(1-u)**.64,body=1-smooth((u-.30)/.31);
  // Fire uncurls upward while the outer soot ribbon keeps a longer tail.
  haze(c,13+25*u,-36-21*u,85+46*u,112+35*u,alpha*fade*.84,'#ff8f2777','#d14d254b');
  if(!low)haze(c,-31,-44-49*u,84,95,alpha*fade*.35,'#ffc13482','#ed553743');
  c.save();c.translate(3+14*u,-8*u);c.rotate(.07+.14*u+.12*Math.sin(u*11));
  c.scale(power*(.51+.40*plume+.22*pull),power*(.30+.68*plume+.19*pull));
  if(body>.01){
    c.globalAlpha=alpha*fade*.73*body;
    c.save();c.translate(7,-15-10*pull);c.scale(1.08,1.13);
    stroke(c,FLARE,'#9e3350',u*1.4,7);c.restore();
    const fill=grad(c,-23,35,38,-186,0,'#b73b19',.28,'#f67b25',.48,'#ff6b16',.71,'#ffa532',1,'#f34430');
    c.globalAlpha=alpha*fade*.94*body;stroke(c,FLARE,fill,u,8+3*plume);
    c.globalAlpha=alpha*Math.max(0,1-u*1.08)*.92*body;
    stroke(c,FIRE_SILK,grad(c,-4,40,40,-135,0,'#ff9519',.36,'#ffdf68',.60,'#fff0a1',.85,'#ff9c2e',1,'#ff721a'),u*.91,7);
    c.globalAlpha=alpha*Math.max(0,1-u*1.4)*.98*body;
    stroke(c,CINDER,grad(c,-10,28,23,-54,0,'#fff5ce',.53,'#fff7de',1,'#ffb840'),u*1.28,4);
  }
  // Thin folded tongues burst out of the core before detaching into
  // drifting wisps. They are not scaled copies of the first outline.
  for(let j=0;j<(low?5:10);j++){
    const r=rand(seed,30+j),d=rand(seed,17+j),s=rand(seed,93+j);
    const spread=smooth(u/.9),xs=-28+104*r+(s-.18)*85*spread,ys=16-107*d*u-56*spread;
    const dy=-(39+78*s)*(1-.41*u),dx=(r-.6)*53+34*u, bend=(d-.49)*(36+6*u);
    const visible=1-smooth((u-(.27+d*.17))/(.32+s*.18));
    c.globalAlpha=alpha*fade*visible*(.37+.52*d);
    filament(c,xs,ys,dx,dy,bend,2+12*r*(1-u),j%3===0?'#fff5c3':j%3===1?'#ffd74c':'#ff5924');
  }
  c.restore();

  const n=low?7:16;
  c.globalAlpha=alpha*fade*.80;
  for(let i=0;i<n;i++){
    const j=rand(seed,i+1), k=rand(seed,i+23),l=rand(seed,i+57);
    const d=18+48*u, x=(j-.51)*d*2+12*u+(84+42*j)*u*k;
    const y=(l-.23)*43-((74+132*k)*u)*power;
    const len=(10+11*j)*(1-.61*u);
    hull(c,[x-y*.018,y-1,x+len*.78,y-len*.51,x+len*(.23+j*.37),y+len*.25,x-1.4,y+len*.35],i%5===0?'#fff0b3':i%3===1?'#e95725':'#ffaa44');
  }
  if(u>.28){
    c.globalAlpha=alpha*fade*.17*clamp((u-.28)*4);
    c.save();c.rotate(.21*u);
    oval(c,22+51*u,-51-90*u,24+23*u,13+12*u,'#532439');
    oval(c,46+59*u,-68-100*u,17+17*u,12+12*u,'#793447');
    c.restore();
  }
}

const INK=[
 -118,24,
 -124,4,-111,-33,-81,-58,
 -61,-74,-28,-84,9,-85,
 -13,-76,-33,-61,-40,-45,
 -12,-68,44,-64,79,-46,
 96,-36,111,-24,125,-5,
 73,-34,33,-43,7,-37,
 -17,-32,-36,-10,-33,7,
 -32,22,-20,31,14,37,
 -32,46,-61,34,-73,10,
 -72,25,-65,36,-55,44,
 -83,41,-113,34,-118,24,
];
const INK_EDGE=[
 -97,-5,
 -87,-36,-38,-68,25,-57,
 48,-54,86,-37,114,-14,
 82,-33,54,-38,39,-35,
 3,-39,-18,-34,-47,-21,
 -32,-36,-15,-42,0,-46,
 -60,-44,-75,-22,-97,-5,
];
const INK_TAIL=[
  111,-5,
  115,38,73,66,18,67,
  28,63,39,53,45,45,
  0,65,-26,65,-68,45,
 -81,38,-86,36,-103,25,
 -73,35,-53,35,-17,35,
  16,32,54,6,60,-7,
  60,5,57,15,49,24,
  85,13,92,4,111,-5,
];
function ink(c,u,alpha,power,low,seed){
  const fade=(1-u)**.83, bloom=1-(1-u)**3,body=1-smooth((u-.34)/.34);
  haze(c,-18+20*u,-7-16*u,125+16*u,76+19*u,alpha*fade*.65,'#d539894c','#d8399255');
  c.translate(-15+17*u,-2-15*u);
  c.rotate(-.43+.53*bloom);c.scale(power*(.64+.52*bloom),power*(.67+.43*bloom));
  // Separate dark lower paint pass from the pink stroke. No additive haze:
  // the untouched crescent-shaped negative space shows both fighter sprites.
  if(body>.01){
    c.save();c.translate(-3,4);c.scale(1.06,1.09);
    c.globalAlpha=alpha*fade*.93*body;stroke(c,INK,'#552156',u,6);stroke(c,INK_TAIL,'#57205c',u*1.2,7);c.restore();
    c.globalAlpha=alpha*fade*.94*body;
    stroke(c,INK,grad(c,-105,30,86,-49,0,'#7d285d',.21,'#a43882',.46,'#f859a0',.74,'#ff82ba',1,'#fc4069'),u,7.8,body*.8);
    c.globalAlpha=alpha*fade*.9*body;
    stroke(c,INK_TAIL,grad(c,-71,54,103,-22,0,'#682577',.40,'#d13989',.80,'#f784bc',1,'#ff4a97'),u*2,8.3);
    c.globalAlpha=alpha*fade*.91*body;
    stroke(c,INK_EDGE,grad(c,-56,-60,93,-18,0,'#fb5eaa',.35,'#ffe2be',.59,'#ffbad7',1,'#ffa0bb'),u*1.1,4.5);
  }
  // Individual curled bristles continue outward after the solid stroke
  // disintegrates. Their lengths/directions are staggered rather than a ghost.
  for(let i=0;i<(low?6:14);i++){
    const z=rand(seed,i+19),a=rand(seed,i+5),d=rand(seed,i+131),sign=i%3===0?1:-1;
    const t=(i%7)/7, x=-105+t*192-22*u*a, y=sign*(38+z*14+19*u*d);
    const band=clamp(1-(u-.13*z)/(i%3===1?.84:.71)),s=(14+33*a)*(1-.42*u);
    c.globalAlpha=alpha*fade*band*(.41+.47*d);
    filament(c,x,y,s+27*u,y*.13+(z-.50)*48*(1-u),-12+17*d,1.7+d*6.3,
      i%6===0?'#fff8df':i%3===1?'#ffb1d2':'#fa6da8');
  }
  c.globalAlpha=alpha*fade*.73;
  for(let i=0;i<(low?6:13);i++){
    const t=i*TAU/13+rand(seed,i)*.39;
    const x=Math.cos(t)*(97+37*u),y=Math.sin(t)*(43+39*u);
    const t2=t+.80,e=(i%4+1)*3.1*(1-.3*u);
    const ex=Math.cos(t2)*e,ey=Math.sin(t2)*e;
    hull(c,[x-1,y+1,x+ex,y+ey,x+2+ex*.47,y+4+ey*.56,x+2,y+2],i%4===0?'#ffd0cf':'#ee65ad');
  }
}

const FRACTURE=[
 -111,16,-83,10,-94,-9,-51,4,-59,-17,-34,-6,-29,-24,-29,-8,-13,-47,
 -11,-27,12,-78,5,-38,31,-105,34,-46,44,-60,48,-34,76,-67,
 65,-22,97,-45,88,-13,127,-29,114,-4,168,-16,140,7,182,15,120,16,101,24,-49,22,
];
const ROCK_LUMEN=[
 -78,12,-47,5,-50,-7,-26,8,-19,-9,-9,4,12,-42,
 8,-17,32,-71,29,-25,43,-43,44,-15,70,-44,64,-13,77,-18,86,0,126,-14,109,4,146,10,81,14,-11,15,
];
function stone(c,u,alpha,power,low,seed,floor,airborne){
  const fade=(1-u)**.78,span=.73+.32*(1-(1-u)**3),kick=Math.sin(Math.PI*clamp(u*1.52)),body=1-smooth((u-.23)/.39);
  // Heavyweight effect hugs the floor. In the air the ground marks become
  // a small fracture on contact and will not teleport across the stage.
  const grounded=!airborne&&Math.abs(floor)<225;
  c.translate(grounded?6:-12,grounded?floor:-7);
  c.scale(power*span*(grounded?1:.64),power*(.69+.30*kick)*(grounded?1:.68));
  haze(c,24,-6,132+36*u,28+19*u,alpha*fade*.91,'#ffb64f8b','#df783550');
  c.globalAlpha=alpha*fade*.61;
  oval(c,26,9,109+71*u,8+9*u,'#3b2630');
  if(body>.01){
    c.globalAlpha=alpha*fade*.80*body;
    hull(c,FRACTURE,grad(c,-4,23,41,-106,0,'#853715',.27,'#c96529',.57,'#ffcb72',1,'#9f511e'));
    c.save();c.translate(1,10);c.scale(.95,.86);
    c.globalAlpha=alpha*fade*.90*body;
    hull(c,FRACTURE,grad(c,0,23,29,-106,0,'#e47620',.33,'#ffad49',.59,'#ffe7a7',1,'#ffae54'));
    c.restore();
    c.globalAlpha=alpha*fade*.97*body;
    hull(c,ROCK_LUMEN,grad(c,-47,15,44,-62,0,'#ff9451',.52,'#ffe398',1,'#fff0b6'));
    c.globalAlpha=alpha*fade*Math.max(0,1-u*1.3)*.92*body;
    hull(c,[-82,11,-28,5,-16,8,8,-13,14,-30,17,-5,32,-49,33,-11,48,-22,57,1,68,-18,76,4,101,8,86,13,-10,15],'#fff3cb');
  }
  for(let i=0;i<(low?9:20);i++){
    const d=rand(seed,i+411), h=rand(seed,i+77), k=rand(seed,i+2), len=3+d*8;
    const dx=(k-.32)*(45+162*u)+i%4*7-18,dy=-Math.min(149,(h*124+37)*kick+Math.abs(k-.5)*11);
    c.globalAlpha=alpha*fade*(.45+.44*h);
    if(!low&&i%3===0)filament(c,dx,dy,-dx*.32,len*(2+u),-len,3,'#fff0a2');
    hull(c,[dx-len*.78,dy,dx-len*.4,dy-len*.8,dx+len*.6,dy-len*(1.12-h*.57),
      dx+len,dy+len*.15,dx,dy+len*.63],i%6===0?'#fff4d0':i%3===1?'#c87c3f':'#efaa55');
  }
  if(grounded&&u>.18){
    c.globalAlpha=alpha*fade*clamp((u-.18)*4)*.32;
    for(let i=0;i<(low?3:6);i++){
      const h=rand(seed,4+i);
      oval(c,-72+i*38+(i-2.5)*u*15,3-(17+23*h)*u,14+23*u,5+10*h*u,i&1?'#b07855':'#946456');
    }
  }
}

const VOLT=[
 -136,22,-105,0,-88,5,-64,-21,-60,-10,-35,-31,-46,-17,-11,-27,5,-44,
 24,-30,54,-58,45,-36,98,-56,76,-26,115,-37,109,-24,152,-24,
 110,-4,129,0,107,13,114,22,81,22,52,40,47,32,15,47,9,35,-45,59,-35,42,-104,57,-75,34,-160,45,
];
const VOLT_CORE=[
 -131,31,-78,8,-55,5,-23,-12,-30,-6,16,-24,9,-4,59,-34,
 52,-21,114,-21,88,-8,120,-7,69,7,74,13,37,15,16,30,11,21,-58,45,-31,24,-58,28,
];
function lightning(c,u,alpha,power,low,seed){
  const fade=(1-u)**.94,a=.63+.52*(1-(1-u)**3),body=1-smooth((u-.30)/.33);
  haze(c,19+36*u,-7,147+17*u,54+9*u,alpha*fade*.76,'#6bc9ff75','#6352ef57');
  c.translate(9+31*u,-2-7*u);c.rotate(-.25-.11*u);c.scale(a*power,a*power);
  if(body>.01){
    c.save();c.translate(-11,5);c.scale(1.1,1.18);c.globalAlpha=alpha*fade*.87*body;
    hull(c,VOLT,'#3b236d');
    c.restore();
    c.save();c.translate(8,-12);c.scale(.93,.91);c.globalAlpha=alpha*fade*.73*body;
    hull(c,VOLT,grad(c,-92,37,84,-49,0,'#4f3ca1',.44,'#9a67f4',.81,'#c1a1ff',1,'#8864f5'));c.restore();
    c.globalAlpha=alpha*fade*.87*body;hull(c,VOLT,grad(c,-92,44,120,-41,0,'#7b5dec',.33,'#5ab6de',.61,'#69e8ef',1,'#89a9fd'));
    c.globalAlpha=alpha*fade*.85*body;hull(c,VOLT_CORE,grad(c,-108,40,120,-25,0,'#74a7ea',.42,'#99eef8',.59,'#effff3',1,'#74fbe4'));
    c.globalAlpha=alpha*fade*Math.max(.2,1-u*1.8)*.91*body;
    hull(c,[-82,26,-29,4,-37,11,-13,3,4,-8,37,-12,45,-23,79,-17,61,-10,102,-9,70,-2,47,0,34,9,2,18,-3,15,-28,25,-6,12],'#f1fff8');
  }
  // Stable branching points move apart with time; no strobe/random re-roll.
  c.globalAlpha=alpha*fade*.89;
  c.lineWidth=2.3;c.lineCap='round';c.lineJoin='miter';
  for(let i=0;i<(low?3:7);i++){
    const k=rand(seed,i+5),w=rand(seed,i+184),sx=-99+i*34+u*19,sy=(i%2===0?1:-1)*(12+21*k+u*16);
    c.strokeStyle=i%2===0?'#a8ffff':'#ae88ff';
    c.beginPath();c.moveTo(sx,sy);c.lineTo(sx+16,sy+(w-.63)*31);c.lineTo(sx+25,sy+6*(i%2?-1:1));c.lineTo(sx+43+u*18,sy+(k-.42)*38);c.stroke();
    const j=i*2,x=sx-8*u,y=sy+(i%2?1:-1)*(10+11*u);
    hull(c,[x,y,x+8+j*.64,y-3-w*13,x+13+j,y-5+w*8,x+2,y+5],i%2===0?'#58b1f0':'#9c80f9');
  }
}

const paint=[fire,ink,stone,lightning];
export function drawSignatureArt(c,{id,kind='release',age=0,life=1,intensity=1,
  facing=1,x=0,y=0,groundY=0,quality='medium',reduced=false,seed=0,super:superMove=false,airborne=false}={}){
  if(!Number.isInteger(id)||!paint[id]||kind!=='release'||reduced||
     !Number.isFinite(age)||!Number.isFinite(life)||!Number.isFinite(intensity)||
     !Number.isFinite(x)||!Number.isFinite(y)||age<0||life<=0||age>=life||intensity<=0)return false;
  const u=age/life,i=clamp(intensity);
  const floor=Number.isFinite(groundY)?clamp(groundY-y,-220,240):0;
  const power=(superMove?1.22:1)*clamp(.68+.32*i);
  c.save();c.translate(x,y);if(facing<0)c.scale(-1,1);
  paint[id](c,u,c.globalAlpha*i,power,quality==='low'||quality==='canvas',Number.isFinite(seed)?seed:0,floor,airborne);
  c.restore();
  return true;
}

