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
// The original illustrations include a foreground railing and painted floor.
// WebGL supplies both with real depth; replaying the illustration below that
// line would paint another rail behind it that visibly slips as the camera pans.
const BACKDROP=[
  {cut:.573,src:[.535,.573],fade:.016,tone:'65,43,87'},
  {cut:.589,src:[.525,.589],fade:.022,tone:'69,47,60'},
  {cut:.647,src:[.624,.646],fade:.014,tone:'19,45,55'},
];
function valleyBackdrop(image,w,h,y){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d'), iw=image.naturalWidth, ih=image.naturalHeight;
  const ground=c.createLinearGradient(0,y-h*.12,0,y+h*.22);
  ground.addColorStop(0,'#645464');ground.addColorStop(.52,'#514052');ground.addColorStop(1,'#362b3d');
  c.fillStyle=ground;c.fillRect(0,0,w,h);
  // Fog drifts from under the existing trees into the valley. Clouds are
  // layered elliptical gradients rather than mirrored tree/rock pixels.
  const tones=['125,105,123','113,93,119','151,114,126','91,76,106'];
  for(let k=0;k<34;k++){
    const u=((k*149+7)%479)/479, v=((k*211+19)%443)/443;
    const x=u*w,yc=y+h*(-.055+.26*v);
    c.save();c.translate(x,yc);c.scale(w*(.068+.176*v),h*(.018+.037*u));
    const puff=c.createRadialGradient(0,0,0,0,0,1);
    const col=tones[k%tones.length];
    puff.addColorStop(0,`rgba(${col},.32)`);puff.addColorStop(.58,`rgba(${col},.13)`);puff.addColorStop(1,`rgba(${col},0)`);
    c.fillStyle=puff;c.fillRect(-1,-1,2,2);c.restore();
  }
  const sky=document.createElement('canvas');sky.width=w;sky.height=y;
  const sc=sky.getContext('2d');
  sc.drawImage(image,0,0,iw,ih*.589,0,0,w,y);
  sc.globalCompositeOperation='destination-in';
  // Vary the feather across the valley so it does not look like a
  // full-width cut line. The mask reaches zero before the painted railing.
  const mask=document.createElement('canvas');mask.width=w;mask.height=y;
  const mc=mask.getContext('2d'), feather=Math.ceil(h*.078);
  mc.fillStyle='#fff';mc.fillRect(0,0,w,y-feather+1);
  const tile=mc.createImageData(w,feather);
  for(let x=0;x<w;x++){
    const q=x/w, swell=.16*Math.sin(q*11.6)+.12*Math.sin(q*29.4+2)+.055*Math.sin(q*61.9+.8);
    for(let r=0;r<feather;r++){
      const t=clamp((r/feather+swell*.72)/.95,0,1);
      const a=(1-t*t*(3-2*t))*clamp((feather-r)/8,0,1);
      const i=(r*w+x)*4;
      tile.data[i]=tile.data[i+1]=tile.data[i+2]=255;tile.data[i+3]=Math.round(a*255);
    }
  }
  mc.putImageData(tile,0,y-feather);sc.drawImage(mask,0,0);c.drawImage(sky,0,0);
  return canvas;
}
export function cutStageBackdrop(image,stage){
  const w=Math.min(1200,image.naturalWidth),h=Math.round(w*image.naturalHeight/image.naturalWidth);
  if(stage===1)return valleyBackdrop(image,w,h,Math.round(h*.589));
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d'), {cut,src,fade,tone}=BACKDROP[stage]||BACKDROP[0];
  const ih=image.naturalHeight, iw=image.naturalWidth, y=Math.round(h*cut);
  const top=Math.round(src[0]*ih), count=Math.round((src[1]-src[0])*ih);
  // Eased extension in a narrow belt behind the real mid-ground. The
  // projection never uses pixels from the old floor or railing here.
  ctx.fillStyle=`rgb(${tone})`;ctx.fillRect(0,0,w,h);
  // Keep window aspect ratios and break up the water pixels horizontally.
  // A flipped strip joins the existing image at the cut instead of pulling
  // the last few rows into tall, obvious drips behind the rail.
  const skirt=Math.floor(h*(stage===2?.064:.081));
  ctx.save();
  ctx.translate(0,y+2+h*fade*.7);ctx.scale(1,-1);
  ctx.drawImage(image,0,top,iw,count,0,-skirt,w,skirt);
  ctx.restore();
  const haze=ctx.createLinearGradient(0,y-h*fade,0,y+skirt*.95);
  haze.addColorStop(0,`rgba(${tone},0)`);
  haze.addColorStop(.47,`rgba(${tone},.58)`);
  haze.addColorStop(1,`rgb(${tone})`);
  ctx.fillStyle=haze;ctx.fillRect(0,y-h*fade,w,h-y+h*fade);
  if(stage===2){
    // Narrow patches of reflected dock light make this extension read as a
    // stretch of harbor water, not a flat band of color under the boat.
    const lights=[[.165,'#e3a269'],[.231,'#c57455'],[.387,'#986b62'],[.735,'#70c4b5'],[.881,'#7bb5ab']];
    for(let i=0;i<52;i++){
      const [x,tint]=lights[i%lights.length];
      const z=(i*69%111)/111;
      ctx.globalAlpha=.12*(1-z*.62);
      const span=(2.9+z*6)*w/1024;
      ctx.fillStyle=tint;ctx.fillRect(w*x+(i*47%13-6)*w/1024,y+z*skirt*1.37,span,.77);
    }
    ctx.globalAlpha=1;
  }
  const sky=document.createElement('canvas');sky.width=w;sky.height=y;
  const sc=sky.getContext('2d');
  sc.drawImage(image,0,0,iw,ih*cut,0,0,w,y);
  sc.globalCompositeOperation='destination-in';
  const veil=sc.createLinearGradient(0,y-h*fade,0,y);
  veil.addColorStop(0,'#fff');veil.addColorStop(1,'#fff0');
  sc.fillStyle=veil;sc.fillRect(0,0,w,y);
  ctx.drawImage(sky,0,0);
  return canvas;
}
export function drawStageBackdrop(c,plate,lens){
  c.drawImage(plate,lens[0].x,lens[0].y,WIDTH,HEIGHT);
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
