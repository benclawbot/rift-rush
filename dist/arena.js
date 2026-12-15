import {drawFighter} from './fighters.js';
import {roster,stages} from './catalog.js';

const ground=607, TAU=Math.PI*2;
const img=src=>{const i=new Image();i.src='assets/'+src+'.webp';return i};
const ready=i=>i.complete && i.naturalWidth>0;
function poly(c,points,color){
  c.beginPath();c.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.closePath();c.fillStyle=color;c.fill();
}
function text(c,s,x,y,size,color='#fff',align='center',stroke=0,plain=false){
  c.font=plain?'700 '+size+'px Barlow, sans-serif':'italic 800 '+size+'px Title, Impact, sans-serif';
  c.textAlign=align;c.textBaseline='middle';
  if(stroke){c.lineWidth=stroke;c.lineJoin='round';c.strokeStyle='#080711';c.strokeText(s,x,y)}
  c.fillStyle=color;c.fillText(s,x,y);
}
function ellipse(c,x,y,w,h,col){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fill();
}
function glow(c,x,y,r,color){
  const b=c.createRadialGradient(x,y,0,x,y,r);b.addColorStop(0,color);b.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=b;c.fillRect(x-r,y-r,r*2,r*2);
}
function gradient(c,x,y,x2,y2,a,b){const g=c.createLinearGradient(x,y,x2,y2);g.addColorStop(0,a);g.addColorStop(1,b);return g}
function portrait(c,atlas,id,x,y,w,h,flip=false){
  if(!ready(atlas))return;
  const s=atlas.naturalWidth/2;
  c.save();c.translate(x+(flip?w:0),y);c.scale(flip?-1:1,1);
  c.drawImage(atlas,(id%2)*s+2,Math.floor(id/2)*s+2,s-4,s-4,0,0,w,h);c.restore();
}
const mod=(x,m)=>((x%m)+m)%m;
export class Arena {
  constructor(canvas){
    this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:false});
    this.bg=[0,1,2].map(i=>img('arena'+i));this.portraits=img('portraits');
    this.weather=Array.from({length:152},()=>[Math.random()*1360,Math.random()*760,Math.random(),Math.random()]);
    this.reset(0);
  }
  reset(stage){
    this.stage=stage;this.shots=[];this.combos=[null,null];this.sparks=[];
    this.intensity=0;this.clock=0;this.superFx=null;this.trails=[[],[]];this.hp=[100,100];this.flinch=[0,0];this.trainingDamage=0;this.chain=0;this.chainTimer=0;
  }
  tick(){
    this.clock++;this.intensity*=.76;
    if(this.chainTimer>0 && --this.chainTimer===0)this.chain=0;
    this.shots=this.shots.filter(p=>++p.age<p.life);
    this.sparks=this.sparks.filter(p=>{
      p.x+=p.vx;p.y+=p.vy;p.vx*=.945;p.vy=p.vy*.951+.46;
      return ++p.age<p.life;
    });
    this.flinch=this.flinch.map(v=>Math.max(0,v-1));
    if(this.superFx && ++this.superFx.age>34)this.superFx=null;
    this.combos=this.combos.map(v=>v&&++v.age<64?v:null);
  }
  effect(e){
    const x=e.x,y=ground-e.y,owner=e.owner,col=roster[e.fighterId]?.color||'#fff0ae';
    const impact=['hit','throw','block','clash','throwtech'].includes(e.type);
    if(owner===0 && e.combo && (e.type==='hit'||e.type==='throw')){
      this.trainingDamage=e.damage+(e.combo===1?0:this.trainingDamage);
      const character=roster[e.fighterId];
      const labels=['punch','kick','heavy',character.special.replaceAll(' ','').toLowerCase(),character.super.replaceAll(' ','').toLowerCase()];
      const index=labels.indexOf(e.move.toLowerCase());
      if(e.combo===1)this.chain=0;
      if(index===this.chain)this.chain++;
      else if(index!==this.chain-1)this.chain=0;
      this.chainTimer=100;
    }
    if(e.type==='super'){this.superFx={...e,age:0,col};this.intensity=4}
    if(e.type==='ko')this.intensity=18;
    if(impact){
      const guard=['block','throwtech'].includes(e.type);
      const heavy=e.super||e.damage>=10||e.type==='throw';
      const color=guard?'#74eaff':heavy?col:'#ffaa25';
      this.intensity=guard?3:heavy?11:6;
      if(!guard && e.target!=null)this.flinch[e.target]=5;
      if(!guard && e.combo && (e.combo>1||e.counter||e.armored))this.combos[owner]={count:e.combo,age:0,counter:e.counter,armor:e.armored};
      this.shots.push({type:'burst',x,y,age:0,life:guard?11:17,guard,heavy,color});
      for(let j=0;j<(heavy?32:14);j++){
        const a=Math.random()*TAU,v=3+Math.random()*(heavy?24:17);
        this.sparks.push({x,y,age:0,life:8+Math.random()*21,vx:Math.cos(a)*v,vy:Math.sin(a)*v-3,color:j%3?color:'#fff9c1'});
      }
    }else if(['dash','jump','land'].includes(e.type)){
      this.shots.push({type:'dust',x,y:ground-3,age:0,life:16,color:'#f6e5ff'});
    }
  }
  atmosphere(c){
    const t=this.clock;
    if(this.stage===1){
      for(const [x0,y0,d,z] of this.weather.slice(0,39)){
        const x=mod(x0+t*(1+d*2),1340)-30,y=mod(y0+t*(.75+z*1.5)+10*Math.sin(t*.06+d*70),775)-38;
        c.save();c.translate(x,y);c.rotate(t*.048+z*11);c.globalAlpha=.4+d*.53;
        poly(c,[-8,0,0,-4,7,0,-2,3],d>.5?'#ff4815':'#ffac29');c.restore();
      }
      return;
    }
    c.lineWidth=1.2;c.strokeStyle=this.stage===2?'#b3faff4a':'#ffd7ff32';c.beginPath();
    for(const [x0,y0,d,z] of this.weather){
      const y=mod(y0+t*(9+z*13),780)-35,x=mod(x0-t*(2+d*3),1340)-22;
      c.moveTo(x,y);c.lineTo(x-3-d*2,y+11+z*17);
    }
    c.stroke();
    if(this.stage===2&&mod(t,430)<8){c.fillStyle='#a9f3ff26';c.fillRect(0,0,1280,720)}
  }
  draw(battle,state){
    const c=this.c, t=this.clock, bg=this.bg[this.stage],fighters=battle.fighters;
    c.fillStyle='#211431';c.fillRect(0,0,1280,720);
    const midpoint=(fighters[0].x+fighters[1].x)/2;
    const shake=state.shake?this.intensity:0;
    c.save();c.translate(shake*(Math.random()*2-1),shake*(Math.random()*1.5-.75));
    if(ready(bg))c.drawImage(bg,-36-(midpoint-640)*.046,-17,1352,752);
    c.fillStyle=gradient(c,0,20,0,610,'#09061735','#08061768');c.fillRect(-25,-25,1330,780);
    c.fillStyle=gradient(c,0,550,0,723,'#04041100','#050311a8');c.fillRect(-20,550,1320,196);
    this.atmosphere(c);
    if(this.superFx){
      const s=this.superFx,v=Math.min(1,(34-s.age)/20);
      c.save();c.globalAlpha=v;c.fillStyle='#060316ae';c.fillRect(0,0,1280,720);
      c.translate(s.x,ground-s.y);c.rotate(-t*.008);
      for(let i=0;i<34;i++){
        c.rotate(TAU/34);poly(c,[85+(i*41)%210,0,1450,-(i%4)*22-8,1420,12],s.col+'55');
      }
      glow(c,0,0,274,s.col+'cf');c.restore();
    }
    for(const f of fighters){
      const fade=Math.max(.36,1-f.y/260);
      ellipse(c,f.x,ground+2,118*fade,15*fade,'#05041669');
      ellipse(c,f.x,ground,88*fade,8*fade,'#090513b8');
    }
    for(const i of (fighters[0].action?[1,0]:[0,1])){
      const f=fighters[i],color=roster[f.id].color;
      if(this.trails[i].at(-1)?.stamp!==t){
        this.trails[i]=this.trails[i].filter(v=>v.stamp>t-7);
        if(['special','super','dash'].includes(f.pose)&&t%2===0)this.trails[i].push({...f,action:f.action && {...f.action},stamp:t});
      }
      for(const ghost of this.trails[i]){
        if(ghost.stamp===t)continue;
        c.save();c.globalAlpha=(7-t+ghost.stamp)*.045;c.translate(ghost.x,ground-ghost.y);c.scale(ghost.facing,1);drawFighter(c,ghost,ghost.stamp/60);c.restore();
      }
      if(f.pose==='super'||f.pose==='special')glow(c,f.x,ground-f.y-139,173,color+'80');
      c.save();c.translate(f.x,ground-f.y);c.scale(f.facing,1);
      if(this.flinch[i] && this.flinch[i]>2)c.filter='brightness(1.85) saturate(.8)';
      drawFighter(c,f,t/60);c.restore();
    }
    for(const p of battle.projectiles){
      c.save();c.translate(p.x,ground-p.y);c.scale(p.facing,1);
      const r=p.super?86:39, color=roster[p.fighterId].color;
      glow(c,0,0,r*2.3,color);
      for(let j=0;j<8;j++){
        const dy=Math.sin(t*.32+j*3)*r*.72;
        poly(c,[0,dy-r*.25,-r*(2.5+Math.cos(t*.4+j*3)),dy*1.1,5,dy+r*.25],j%2?color:'#ffcd29');
      }
      ellipse(c,0,0,r*1.12,r,color);ellipse(c,4,0,r*.88,r*.83,'#ffdf68');ellipse(c,7,0,r*.6,r*.64,'#fffee1');
      c.rotate(t*.3);c.strokeStyle='#fff7ad';c.lineWidth=5;c.beginPath();c.ellipse(0,0,r*1.3,r*.8,0,.6,4.4);c.stroke();c.restore();
    }
    this.drawEffects(c);
    c.restore();
    this.hud(c,battle,state);
    if(this.superFx){
      const s=this.superFx,h=roster[s.fighterId];c.save();c.globalAlpha=Math.min(1,(34-s.age)/9);
      const x=s.owner?930:350;
      c.translate(x+(s.owner?1:-1)*Math.max(0,7-s.age)*40,185);c.rotate(-.04);
      poly(c,[-320,-46,250,-60,310,26,-275,50],'#080511');
      poly(c,[-306,-36,250,-51,295,23,-269,43],s.col);
      const left=s.owner?92:-290;
      c.save();c.beginPath();c.moveTo(left+40,-37);c.lineTo(left+180,-43);c.lineTo(left+151,26);c.lineTo(left+9,34);c.clip();
      portrait(c,this.portraits,s.fighterId,left-7,-74,201,193,!s.owner);c.restore();
      text(c,h.super.toUpperCase(),s.owner?-85:55,-9,47,'#090711');c.restore();
    }
    if(state.mode!=='training'&&state.frame<33){
      const r=state.frame<0;
      const a=r?Math.min(1,(state.frame+85)/10,-state.frame/10):Math.min(1,(33-state.frame)/10);
      this.splash(c,r?'ROUND '+state.round:'FIGHT!',r?'#fff':'#ff6813',a,r?(state.mode==='arcade'?'ARCADE  '+(state.bout+1)+' / 3     ·     ':'')+stages[this.stage].toUpperCase():'');
    }
    if(state.finish>0 && state.finish<127){
      this.splash(c,battle.winner===2?'DRAW':battle.time===0?'TIME UP':'K.O.!','#ff6016',Math.min(1,state.finish/6,(127-state.finish)/16),
        state.finish>48&&battle.winner<2?roster[fighters[battle.winner].id].name.toUpperCase()+' WINS':'');
    }
  }
  drawEffects(c){
    for(const p of this.shots){
      const a=p.age/p.life;c.save();c.translate(p.x,p.y);c.globalAlpha=1-a;
      if(p.type==='dust'){
        c.strokeStyle='#ffefe9ae';c.lineWidth=(1-a)*5;c.beginPath();c.ellipse(0,0,30+a*108,4+a*13,0,0,TAU);c.stroke();
        for(let j=0;j<6;j++){
          const v=j%2?1:-1;
          poly(c,[v*(j+1)*12,0,v*(55+j*16)*a,-(28+j*7)*a,v*(26+j*5),0],'#ffefdd82');
        }
      }else{
        const r=(p.heavy?130:80)*(.25+Math.sqrt(a));
        glow(c,0,0,r*1.48,p.color);
        c.rotate(.5+a*.4);
        if(!p.guard)for(let j=0;j<13;j++){
          c.rotate(TAU/13);poly(c,[-6,-10,r*(.55+(j*83)%9/11),2,0,14],j%2?p.color:'#fff590');
        }
        c.strokeStyle=p.guard?'#c6faff':'#fff8bf';c.lineWidth=(1-a)*7;c.beginPath();c.arc(0,0,r*.82,0,TAU);c.stroke();
        ellipse(c,0,0,r*.42,r*.38,'#fffcec');
      }
      c.restore();
    }
    for(const p of this.sparks){
      c.globalAlpha=1-p.age/p.life;poly(c,[p.x-2,p.y-2,p.x+2,p.y+2,p.x+p.vx*2.2,p.y+p.vy*2.2],p.color);
    }
    c.globalAlpha=1;
  }
  splash(c,label,color,opacity,sub){
    c.save();c.globalAlpha=opacity;c.translate(640,327);
    c.rotate(-.067);c.scale(1.2-.2*opacity,1.2-.2*opacity);
    const w=label.length>6?332:248;
    poly(c,[-w-103,72,-w+37,-50,w+89,-71,w-42,16,w+13,49,-w+19,66],'#080614eb');
    poly(c,[-w-79,86,w+28,51,w-75,68,-w,85],'#fb4f13');
    text(c,label,0,-14,133,color,'center',10);
    if(sub)text(c,sub,0,105,24,'#fff','center',6,true);
    c.restore();
  }
  hud(c,battle,state){
    c.fillStyle=gradient(c,0,0,0,156,'#05030dda','#0a091300');c.fillRect(0,0,1280,156);
    const practice=state.mode==='training';
    for(let i=0;i<2;i++){
      const f=battle.fighters[i],id=f.id,theme=roster[id],a=i?'#49dbff':'#ff6523',b=i?'#3472fd':'#ffc12e';
      const align=i?'right':'left',inv=x=>i?1280-x:x;
      const tag=i?(state.mode==='versus'?'P2':'CPU'):'P1';
      this.hp[i]=Math.max(f.hp,this.hp[i]-.48);
      c.save();if(i){c.translate(1280,0);c.scale(-1,1)}
      poly(c,[26,20,135,20,113,119,12,119],a);
      c.save();c.beginPath();c.moveTo(29,24);c.lineTo(130,24);c.lineTo(110,115);c.lineTo(17,115);c.clip();
      portrait(c,this.portraits,id,16,17,116,112,true);c.restore();
      poly(c,[127,56,585,56,570,95,118,95],'#080714');
      c.save();c.beginPath();c.moveTo(132,61);c.lineTo(578,61);c.lineTo(566,90);c.lineTo(125,90);c.clip();
      c.fillStyle='#332735';c.fillRect(121,60,460,32);
      c.fillStyle='#ff3356';c.fillRect(121,60,458*this.hp[i]/100,32);
      c.fillStyle=gradient(c,120,72,567,72,a,b);
      c.fillRect(121,60,458*f.hp/100,32);
      c.fillStyle='#ffffff80';c.fillRect(121,61,458*f.hp/100,4);
      for(let k=1;k<10;k++){const p=128+k*44.8;poly(c,[p,60,p+2,60,p-6,91,p-8,91],'#0b0b202c')}
      c.restore();
      if(!practice)for(let j=0;j<2;j++){
        const l=538-j*30;
        poly(c,[l,101,l+25,101,l+18,113,l-7,113],state.wins[i]>j?'#fff5b1':'#080714bf');
      }
      poly(c,[24,667,354,667,343,697,15,697],'#080714e0');
      c.fillStyle='#4e445f';c.fillRect(103,675,235,13);
      c.fillStyle=f.meter>=100?gradient(c,101,0,331,0,'#fff','#ffc826'):gradient(c,101,0,332,0,a,b);c.fillRect(103,675,235*f.meter/100,13);
      for(let j=1;j<5;j++)c.fillStyle='#090d1b',c.fillRect(103+47*j,675,3,13);
      c.restore();
      text(c,tag,inv(145),36,22,a,align,4,true);
      text(c,theme.name.toUpperCase(),inv(tag==='CPU'?203:182),34,39,'#fff',align,5);
      text(c,f.meter>=100?'READY':'SUPER',inv(34),680,23,f.meter>=100?'#ffe078':'#fff',align);
      const combo=this.combos[i];
      if(combo){
        c.save();c.globalAlpha=Math.min(1,(64-combo.age)/16);
        const str=combo.count>1?combo.count+' HITS':combo.armor?'ARMOR':'COUNTER';
        text(c,str,inv(58),187,combo.age<5?68:59,a,align,8);
        if(combo.counter&&combo.count>1)text(c,'COUNTER',inv(59),233,28,'white',align,4);
        c.restore();
      }
    }
    poly(c,[571,19,709,19,688,90,640,118,592,90],'#0c0914ed');
    poly(c,[590,84,640,109,690,84,684,96,640,119,596,96],'#ff571a');
    text(c,practice?'∞':String(battle.time).padStart(2,'0'),640,54,practice?64:72,battle.time<=10?'#ff4638':'#fff','center',0,practice);
    if(practice){
      text(c,'TRAINING    /    '+state.dummy.toUpperCase()+'    /    BEST '+state.best+'    /    DAMAGE '+this.trainingDamage,640,148,20,'#fff','center',5,true);
      const pieces=state.labels.map(label=>label.toUpperCase());
      c.font='700 23px Barlow, sans-serif';
      const widths=pieces.map(k=>c.measureText(k).width+16);
      let x=640-(widths.reduce((a,b)=>a+b,0)+4*22)/2;
      for(const [i,w] of widths.entries()){
        text(c,pieces[i],x+w/2,641,23,i<this.chain?'#7eff98':'white','center',6,true);
        if(i<4)text(c,'›',x+w+11,639,27,'#ff8a39','center',4,true);
        x+=w+22;
      }
    }else if(state.frame>38){
      text(c,'ROUND '+state.round,640,137,22,'#fff','center',4);
    }
  }
}
