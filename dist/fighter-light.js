// One paint treatment for both renderers. Rim direction is world-space:
// facing left must not swap the light on a side switch.
export const stageInk=[
  {rim:'#ff82d3',sky:'#9bbfff',bounce:'#ac67ea',shade:'#110d2a',wet:true},
  {rim:'#ffbf6b',sky:'#ffe6ba',bounce:'#f68747',shade:'#2c121a',wet:false},
  {rim:'#78fbea',sky:'#bbd6ff',bounce:'#62aeca',shade:'#091a2d',wet:true},
];

// Cache only the two currently visible cells, never another full sheet.
// The rim is the difference between the actual cutout and two shifted masks,
// so it catches hair, knuckles and scarf folds without an outer neon outline.
export class LitFrame {
  draw(c,sample,f,stage,hit,reduced=false){
    const {rect:r,image,scale}=sample;
    if(!r||r.w>512||r.h>512)return false;
    if(!this.sheet){
      this.sheet=document.createElement('canvas');
      this.sheet.width=this.sheet.height=512;
      this.mask=this.sheet.getContext('2d');
    }
    const m=this.mask;
    if(!m)return false;
    const {x,y,w,h,px,py}=r,side=f.facing<0?-1:1,ink=stageInk[stage]??stageInk[0];
    const hot=!reduced&&hit?.energy>0&&Math.abs(hit.x-f.x)<420;
    if(this.rect!==r||this.side!==side||this.stage!==stage||hot||this.wasHot){
      m.clearRect(0,0,512,512);
      const cut=(dx=0,dy=0)=>m.drawImage(image,x,y,w,h,dx,dy,w,h);
      cut();
      m.globalCompositeOperation='source-in';
      m.fillStyle=ink.rim;m.fillRect(0,0,w,h);
      m.globalCompositeOperation='destination-out';
      m.globalAlpha=.58;cut(-side,1);
      m.globalAlpha=1;cut(-side*3,3);
      m.globalCompositeOperation='destination-over';cut();
      // Split cool fill, occluded lower body, then a low bounce at the boots.
      m.globalCompositeOperation='source-atop';
      const fill=m.createLinearGradient(px-65*side,py-345*scale,px+25*side,py);
      fill.addColorStop(0,ink.sky+'1d');fill.addColorStop(.36,ink.sky+'00');
      fill.addColorStop(.77,ink.shade+'23');fill.addColorStop(1,ink.bounce+'2c');
      m.fillStyle=fill;m.fillRect(0,0,w,h);
      if(hot){
        const atX=px+(hit.x-f.x)*side*scale,atY=py+(hit.y-607+(f.y||0))*scale;
        const glow=m.createRadialGradient(atX,atY,0,atX,atY,168*scale);
        glow.addColorStop(0,'#fff5dfe0');glow.addColorStop(.26,hit.color+'99');
        glow.addColorStop(1,hit.color+'00');
        m.globalAlpha=.74*Math.min(1,hit.energy);m.fillStyle=glow;m.fillRect(0,0,w,h);
      }
      m.globalAlpha=1;m.globalCompositeOperation='source-over';
      this.rect=r;this.side=side;this.stage=stage;this.wasHot=hot;
    }
    c.save();
    if(f.alt){c.shadowColor='#66cdff';c.shadowBlur=7;}
    c.drawImage(this.sheet,0,0,w,h,-px/scale,-py/scale,w/scale,h/scale);
    c.restore();
    return true;
  }
}

// A short diffuse return, not another hit. The wet decks split the reflected
// streak at the seams; the shrine absorbs it. No flash on a miss or assist cue.
export function drawContactReturn(c,p,stage,ground,reduced){
  if(!p||reduced||p.age>=8||p.volumeImpact)return;
  const power=(1-p.age/8)**2*(p.guard ? .37 : p.heavy ? .64 : .50);
  const reach=p.heavy?145:96;
  c.save();
  c.globalCompositeOperation='screen';
  c.globalAlpha*=power;
  c.translate(p.x,p.y);
  const light=c.createRadialGradient(0,0,0,0,0,reach);
  light.addColorStop(0,p.core+'dd');light.addColorStop(.24,p.color+'82');light.addColorStop(1,p.color+'00');
  c.fillStyle=light;c.fillRect(-reach,-reach,2*reach,2*reach);
  const ink=stageInk[stage]??stageInk[0];
  if(ink.wet&&p.y>ground-365){
    c.translate(0,ground+6-p.y);c.scale(1.4,.15);
    c.globalAlpha*=.68;
    c.fillRect(-reach,-reach,2*reach,2*reach);
    for(let i=0;i<4;i++)c.fillRect(-reach/2+i*7,(i-1)*22,reach-i*15,4);
  }
  c.restore();
}
