/**
 * Render the fighter reference boards directly from Rift Rush, never traced art.
 * Dev only: Node 22+ and @napi-rs/canvas 0.1.100 (also via NODE_PATH).
 *   node scripts/render-animation-sheets.mjs
 *   node scripts/render-animation-sheets.mjs --sprites /path/to/exports
 *   node scripts/render-animation-sheets.mjs --textured --jpeg /path/to/pdf-pages
 * The optional PNGs contain the same 36 isolated animation keys as the boards;
 * the JSON gives the ground pivot of each frame, including airborne poses.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join, resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {roster} from '../dist/catalog.js';
import {sampleMotion} from '../dist/motion.js';
import {sampleScarf} from '../dist/scarf.js';
import {drawSignatureFx} from '../dist/signature-fx.js';

const {createCanvas, GlobalFonts, loadImage, Path2D}=createRequire(import.meta.url)('@napi-rs/canvas');
const here=path=>fileURLToPath(new URL(path, import.meta.url));
const assets=here('../dist/assets/');
const out=here('../docs/sheets/');
mkdirSync(out,{recursive:true});
function outputDir(arg){
  const index=process.argv.indexOf(arg);
  if(index<0)return null;
  const target=process.argv[index+1];
  assert(target&&!target.startsWith('--'),'Missing directory for '+arg);
  const directory=resolve(target);
  mkdirSync(directory,{recursive:true});
  return directory;
}
const textured=process.argv.includes('--textured');
const sprites=outputDir('--sprites');
const jpeg=outputDir('--jpeg');
for(const [face,file] of [['Narrow','barlow-condensed-latin-800-italic'],['Copy','barlow-latin-600-normal'],['Bold','barlow-latin-700-normal']]){
  assert(GlobalFonts.registerFromPath(join(assets,file+'.woff2'),face),'Missing font: '+face);
}

// Supply the two browser interfaces used by portrait-rig.js. Eager decoding
// and a strict URL check prevent a sheet from silently using fallback faces.
const atlas=await loadImage(join(assets,'portraits.webp'));
assert(atlas.complete && atlas.naturalWidth>0);
Object.defineProperty(atlas,'src',{set(url){assert.equal(fileURLToPath(url),join(assets,'portraits.webp'))}});
globalThis.Path2D=Path2D;
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return createCanvas(1,1)}};
globalThis.Image=class {constructor(){return atlas}};
const {drawFighter}=await import('../dist/fighters.js');
const {drawPortraitHead}=await import('../dist/portrait-rig.js');
if(textured){
  const {SPRITE_ATLASES}=await import('../dist/sprite-atlas.js');
  const {registerSpriteAtlas,setSpriteMode}=await import('../dist/sprite-render.js');
  const {reliefReady}=await import('../dist/sprite-relief.js');
  assert.equal(SPRITE_ATLASES.length,roster.length);
  // Exactly the same key, fill and rim direction as the Neon Heights stage.
  // Await the production bake queue before any sampled frame is drawn.
  const skins=await Promise.all(SPRITE_ATLASES.map(async(spec,id)=>{
    assert(spec?.src,'Missing textured atlas for '+roster[id].name);
    return loadImage(here('../dist/'+spec.src));
  }));
  skins.forEach((image,id)=>{
    assert(registerSpriteAtlas(id,image),'Invalid textured atlas for '+roster[id].name);
  });
  const ready=await Promise.all(skins.map(image=>reliefReady(image)));
  assert(ready.every(Boolean),'Could not finish lighting for all four fighters');
  setSpriteMode(true);
}
const pad=n=>String(n).padStart(2,'0');
const ticks=60;
const accent=['#ff753f','#ff5ea3','#ffcb48','#49ede0'];
const paper='#f1f0eb', dark='#171723', dark2='#252532', grey='#515260';
const captions=[
  ['Wind up low. Drive both palms forward. Let the scarf catch up.', 'Gather', 'Cast', 'Release', 'Recoil', 'Pull back', 'Recover'],
  ['Lead with the knee. Snap through each kick, then fold back in.', 'Load', 'Chamber', 'Low kick', 'Mid kick', 'High kick', 'Recover'],
  ['Set the rear boot. Lead with the shoulder. Absorb the recoil.', 'Brace', 'Load', 'Contact', 'Follow-through', 'Pull back', 'Recover'],
  ['Drop the hips. Burst forward. Let the tails trace the change in speed.', 'Coil', 'Dash', 'Contact', 'Follow-through', 'Pull back', 'Recover']
];

const W=3376, margin=80, col=536, banner=552, row=698, footer=118;
const H=banner+row*6+footer;
const scale=1.038, tileW=900, tileH=680, originX=480, originY=600;
const canvas=createCanvas(W,H), c=canvas.getContext('2d');
const temp=createCanvas(tileW,tileH), g=temp.getContext('2d',{willReadFrequently:true});
const clean=createCanvas(8,8).getContext('2d');
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function line(x1,y1,x2,y2,color,weight=2){
  c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=weight;c.stroke();
}
function poly(p,color){
  c.beginPath();c.moveTo(p[0],p[1]);
  for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
  c.closePath();if(color){c.fillStyle=color;c.fill()}
}
function nameplate(text,x,y,size,color,font='Narrow',align='left',width=Infinity,spacing=0){
  c.font=(font==='Narrow'?'italic 800 ':font==='Bold'?'700 ':'600 ')+size+'px '+font;
  c.textAlign=align;c.textBaseline='alphabetic';c.fillStyle=color;
  c.letterSpacing=spacing+'px';
  const advance=c.measureText(text).width;
  assert(advance<=width,`Label exceeds design width: ${text} (${Math.round(advance)} > ${width})`);
  c.fillText(text,x,y);
  c.letterSpacing='0px';
  return advance;
}
function header(id,hero,colr){
  rect(0,0,W,banner,dark);
  const edge=1910;
  // A cropped strip of the real roster art, not a stretched portrait.
  c.save();poly([edge+220,0,W,0,W,banner,edge,banner]);c.clip();
  const tile=atlas.width/2;
  const crop=tile*(banner/(W-edge));
  c.drawImage(atlas,id%2*tile+1,Math.floor(id/2)*tile+[141,118,85,112][id],tile-2,crop,
    edge,0,W-edge,banner);
  c.restore();
  poly([edge+150,0,edge+201,0,edge-19,banner,edge-70,banner],colr);
  poly([edge+125,0,edge+135,0,edge-85,banner,edge-95,banner],colr+'8c');
  for(let i=0;i<12;i++){
    const x=1260+i*66;
    line(x,527,x+198,28,'#ffffff09',3);
  }
  const start=margin+4;
  nameplate('RIFT RUSH',start,84,58,colr);
  line(start+278,48,start+265,88,'#898999',3);
  nameplate(textured?'PAINTED RIG  /  ANIMATION KEYS':'ANIMATION KEYS',start+309,80,33,'#fffcf5','Bold','left',1190,5);
  nameplate(hero.name.toUpperCase(),start-5,355,308,'#fffcf6','Narrow','left',970);
  const roleX=1140;
  nameplate('FIGHTER  '+pad(id+1)+'   /   04',roleX,222,34,colr,'Bold','left',600,4);
  nameplate(hero.role.toUpperCase(),roleX-3,310,76,'#fffcf6','Narrow','left',700);
  line(start,408,1724,408,'#4d4c59',2);
  nameplate(captions[id][0],start,486,43,'#eeeef4','Copy','left',1670);
}
function stripe(x,y,n,color){
  poly([x+16,y,x+88,y,x+72,y+54,x,y+54],color);
  nameplate(pad(n),x+42,y+41,41,dark,'Narrow','center');
}

function section(i,title,caption,colr,move){
  const y=banner+i*row, fx=!!move;
  rect(0,y,W,row,fx?'#626473':paper);
  rect(0,y,W,91,fx?dark:dark2);
  stripe(margin,y+18,i+1,colr);
  nameplate(title.toUpperCase(),margin+113,y+65,53,'#ffffff','Narrow','left',1160);
  if(move){
    const contact=new Set(move.strikes.map(h=>h.frame));
    const start=1350, len=1010;
    for(let t=0;t<move.duration;t++){
      const x=start+t*len/(move.duration-1),hit=contact.has(t);
      const d=hit?23:t%5===0?16:7;
      line(x,y+45-d,x,y+45+d,hit?colr:'#888798',hit?10:3);
    }
  }
  nameplate(caption,W-margin-2,y+58,35,fx?colr:'#e5e5ea','Copy','right',fx?860:1450);
  const floor=y+595;
  line(margin,floor,W-margin,floor,fx?'#898c9a':'#b3b4bb',2);
  for(let j=1;j<6;j++){
    const x=margin+col*j;
    line(x,floor-34,x,floor+17,fx?'#898c9a':'#b3b4bb',2);
  }
}
function footerBar(id,colr){
  const y=H-footer;
  rect(0,y,W,footer,dark);
  nameplate('F = LOCAL FRAME',margin,y+73,37,colr,'Bold','left',470);
  nameplate('60 Hz   /   In-place poses   /   Accents mark strike or release frames.',
    margin+433,y+73,35,'#ececf1','Copy','left',1400);
  nameplate('RIFT RUSH    /    '+roster[id].name.toUpperCase()+'    /    36 KEYS',W-margin,y+76,48,'#ffffff','Narrow','right',1120);
}

// Feed each action through the combat engine, including its hit stops. Warm the
// cloth solver on every game tick; sampling independent frozen copies would
// erase the lag of the scarf when the fighter changes direction.
function track(id,pre=20){
  const game=new Combat({p1:id,p2:(id+1)%4,mode:'training',seed:8});
  const f=game.fighters[0];
  let seconds=0, motion;
  function step(input={}){
    game.step([input]);seconds=game.frame/ticks;
    motion=sampleMotion(f,seconds);
    if(id===0||id===3)sampleScarf(id,f,motion.t,seconds);
  }
  for(let t=0;t<pre;t++)step();
  function capture(label,n,active=false){
    g.clearRect(0,0,tileW,tileH);
    g.save();g.translate(originX,originY);g.scale(scale,scale);
    drawFighter(g,f,seconds,motion);drawSignatureFx(g,f,motion,seconds);
    g.restore();
    const raw=g.getImageData(0,0,tileW,tileH).data;
    let left=tileW,right=-1,top=tileH,bottom=-1;
    for(let iy=0;iy<tileH;iy++){
      for(let ix=0,bi=iy*tileW*4+3;ix<tileW;ix++,bi+=4){
        if(raw[bi]<2)continue;
        if(ix<left)left=ix;if(ix>right)right=ix;
        if(iy<top)top=iy;bottom=iy;
      }
    }
    assert(left>0&&right>left&&right<tileW-1&&top>0&&bottom<tileH-1,'Unbounded sprite '+label);
    const w=right-left+1,h=bottom-top+1;
    const art=createCanvas(w,h);
    art.getContext('2d').drawImage(temp,left,top,w,h,0,0,w,h);
    return {art,label,n,active,w,h,px:originX-left,py:originY-top,air:!f.grounded,pose:f.pose};
  }
  return {game,f,step,capture};
}
function basic(id,input,key,n,caption){
  const {game,f,step,capture}=track(id,key==='idle'?0:20);
  if(key==='dash'){step(input);step()}
  if(key==='win'){game.finish(0);for(let t=0;t<19;t++)step()}
  if(key==='hurt'||key==='down')game.react(f,key,key==='hurt'?18:28);
  for(let t=0;t<=n;t++)step(input);
  assert.equal(f.pose,key);
  return capture(caption,f.reaction?f.reaction.duration-f.reaction.remaining:f.poseFrames);
}
function moveKeys(id,input,root,air=false){
  const {f,step,capture}=track(id);
  if(air)step({up:true});
  step(input);
  const {move}=f.action, hits=move.strikes.map(h=>h.frame);
  const first=hits[0],last=hits.at(-1), total=move.duration;
  let times,labels;
  if(root){
    const end=last+Math.round((total-last)*.65), prep=Math.round(first*.5);
    if(hits.length===1){
      times=[prep,Math.round(first*.8),first,last+Math.round((total-last)*.18),last+Math.round((total-last)*.46),end+2];
      labels=captions[id].slice(1);
    }else if(hits.length===3){
      times=[prep,Math.round(first*.8),...hits,end];
      labels=id===1?captions[id].slice(1):['Coil','Dash','Contact 1','Contact 2','Finisher','Recover'];
    }else{
      times=[prep,...hits,end];labels=['Chamber','Contact 1','Contact 2','Contact 3','Finisher','Recover'];
    }
  }else{times=[first];labels=[input.label]}
  const frames=[];
  for(let index=0;index<times.length;index++){
    const aim=times[index];
    let max=ticks*2;
    while(f.action && f.action.frame<aim && --max>0)step();
    assert.equal(f.action?.frame,aim);
    frames.push(capture(labels[index],aim,hits.includes(aim)));
  }
  return {frames,move};
}

function poses(id){
  return [
    {title:'Movement',caption:'Footwork and changes of direction',frames:[
      basic(id,{},'idle',8,'Idle A'),basic(id,{},'idle',25,'Idle B'),basic(id,{},'idle',51,'Idle C'),
      basic(id,{right:true},'walk',6,'Walk'),
      basic(id,{right:true},'dash',7,'Dash'),basic(id,{left:true},'dash',8,'Backdash')]},
    {title:'Air & approach',caption:'Takeoff and airborne attacks, shown in place',frames:[
      basic(id,{down:true},'crouch',7,'Crouch'),basic(id,{up:true},'jump',5,'Takeoff'),basic(id,{up:true},'jump',20,'Jump'),
      ...[{punch:true,label:'Air punch'},{kick:true,label:'Air kick'},{heavy:true,label:'Air heavy'}]
        .map(input=>moveKeys(id,input,false,true).frames[0])]},
    {title:'Strikes',caption:'Active frames from six separate attacks',frames:[
      {punch:true,label:'Punch'},{heavy:true,label:'Heavy'},{kick:true,label:'Kick'},
      {down:true,kick:true,label:'Sweep'},{down:true,heavy:true,label:'Uppercut'},{throw:true,label:'Throw'}
    ].map(controls=>moveKeys(id,controls,false,false).frames[0])},
    {title:'Defense & reactions',caption:'Block, absorb, recover and celebrate',frames:[
      basic(id,{guard:true},'guard',5,'Guard'),basic(id,{guard:true,down:true},'lowguard',6,'Low guard'),
      basic(id,{},'hurt',3,'Hit'),basic(id,{},'down',13,'Knockdown'),
      basic(id,{},'down',22,'Get up'),basic(id,{},'win',34,'Victory')]},
    ...['special','super'].map((key,i)=>{
      const batch=moveKeys(id,{[key]:true},true), {move}=batch;
      const verb=move.projectile?'Release':'Contact';
      const strikeList=move.strikes.map(x=>'F'+pad(x.frame)).join(' / ');
      return {title:(i?'Super':'Special')+'   /   '+roster[id][key],caption:verb+'   '+strikeList+'     •     '+move.duration+' frames',...batch};
    })
  ];
}

function sheet(id){
  const hero=roster[id], colr=accent[id], file=hero.name.toLowerCase()+(textured?'-textured':'');
  assert(drawPortraitHead(clean,id),'Roster mask not decoded');
  const rows=poses(id);
  header(id,hero,colr);
  const png=sprites&&createCanvas(col*6,640*6);
  const data={fighter:hero.name,frameRate:ticks,variant:textured?'painted':'illustrated',rootMotion:'in-place',pixelsPerUnit:scale,keys:[]};
  rows.forEach(({title,caption,frames,move},i)=>{
    assert.equal(frames.length,6);
    section(i,title,caption,colr,move);
    const y=banner+i*row,floor=y+595;
    frames.forEach(({art,active,label,n,w,h,px,py,air,pose},j)=>{
      const x=margin+col*j,center=x+col/2;
      const offset=Math.round(Math.max(10,Math.min(col-w-10,col/2-px+(px-w/2)*.4)));
      const top=floor-py;
      assert(w<=col-20&&top>=y+97&&top+h<=floor+42,
        [hero.name,label,n,'verify clearance',w,top-y,top+h-floor].join(' '));
      // Horizontal alignment uses the silhouette, never per-pose scaling.
      // Retain the actual root pivot in the transparent animation output.
      if(sprites){
        png.getContext('2d').drawImage(art,j*col+offset,i*640+560-py);
        data.keys.push({row:title,label,pose,frame:n,active,x:j*col,y:i*640,width:col,height:640,
          pivot:[offset+px,560]});
      }
      const cx=x+offset+px;
      const focus=move&&active;
      if(move){
        const glow=c.createRadialGradient(center,floor-184,18,center,floor-184,266);
        glow.addColorStop(0,focus?colr+'a6':'#ffffff40');glow.addColorStop(1,focus?colr+'00':'#ffffff00');
        rect(x,y+92,col,530,glow);
      }
      c.beginPath();
      c.ellipse(x+offset+w/2,floor+3,Math.min(w*.47,air?80:142),air?5:8,0,0,Math.PI*2);
      c.fillStyle=air?'#17182616':move?'#11112050':'#17182625';c.fill();
      c.drawImage(art,x+offset,top);
      line(cx,floor+16,cx,floor+28,move?'#eeeeff':grey,2);
      if(active){
        poly([x+26,floor+40,x+126,floor+40,x+112,floor+83,x+12,floor+83],colr);
      }
      nameplate('F'+pad(n),x+69,floor+75,39,active?dark:move?'#e2e2ed':grey,'Narrow','center',99);
      nameplate(label.toUpperCase(),x+147,floor+76,42,move?'#ffffff':dark,'Narrow','left',col-162);
    });
  });
  footerBar(id,colr);
  writeFileSync(join(out,file+'.webp'),canvas.toBuffer('image/webp',94));
  if(jpeg){
    const page=createCanvas(2320,Math.round(2320*H/W));
    const pageCtx=page.getContext('2d');
    pageCtx.imageSmoothingQuality='high';
    pageCtx.drawImage(canvas,0,0,page.width,page.height);
    writeFileSync(join(jpeg,file+'.jpg'),page.toBuffer('image/jpeg',88));
  }
  if(sprites){
    writeFileSync(join(sprites,file+'.png'),png.toBuffer('image/png'));
    writeFileSync(join(sprites,file+'.json'),JSON.stringify(data,null,2)+'\n');
  }
  console.info(hero.name+': '+W+' × '+H+', 36 pose keys');
}
for(let id=0;id<roster.length;id++)sheet(id);
