// Original fighters. This offline export samples the exact contact ticks of
// each move and writes ordinary WebP frames. Nothing here runs in the game.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp'),{chromium}=require('playwright');
const root=path.resolve(process.env.RIFT_ROOT||'dist'),out=path.resolve(process.env.RIFT_OUT||'out');
const executablePath=process.env.CHROMIUM||chromium.executablePath();
const args=['--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const source='http://localhost:49479';
const names=['kai','vesper','onyx','rei'],filter=process.env.RIFT_CLIPS?.split(',').filter(Boolean)||[];
const only=process.argv.slice(2).filter(s=>names.includes(s)),probe=process.argv.includes('--probes');
const stride=[96,60,172,96],idleFps=[14,14,12,15];

async function bake(browser,id){
 const name=names[id];
 const scale=Number(process.env.RIFT_SCALE)||1,W=Math.round(690*scale),H=Math.round(650*scale),pivotX=Math.round(360*scale),pivotY=Math.round(500*scale);
 const folder=path.join(out,name);fs.mkdirSync(folder,{recursive:true});
 const result={scale,atlases:[],clips:{},ticks:{}};
 result.id=id;result.slug=name;result.stride=stride[id];result.idleFps=idleFps[id];
 const page=await browser.newPage({viewport:{width:Math.ceil(W),height:Math.ceil(H)}});
 try{
 page.on('pageerror',e=>console.error('page error',e));
 await page.route(source+'/**',r=>{
   const {pathname:p}=new URL(r.request().url());
   if(p==='/')return r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>'});
   if(p==='/direction.mjs'||p==='/profile.mjs')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,p),'utf8')});
   if(p==='/offline-neutral.js')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'vesper-approved-keys.mjs'),'utf8')});
   if(p==='/offline-pose.js')return r.fulfill({contentType:'text/javascript',body:process.env.RIFT_POSE_MODULE?
     fs.readFileSync(process.env.RIFT_POSE_MODULE,'utf8'):'export const sampleRosterPose=(T,f,m,time,p)=>p;'});
   return r.fulfill({path:path.join(root,p)});
 });
 await page.goto(source+'/');
 const plans=await page.evaluate(async({id,scale,W,H,pivotX,pivotY,stride,idleFps,probe,filter})=>{
  const [T,{createFighterModel},{sampleMotion},{pose3D},rig,{sampleVesper},{getMoveData},{sampleRosterPose},{fighterSurfacesReady}]=await Promise.all([
    import('./vendor/three.module.js'),import('./fight-models3d.js'),import('./motion.js'),import('./fight-pose3d.js'),
    import('./vesper-rig3d.js'),import('./vesper-motion.js'),import('./combat.js'),import('./offline-pose.js'),import('./fight-surfaces3d.js'),
  ]);
  const art=await import('./direction.mjs');
  const {seatHead,sculpt}=await import('./profile.mjs');
  const {sample}=await import('./offline-neutral.js');
  const approved=id===1?{idle:16,kick:25,closeKick:25,throwTaken:40,walk:16,punch:19}:{};
  if((id===0||id===3)&&stride!==art.stepLength)throw Error('Walk stride does not match authoring');
  let s=8223;Math.random=()=>((s=s*16807%2147483647)/2147483647);
  const scene=new T.Scene();
  if(id===1&&!await rig.preloadVesperV7())throw Error('Original Vesper model not found');
  const model=id===1?rig.makeVesperV7():createFighterModel(T,id);
  if(id!==1)await fighterSurfacesReady?.();
  const finishProfile=sculpt(model.root,id);
  const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true});
  renderer.setPixelRatio(2);
  renderer.setSize(W,H,false);renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=id===1?1.32:1.24;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.OrthographicCamera(-pivotX/scale,(W-pivotX)/scale,pivotY/scale,(pivotY-H)/scale,1,4000);camera.position.set(0,0,2000);
  const key=new T.DirectionalLight(id===1?0xffdeb9:0xffe3c4,id===1?3.35:3.05);key.position.set(460,460,335);key.target.position.set(0,137,0);
  key.castShadow=true;Object.assign(key.shadow.camera,{left:-253,right:253,top:250,bottom:-250,near:40,far:1200});key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(512,512);key.shadow.normalBias=.6;key.shadow.bias=-.0007;key.shadow.radius=2;
  const edge=new T.DirectionalLight([0xd67b70,0xff539c,0xff9953,0x52bda9][id],id===1?6.4:4.8);edge.position.set(-340,120,-283);
  const fill=new T.DirectionalLight(0x9dbdff,id===1?1.05:1.19);fill.position.set(-133,208,300);
  const blue=new T.DirectionalLight(0x68aaff,id===1?4.0:3.19);blue.position.set(350,330,-280);
  scene.add(model.root,key,key.target,edge,fill,blue,new T.HemisphereLight(0xffefff,0x675785,id===1?1.8:1.47));
  const actual=['punch','kick','heavy','sweep','uppercut','airPunch','airKick','airHeavy','throw',...[
     ['riftBurst','riftStorm'],['afterimage','neonCyclone'],['faultLine','faultBreaker'],['mirageStep','phantomRush']
  ][id]];
  const variants={};
  if(id===0||id===3){
    for(const key of ['kick','punch','heavy','walk','walkBack']){
      for(const prefix of key.startsWith('walk')?['tight']:['close','mid']){
        variants[prefix+key[0].toUpperCase()+key.slice(1)]={base:key,variant:prefix};
      }
    }
  }
  const states={idle:16,walk:16,walkBack:16,dash:16,dashBack:16,crouch:9,guard:9,lowguard:9,jump:25,hurt:25,airHurt:25,down:28,throwTaken:40,win:26};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),q=n=>Math.round(n*10)/10;
  const clipPlans={};
  if(id===2)states.kickGuard=9;
  if(id===1)states.closeKick=approved.closeKick;
  for(const name of [...Object.keys(states),...actual,...Object.keys(variants)]){
    if(filter.length&&!filter.includes(name))continue;
    if(approved[name]){
      clipPlans[name]=Array.from({length:approved[name]},(_,i)=>i).filter(i=>!probe||i%4===0||i===approved[name]-1);
      continue;
    }
    const base=variants[name]?.base??name;
    const move=getMoveData(id,base),isMove=actual.includes(base);
    if(isMove&&!move)throw Error('No actual move: '+name);
    const n=move?.duration ?? states[base];
    const dense=['neonCyclone','phantomRush','afterimage'].includes(name);
    const set=new Set([0,n-1]);
    const phase=name==='idle'||base.startsWith('walk')?1:
      name==='jump'||name.endsWith('Hurt')||name==='hurt'||name==='down'||name==='win'?4:
      name==='throwTaken'?3:dense?3:n>22?3:2;
    for(let k=0;k<n;k+=phase)set.add(k);
    if(move)for(const hit of move.strikes){
      for(const k of [hit.frame-1,hit.frame,hit.frame+(hit.active??1)-1])set.add(clamp(k,0,n-1));
    }
    if(name==='throwTaken')for(const i of [1,8,14,20,21,22,23,27,30,32,34,35,37,38])set.add(i);
    if(name==='down')for(const i of [9,10,11,12,21,22,25])set.add(i);
    const ticks=[...set].sort((a,b)=>a-b);
    clipPlans[name]=probe?(move?[0,...move.strikes.map(s=>s.frame),n-1]:
      ticks.filter((v,i)=>i===0||i%Math.ceil(ticks.length/4)===0||v===n-1)):ticks;
  }
  const ctx=document.createElement('canvas');ctx.width=W;ctx.height=H;
  const copy=ctx.getContext('2d',{willReadFrequently:true});
  window.getFrame=(type,frame)=>{
     const variant=variants[type]?.variant;
     type=variants[type]?.base??type;
     const move=getMoveData(id,type), a=!!move, air=type==='jump'||type==='airHurt'||type.startsWith('air');
     const name=type==='kickGuard'?'guard':type==='walkBack'?'walk':type==='dashBack'?'dash':type==='airHurt'?'hurt':type==='throwTaken'?'down':type;
     const n=move?.duration??states[type],dash=type.startsWith('dash')?{back:type.endsWith('Back'),frame}:null;
     const motionTick=type.startsWith('walk')?frame*stride/16/7.2:frame;
     let time=type==='idle'?frame/idleFps:motionTick/60;
     const f={id,clip:type,clipFrame:frame,dash,pose:a?move.pose:name,action:a?{move,name:type,frame,facing:1}:null,
       t:frame/(n-1),facing:1,x:0,y:0,poseFrames:motionTick,grounded:!air,hp:100,
       vx: type==='walk'?7.2:type==='walkBack'?-7.2:dash?dash.back?-9.1:12.8:0};
     if(type==='throwTaken'){
       f.grounded=frame>=22;
       f.reaction={pose:'down',remaining:frame<22?28-frame:40-frame,duration:frame<22?28:18};
       f.t=frame<22?Math.min(1,frame/20):Math.min(1,(frame-22)/18);
       f.vy=8.4-.82*frame;f.y=f.grounded?0:Math.max(0,8.4*frame-.41*frame*(frame-1));
     }
     if(type==='down'){
       f.reaction={pose:'down',remaining:28-frame,duration:28};
       f.t=frame/28;
     }
     const master=approved[type]?sample(type,frame):null;
     const m=sampleMotion(f,time),p0=id===1?sampleVesper(f,m,time):pose3D(f,m,time);
     const p=master?.pose??sampleRosterPose(T,f,m,time,p0,model);
     art.direct(f,p,variant);
     const profile=seatHead(p,f);
     // The six master clips have pre-keyed soles (including the airborne
     // throw). Supply floor clearance so the archived rig does not replant.
     const renderState=master?{...f,y:H/scale}:f;
     const loopStart=frame===0||frame<(window.priorFrame??-1);
     if(loopStart)model.update(p,time+.8,renderState);
     window.priorFrame=frame;
     model.update(p,time,renderState);
     art.finish(T,model,p,f);
     finishProfile(f,profile);
     renderer.render(scene,camera);
     copy.clearRect(0,0,W,H);copy.drawImage(renderer.domElement,0,0,W,H);
     const data=copy.getImageData(0,0,W,H).data;
     let l=W,t=H,r=0,b=0;
     for(let y=0,k=3;y<H;y++)for(let x=0;x<W;x++,k+=4){
      if(data[k]<2)continue;
      if(x<l)l=x;if(y<t)t=y;if(x>=r)r=x+1;if(y>=b)b=y+1;
     }
     const floor=pivotY+Math.round(f.y*scale);
     if(master&&type==='throwTaken'&&frame>=18)b=Math.min(b,pivotY+1);
     if(!master&&(type==='throwTaken'||type==='down'))b=Math.min(b,floor+1);
     if(!l||!t||r===W||b===H||l===W)throw Error('Canvas crop/blank: '+[id,type,frame,l,t,r,b].join(','));
     const out=document.createElement('canvas'),w=out.width=r-l+6,h=out.height=b-t+6;
     out.getContext('2d').drawImage(ctx,-l+3,-t+3);
     if(master)return {image:out.toDataURL('image/png').split(',')[1],w,h,px:pivotX-l+3,py:pivotY-t+3,feet:master.feet,tip:master.tip};
     const settle=id===1&&type==='down'?Math.max(0,Math.min(1,(frame-7)/3,(23-frame)/4))*(pivotY-b):0;
     const near=p.j[10],far=p.j[8];
     const feet=[near,far].map(([x,y,z])=>[q(x),q(y-17-settle/scale),q(z)]);
     const footType=['kick','airKick','sweep','afterimage','neonCyclone'].includes(type);
     const arm=p.j[6],elbow=p.j[5],fistReach=15/(Math.hypot(arm[0]-elbow[0],arm[1]-elbow[1])||1);
     const offset=7+(id===2?5:0), toe=[q(near[0]+Math.cos(p.nearFoot.yaw)*25),q(near[1]-offset+Math.sin(p.nearFoot.pitch)*25-settle/scale)];
     const contact=p.contact??(move?.projectile?null:footType?toe:
       type==='faultLine'||type==='faultBreaker'?p.nearShoulder.slice(0,2).map(q):
       [q(arm[0]+(arm[0]-elbow[0])*fistReach),q(arm[1]+(arm[1]-elbow[1])*fistReach)]);
     return {image:out.toDataURL('image/png').split(',')[1],w,h,px:pivotX-l+3,py:pivotY-t+3-settle,feet,tip:toe,...(contact&&{contact})};
  };
  return clipPlans;
 },{id,scale,W,H,pivotX,pivotY,probe,filter,stride:result.stride,idleFps:result.idleFps});
 const written=new Map();
 const cells=Object.entries(plans).flatMap(([clip,ticks])=>ticks.map(frame=>[clip,frame]));
 const max=1536;
 const count=cells.length,boards=[];let x=0,y=0,row=0,width=0,tiles=[];
 async function saveSheet(){
   if(!tiles.length)return;
   const file='motion-'+result.atlases.length+'.webp';
   const raw=sharp({create:{width,height:y+row,channels:4,background:'#0000'}}).composite(tiles);
   await raw.webp({quality:id===1?85:90,alphaQuality:100,effort:2,smartSubsample:true}).toFile(path.join(folder,file));
   result.atlases.push(file);x=y=row=width=0;tiles=[];
 }
 for(let i=0;i<cells.length;i+=4){
   const indices=cells.slice(i,i+4);
   const imgs=await page.evaluate(clipFrames=>clipFrames.map(([clip,frame])=>window.getFrame(clip,frame)),indices);
   for(let j=0;j<indices.length;j++){
     const [clip,frame]=indices[j],{image,...meta}=imgs[j];
     const {w,h,px,py}=meta,input=Buffer.from(image,'base64');
     if(clip==='idle'&&frame===0&&!probe){
       await sharp(input).webp({quality:92}).toFile(path.join(folder,'fallback.webp'));
       result.fallback={src:'fallback.webp',...meta,scale};
     }
     if(probe){
       const bs=.46/scale,bw=240,bh=202, col=(i+j)%6,row=Math.floor((i+j)/6);
       boards.push({input:await sharp(input).resize(Math.max(1,Math.round(w*bs))).png().toBuffer(),top:row*bh+179-Math.round(py*bs),left:col*bw+106-Math.round(px*bs)});
       boards.push({input:Buffer.from('<svg width="240" height="202"><text font-family="DejaVu Sans" x="8" y="15" font-size="12" fill="white">'+clip+' '+frame+'</text><path d="M0,179 h240" stroke="#acaeb6" stroke-width="1" opacity=".3"/></svg>'),left:col*bw,top:row*bh});
       continue;
     }
     // Range variants share their identical anticipation and return cells.
     // Reuse only exact image matches; each pose keeps its own markers.
     const hash=require('node:crypto').createHash('sha256').update(input).digest('hex');
     if(written.has(hash)){
       (result.clips[clip]??=[]).push({...meta,...written.get(hash)});
       (result.ticks[clip]??=[]).push(frame);
       continue;
     }
     if(x+w>max){x=0;y+=row;row=0;}
     if(y+h>max)await saveSheet();
     written.set(hash,{a:result.atlases.length,x,y});
     (result.clips[clip]??=[]).push({...meta,a:result.atlases.length,x,y});
     (result.ticks[clip]??=[]).push(frame);
     tiles.push({input,top:y,left:x});
     x+=w;row=Math.max(row,h);width=Math.max(width,x);
   }
   if(i%40===0)console.log(name,i,'/',count);
 }
 if(probe){
   if(boards.length)await sharp({create:{width:1440,height:Math.ceil(cells.length/6)*202,channels:3,background:'#474358'}}).composite(boards).png().toFile(path.join(folder,'proof.png'));
 }else{
   await saveSheet();
   fs.writeFileSync(path.join(folder,'fighter.json'),JSON.stringify(result));
   console.log(name,'DONE',cells.length,Object.keys(result.clips).length,result.atlases.length,result.atlases.reduce((n,a)=>n+fs.statSync(path.join(folder,a)).size,0));
 }
 }finally{await page.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath,args});
 try{await Promise.all(names.flatMap((s,i)=>!only.length||only.includes(s)?bake(b,i):[]));}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

