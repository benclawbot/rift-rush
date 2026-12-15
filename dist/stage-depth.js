// Depth plates cut from the existing stage art. Narrow feathered joins are
// baked once for the active stage; no extra asset requests or per-frame masks.
const WIDTH=1456, HEIGHT=768;
const STAGES=[
  {seams:[[.555,.591],[.721,.751]],lamps:[[.150,.29],[.258,.31],[.761,.220],[.974,.481]],color:'#de5cfc', floor:[.145,.47,.755,.88]},
  {seams:[[.603,.641],[.763,.788]],lamps:[[.056,.083],[.114,.122],[.164,.144],[.272,.166],[.317,.185],[.822,.187],[.883,.159],[.929,.12]],color:'#ffc359',floor:[.038,.514,.713,.968]},
  {seams:[[.614,.644],[.708,.736]],lamps:[[.091,.137],[.301,.023],[.546,.197],[.218,.360]],color:'#fc5541',floor:[.145,.217,.733,.86]},
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mod=(v,m)=>((v%m)+m)%m;

// Three independent horizontal speeds read clearly even at wide zoom. On a
// jump, the skyline barely moves while the floor follows the fight camera.
export function depthForFrame(midpoint,frame,reduced=false){
  const follow=reduced?0:clamp((midpoint-640)/515,-1,1);
  const lift=reduced?0:clamp(frame.y+(frame.scale-1)*607,0,39);
  return [
    {x:-88-12*follow,y:-25+.10*lift},
    {x:-88-37*follow,y:-25+.43*lift},
    {x:-88-64*follow,y:-25+.84*lift},
  ];
}

function cutLayer(image,[top,full]){
  const width=Math.min(1280,image.naturalWidth), ih=image.naturalHeight;
  const cut=Math.floor(top*ih), height=ih-cut;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=Math.max(1,Math.round(height*width/image.naturalWidth));
  const c=canvas.getContext('2d');
  c.drawImage(image,0,cut,image.naturalWidth,height,0,0,width,canvas.height);
  const feather=(full*ih-cut)*canvas.height/height;
  const mask=c.createLinearGradient(0,0,0,feather);
  mask.addColorStop(0,'#0000');mask.addColorStop(.24,'#0002');
  mask.addColorStop(.76,'#000d');mask.addColorStop(1,'#000');
  c.globalCompositeOperation='destination-in';c.fillStyle=mask;c.fillRect(0,0,width,canvas.height);
  return {canvas,top:cut/ih};
}
export function cutStage(image,stage){
  return STAGES[stage].seams.map(seam=>cutLayer(image,seam));
}
export function drawDepthPlates(c,image,plates,lens){
  c.drawImage(image,lens[0].x,lens[0].y,WIDTH,HEIGHT);
  if(!plates)return;
  plates.forEach(({canvas,top},i)=>{
    const layer=lens[i+1];
    c.drawImage(canvas,layer.x,layer.y+top*HEIGHT,WIDTH,(1-top)*HEIGHT);
  });
}
function light(c,x,y,r,color,a){
  c.globalAlpha=a;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color+'9a');g.addColorStop(.44,color+'38');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}

export function drawStageLights(c,stage,lens,t,{floor=true}={}){
  const s=STAGES[stage], far=lens[0], deck=lens[2];
  c.save();c.globalCompositeOperation='screen';
  s.lamps.forEach(([x,y],i)=>{
    const pulse=.55+.34*Math.sin(t*(.037+i*.004)+i*1.77)+.095*Math.sin(t*.116+i);
    light(c,far.x+x*WIDTH,far.y+y*HEIGHT,stage===1?23:32,s.color,pulse);
  });
  c.lineWidth=stage===1?1:1.5;
  c.strokeStyle=stage===0?'#f58dff':stage===1?'#ffc784':'#8cfdf1';
  // Short ripples only inside the existing reflection pools, never behind HUD.
  if(floor)s.floor.forEach((position,i)=>{
    c.beginPath();
    for(let j=0;j<7;j++){
      const u=mod(t*(.016+.005*j)+j*.213+i*.39,1);
      const y=deck.y+HEIGHT*s.seams[1][1]+u*164;
      const x=deck.x+position*WIDTH+Math.sin(u*7+j*2.6)*27;
      const width=(7+j*1.6)*(1+u*.5);
      c.moveTo(x-width,y);c.lineTo(x+width,y);
    }
    c.globalAlpha=.17+.07*Math.sin(t*.09+i);c.stroke();
  });
  c.restore();
}
