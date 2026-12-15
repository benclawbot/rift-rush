import {renderHeight} from './fighter-proportions.js';

const PALETTES=[
  ['#ff773e','#ffbf66','#fff5c1'],
  ['#f152aa','#f59ed4','#fff1f9'],
  ['#d9984b','#ffd06c','#fff1b6'],
  ['#38cab9','#6aeee5','#d9fff9'],
];
const TAU=Math.PI*2;
const clamp=(x)=>Math.max(0,Math.min(1,x));

// One presentation envelope per strike. A second or third hit in the same
// special lights on its own frame, never on a generic percentage of the move.
export function signatureEnvelope(action){
  if(!action||!['special','super'].includes(action.move?.pose)||!action.move?.strikes?.length||
    !Number.isFinite(action.frame)) return {charge:0,pulse:0};
  const frame=action.frame;
  const first=action.move.strikes[0].frame;
  const charge=frame<first ? Math.sin(Math.PI*.5*clamp((frame-first+9)/9)) : 0;
  const pulse=Math.max(0,...action.move.strikes.map(({frame:hit})=>{
    const offset=frame-hit;
    return offset<0?0:(1-clamp(offset/11))**1.7;
  }));
  return {charge,pulse};
}

function ellipse(g,x,y,rx,ry){
  g.beginPath();
  g.ellipse(x,y,rx,ry,0,0,TAU);
}
function taperedArc(g,x,y,rx,ry,angle,a,b,width,col){
  g.save();
  g.translate(x,y);g.rotate(angle);
  g.beginPath();g.ellipse(0,0,rx,ry,0,a,b);
  g.ellipse(0,0,rx-width*.7,ry-width,0,b,a,true);
  g.closePath();g.fillStyle=col;g.fill();g.restore();
}
function shards(g,x,y,count,phase,reach,color){
  g.fillStyle=color;
  for(let i=0;i<count;i++){
    const a=i*2.39996+phase,length=reach*(.47+(i*47%73)/155);
    const dx=Math.cos(a),dy=Math.sin(a)*.63;
    const x0=x+dx*length,y0=y+dy*length;
    g.beginPath();g.moveTo(x0,y0);
    g.lineTo(x0+dx*(10+i%3*5)-dy*1.5,y0+dy*(10+i%3*5)+dx*1.5);
    g.lineTo(x0+dy*1.5,y0-dx*1.5);g.closePath();g.fill();
  }
}

export function drawSignatureFx(g,f,motion,time){
  const id=f.id, action=f.action;
  if(!action||!PALETTES[id])return;
  const {charge,pulse}=signatureEnvelope(action);
  if(charge<.01&&pulse<.01)return;
  const j=motion.j;
  if(motion.baked&&!motion.rect?.tip)return;
  const grip=motion.baked?motion.rect.tip:(id===1?j[10]:id===2?j[1]:j[6]);
  const x=grip[0],y=motion.baked?-grip[1]:-renderHeight(-grip[1]);
  const [dark,lit,core]=PALETTES[id], reach=action.move.pose==='super'?1.22:1;
  g.save();
  if(charge>.025&&id!==2){
    g.globalAlpha=charge*.54;
    const radius=(8+12*charge)*reach;
    ellipse(g,x,y,radius,radius*.56);g.fillStyle=dark;g.fill();
    shards(g,x,y,4,time*2,14+charge*12,lit);
  }
  if(pulse>.01){
    const drift=(1-pulse)*26;
    if(id===0){
      g.globalAlpha=pulse*.78;
      taperedArc(g,x+20,y,49*reach+drift,27+drift*.65,-.12,-2.5,.3,8,dark);
      taperedArc(g,x+17,y,43*reach+drift,22+drift*.65,-.12,-2.2,.15,3,core);
      shards(g,x+24,y,8,.3+time*2,21+drift,lit);
    }else if(id===1){
      g.globalAlpha=pulse*.74;
      const a=(motion.footTilt||0)*.8-.22;
      taperedArc(g,x-33,y+9,96*reach+drift,49+drift*.4,a,-1.63,.77,13,dark);
      taperedArc(g,x-28,y+7,90*reach+drift,45+drift*.4,a,-1.43,.51,4,core);
      shards(g,x+27,y,6,time*3,23+drift,lit);
    }else if(id===2){
      const r=(99+drift*2.8)*reach;
      g.globalAlpha=pulse*.55;
      taperedArc(g,x*.46,-2,r,20+drift*.32,0,.05,3.08,8,dark);
      taperedArc(g,x*.46,-2,r-8,16+drift*.28,0,.09,3.02,3.5,lit);
      g.globalAlpha=pulse*.7;
      shards(g,x+29,y+14,9,time*1.3,33+drift,core);
    }else{
      g.globalAlpha=pulse*.78;
      for(let i=0;i<3;i++){
        const stroke=x-94-i*27-drift,level=y+14+i*22;
        g.beginPath();g.moveTo(stroke,level+12);
        g.lineTo(stroke+166,level-13);g.lineTo(stroke+43,level+3);
        g.closePath();g.fillStyle=i===0?core:i===1?lit:dark;g.fill();
      }
      shards(g,x+10,y,7,time*2,20+drift,lit);
    }
  }
  g.restore();
}
