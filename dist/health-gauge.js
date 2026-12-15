// The arena supplies an unscaled 60 Hz tick. Repainting (e.g. while paused)
// must not drain the damage trail. Combat owns HP; only the red echo eases.
const HOLD=7, DRAIN=23;
export function newGauge(){
  return {hp:100,from:100,trail:100,hit:-Infinity,heal:-Infinity};
}
function echo(g,t){
  const left=Math.max(0,Math.min(1,1-(t-g.hit-HOLD)/DRAIN));
  return g.hp+(g.from-g.hp)*left*left;
}
export function updateGauge(g,hp,t,reduced=false){
  hp=Math.max(0,Math.min(100,hp));
  if(reduced){
    g.from=g.trail=g.hp=hp;
    g.hit=g.heal=-Infinity;
    return;
  }
  if(hp<g.hp){
    g.from=echo(g,t);
    g.hit=t;
    g.heal=-Infinity;
  }else if(hp>g.hp){
    g.from=hp;
    g.heal=t;
    g.hit=-Infinity;
  }
  g.hp=hp;
  g.trail=echo(g,t);
}

// Bake the brushed surround, recessed well, and three cut-glass strips once.
// Cropping the strips in unsheared coordinates keeps both ends accurate even
// at 1 HP. Arena mirrors this whole assembly for P2.
const W=440,H=28,FRAME=48,ROW=30;
let atlas;
function paint(c,x,y,w,h,color){
  c.fillStyle=color;c.fillRect(x,y,w,h);
}
function gradient(c,w,h,stops){
  const g=c.createLinearGradient(0,0,w,h);
  for(const [pos,color] of stops)g.addColorStop(pos,color);
  return g;
}
function ticks(c){
  for(let i=1;i<10;i++){
    const x=W*i/10, width=i===5?2:1;
    paint(c,x-width,0,width,H,'#02061859');
    paint(c,x,0,1,H,'#ffffff61');
    paint(c,x-width,0,width,i===5?7:4,'#0b102b91');
  }
}
function bakeGauge(){
  const a=document.createElement('canvas');
  a.width=W+18;a.height=FRAME+3*ROW;
  const c=a.getContext('2d');
  // A thin raised top rail and darker return under the glass.
  paint(c,0,0,a.width,47,'#060615');
  paint(c,2,2,W+14,41,gradient(c,0,43,[
    [0,'#8591ae'],[.08,'#f3f6ff'],[.13,'#93a4c0'],[.19,'#556079'],
    [.51,'#232837'],[.53,'#141729'],[.89,'#32374c'],[.94,'#838aa1'],[1,'#2a3044']
  ]));
  paint(c,2,2,W+14,41,gradient(c,W,0,[
    [0,'#04051961'],[.07,'#ffffff64'],[.21,'#030a2860'],[.48,'#c4d6fe45'],
    [.72,'#0903215c'],[.95,'#ffffff50'],[1,'#060b243d']
  ]));
  for(let i=0;i<36;i++){
    paint(c,4+(i*29)%345,[3,5,39,41][i%4],20+(i*17)%82,.65,i%3?'#ffffff54':'#11112d5d');
  }
  paint(c,4,6,W+10,H+5,'#070818');
  paint(c,6,38,W+6,1,'#ccd8ff44');
  c.save();c.translate(9,9);
  paint(c,0,0,W,H,gradient(c,0,H,[[0,'#080815'],[.3,'#1d1b30'],[1,'#392e45']]));
  ticks(c);c.restore();
  const colors=[
    ['#ff4b15','#ff971c','#ffdc44'],['#46eaff','#249dff','#425bff'],['#bd1538','#fe3a60','#ff6a59']
  ];
  for(const [i,[a,b,d]] of colors.entries()){
    c.save();c.translate(0,FRAME+i*ROW);
    paint(c,0,0,W,H,gradient(c,W,0,[[0,a],[.56,b],[1,d]]));
    paint(c,0,0,W,H,gradient(c,0,H,[
      [0,'#ffffffd9'],[.09,'#ffffff56'],[.34,'#ffffff24'],[.38,'#2003301c'],
      [.67,'#11042200'],[.82,'#33091d1f'],[.93,'#1d073169'],[1,'#04051999']
    ]));
    paint(c,0,0,W,1,'#fff9e6da');paint(c,0,H-2,W,1,'#ffffff5c');
    ticks(c);c.restore();
  }
  return a;
}
export function drawGauge(c,g,hp,t,side,reduced=false){
  updateGauge(g,hp,t,reduced);
  atlas??=bakeGauge();
  const end=W*g.hp/100,trail=W*g.trail/100;
  c.save();
  c.transform(1,0,-.30,1,135,62);
  c.drawImage(atlas,0,0,W+18,FRAME,-9,-9,W+18,FRAME);
  if(trail>end)c.drawImage(atlas,end,FRAME+2*ROW,trail-end,H,end,0,trail-end,H);
  if(end>0){
    c.drawImage(atlas,0,FRAME+side*ROW,end,H,0,0,end,H);
    const critical=g.hp<=25;
    if(critical){
      const pulse=reduced?0:.5+.5*Math.cos(t*Math.PI/29);
      c.save();c.globalAlpha*=.35+.37*pulse;
      paint(c,0,-5,W,2,'#ff5448');paint(c,0,H+3,W,2,'#ff3143');
      paint(c,0,0,end,H,'#ff2b4a66');c.restore();
    }
    // Catch light on the retreating edge and brighten on training recovery.
    const edge=Math.min(3,end);
    paint(c,end-edge,0,edge,H,'#fffef6c4');
    if(t-g.heal<17){
      c.save();c.globalAlpha*=1-(t-g.heal)/17;
      paint(c,end-Math.min(22,end),0,Math.min(22,end),H,'#d9fff569');c.restore();
    }
    const sweep=(t%238)/56;
    if(!reduced && sweep<1){
      const x=sweep*(W+63)-63;
      c.save();c.beginPath();c.rect(0,0,end,H);c.clip();
      c.translate(x,0);
      paint(c,0,0,63,H,gradient(c,63,0,[[0,'#fff0'],[.63,'#ffffff4d'],[.68,'#ffffff16'],[1,'#fff0']]));
      c.restore();
    }
  }
  if(t-g.hit<10){
    const left=Math.max(0,end-7),right=Math.min(trail,end+22);
    c.save();c.globalAlpha*=(1-(t-g.hit)/10)**2;
    paint(c,left,0,right-left,H,'#fffce0e8');
    paint(c,left,-5,right-left,2,'#fff9db');paint(c,left,H+3,right-left,2,'#ffaf88');
    c.restore();
  }
  c.restore();
}
