// Offline frame sampler for the painted character atlas.
// The simulation clocks remain in the checked-in frame books.
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

async function createSampler(author,base){
  const from=(dir,n)=>import(pathToFileURL(path.join(dir,n)).href);
  const {getMoveData}=await from(base,'dist/combat.js');
  const {sampleMotion}=await from(author,'motion.js');
  const {pose3D}=await from(author,'fight-pose3d.js');
  const {sampleVesper}=await from(author,'vesper-motion.js');
  const local=n=>from(path.join(base,'scripts/roster-bake'),n);
  const {seatHead}=await local('profile.mjs'),{direct}=await local('direction.mjs');
  const {sample}=await local('vesper-approved-keys.mjs');
  const {sampleRosterPose:kaiOnyx}=await local('kai-onyx.mjs');
  const {sampleRosterPose:rei}=await local('rei.mjs');
  const {sampleRosterPose:vesper}=await local('vesper-offline.mjs');
  const durations={idle:16,walk:16,walkBack:16,dash:16,dashBack:16,crouch:9,guard:9,
    lowguard:9,kickGuard:9,jump:25,hurt:25,airHurt:25,down:28,throwTaken:40,win:26};
  const primary=['idle','walk','kick','closeKick','punch','throwTaken'];
  return function pose(book,type,i){
    const {id,stride,idleFps}=book;
    const frame=book.ticks[type][i],rect=book.clips[type][i];
    let variant;
    if(id===0||id===3)type=type.replace(/^(close|mid|tight)(.)/,(_,v,c)=>(variant=v,c.toLowerCase()));
    const move=getMoveData(id,type),air=type==='jump'||type==='airHurt'||type.startsWith('air');
    const name={kickGuard:'guard',walkBack:'walk',dashBack:'dash',airHurt:'hurt',throwTaken:'down'}[type]??type;
    const n=move?.duration??durations[type]??25,dash=type.startsWith('dash')?{back:type.endsWith('Back'),frame}:null;
    const motionTick=type.startsWith('walk')?frame*stride/16/7.2:frame;
    const time=type==='idle'?frame/idleFps:motionTick/60;
    const f={id,clip:type,clipFrame:frame,dash,pose:move?move.pose:name,action:move?{move,name:type,frame,facing:1}:null,
      t:frame/(n-1),facing:1,x:0,y:0,poseFrames:motionTick,grounded:!air,hp:100,
      vx:type==='walk'?7.2:type==='walkBack'?-7.2:dash?dash.back?-9.1:12.8:0};
    if(type==='throwTaken'){
      f.grounded=frame>=22;
      f.reaction={pose:'down',remaining:frame<22?28-frame:40-frame,duration:frame<22?28:18};
      f.t=frame<22?Math.min(1,frame/20):Math.min(1,(frame-22)/18);
      f.vy=8.4-.82*frame;f.y=f.grounded?0:Math.max(0,8.4*frame-.41*frame*(frame-1));
    }
    if(type==='down'){
      f.reaction={pose:'down',remaining:28-frame,duration:28};f.t=frame/28;
    }
    const m=sampleMotion(f,time);
    const p=id!==1?(id===3?rei:kaiOnyx)(null,f,m,time,pose3D(f,m,time)):
      primary.includes(type)?sample(type,frame).pose:vesper(null,f,m,time,sampleVesper(f,m,time));
    direct(f,p,variant);
    const profile=seatHead(p,f);
    return {f,p,profile,rect};
  };
}

// Freeze only the 2D authoring cues needed by the painter. The game never
// downloads these; anyone can regenerate the sheets from a fresh checkout.
const zlib=require('node:zlib');
const {variants,compress}=require('./onyx-range.cjs');
const snapshot=path.join(__dirname,'paint-keys.json.gz');
async function saveKeys(author,base){
  const sample=await createSampler(author,base),actors=[];
  for(const slug of ['kai','vesper','onyx','rei']){
    const book=JSON.parse(fs.readFileSync(path.join(base,'dist/assets/roster-baked',slug,'fighter.json')));
    const clips={};
    for(const [key,frames] of Object.entries(book.clips)){
      if(book.id===2&&variants.has(key))continue;
      clips[key]=frames.map((_,i)=>{
        const {f,p,profile}=sample(book,key,i);
        const {clip,clipFrame,pose,t,action}=f;
        const {j,nearShoulder,farShoulder,nearHip,farHip,nearFoot,farFoot}=p;
        const xy=a=>a.slice(0,2);
        return {clip,clipFrame,pose,t,move:action?.name,
          p:{j:j.map(xy),nearShoulder:xy(nearShoulder),farShoulder:xy(farShoulder),
             nearHip:xy(nearHip),farHip:xy(farHip),
             nearFoot:{pitch:nearFoot?.pitch},farFoot:{pitch:farFoot?.pitch}},profile};
      });
    }
    actors.push(clips);
  }
  fs.writeFileSync(snapshot,zlib.gzipSync(JSON.stringify(actors),{level:9}));
}
async function readKeys(base){
  const actors=JSON.parse(zlib.gunzipSync(fs.readFileSync(snapshot)));
  const {getMoveData}=await import(pathToFileURL(path.join(base,'dist/combat.js')).href);
  return function sample(book,key,i){
    const {id}=book;
    const variant=id===2&&variants.get(key);
    if(variant)return compress(sample(book,variant.key,i),variant);
    const {clip,clipFrame,pose,t,move,p,profile}=actors[id][key][i];
    if(clipFrame!==book.ticks[key][i])throw Error('Re-export pose keys: '+book.slug+' '+key+' '+i);
    // Vesper's close kick has its own poses but plays on the kick clock.
    const name=move??(clip==='closeKick'?'kick':null);
    const action=name?{move:getMoveData(id,name)}:null;
    return {f:{id,clip,clipFrame,pose,t,action},p,profile,rect:book.clips[key][i]};
  };
}
module.exports=readKeys;
if(require.main===module){
  if(!process.env.RIFT_ROOT)throw Error('Provide the archived RIFT_ROOT; see docs/ROSTER-ANIMATION.md');
  saveKeys(path.resolve(process.env.RIFT_ROOT),path.resolve(__dirname,'../..')).catch(e=>{console.error(e);process.exitCode=1;});
}
