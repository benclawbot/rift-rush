import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {Combat} from '../dist/combat.js';
import {useBakedVesper,bakedIndex,bakedFrame,validateAtlas,makeBakedVesper,drawBakedFrame} from '../dist/vesper-baked.js';
import {useVesperV7} from '../dist/vesper-rig3d.js';

const rect={a:0,w:300,h:500,x:16,y:128,px:137,py:510};
const image={naturalWidth:1024,naturalHeight:1024};
const clips=Object.fromEntries(Object.entries({idle:16,kick:25,closeKick:25,throwTaken:40,punch:19,walk:16}).map(([name,n])=>[name,Array(n).fill(rect)]));
const atlas={images:[image],scale:2,clips};
test('baked art is opt-in and mutually exclusive with the skinned loader',()=>{
  assert.equal(useBakedVesper(''),false);
  for(const q of ['?art=vesper-v7','?art=vesper-v8'])assert.equal(useBakedVesper(q),false);
  for(const q of ['?art=vesper-baked','?render=2d&art=vesper-baked']){
    assert.equal(useBakedVesper(q),true);assert.equal(useVesperV7(q),false);
  }
});
test('both renderers use the same trimmed, ground-relative cell and mirrored pivot, without skeletons',()=>{
  const a=makeBakedVesper(T),b=makeBakedVesper(T,true);
  const f={facing:1,pose:'idle'},sample=bakedFrame(f,0,null,atlas);
  try{
    a.update(sample,0,f);b.update(sample,0,{facing:-1});
    assert.ok(a.root.isSprite&&b.root.isSprite);
    for(const m of [a,b])m.root.traverse(node=>assert.ok(!node.isSkinnedMesh&&!node.isBone));
    assert.deepEqual(a.root.scale.toArray(),[150,250,1]);
    assert.equal(a.root.center.x+b.root.center.x,1);
    assert.equal(a.root.center.y,1-510/500);
    const map=a.root.material.map,flipped=b.root.material.map;
    assert.notEqual(map,flipped);assert.equal(map.source,flipped.source);
    assert.equal(map.repeat.x,-flipped.repeat.x);
    assert.equal(map.offset.x+map.repeat.x,flipped.offset.x);
    assert.equal(map.offset.y,1-628/1024);
    let draw;
    drawBakedFrame({save(){},restore(){},drawImage(...args){draw=args}},sample);
    assert.deepEqual(draw,[image,16,128,300,500,-68.5,-255,150,250]);
  }finally{a.dispose();b.dispose();}
});
test('bad frame rectangles cannot enable a partial preview',()=>{
  assert.equal(validateAtlas(atlas,[image]),true);
  assert.equal(validateAtlas(atlas,[]),false);
  for(const field of [{x:1000},{py:NaN},{w:0},{a:3}]){
    assert.equal(validateAtlas({...atlas,clips:{...clips,kick:[{...rect,...field}]}},[image]),false);
  }
});
test('a close kick remains the same animation through hitstop and defender pushback',()=>{
  const battle=new Combat({p1:1,p2:2,mode:'versus',seed:8}),[f,rival]=battle.fighters;
  [f.x,rival.x]=[573,706];
  const kick=[],down=[];
  for(let i=0;i<=215;i++){
    battle.step([{kick:i===52},{guard:i>=38&&i<=82,left:i>=96&&i<=107,throw:i===122}]);
    const sample=bakedIndex(f,i/60,clips,rival);
    if(f.action?.name==='kick'){
      assert.equal(sample.clip,'closeKick');assert.equal(sample.index,f.action.frame);
      if(sample.index===9)assert.equal(bakedIndex(f,i/60,clips,{x:f.x+220}).clip,'closeKick');
      kick.push(sample.index);
    }
    if(f.pose==='down'){
      assert.equal(sample.clip,'throwTaken');assert.equal(sample.index,f.poseFrames);
      down.push(sample.index);
    }
  }
  assert.deepEqual([...new Set(kick)],Array.from({length:25},(_,i)=>i));
  assert.deepEqual([...new Set(down)],Array.from({length:40},(_,i)=>i));
  assert.ok(kick.filter(i=>i===9).length>1&&down.filter(i=>i===0).length>1);
  assert.deepEqual(bakedIndex({x:300,action:{name:'kick',frame:9}},0,clips,{x:490}),{clip:'kick',index:9});
});

import {bakedGuardMark} from '../dist/vesper-baked.js';
import {pose3D} from '../dist/fight-pose3d.js';
import {sampleMotion} from '../dist/motion.js';
test('only a guarding defender lowers a glove toward the baked contact; both facing directions retain arm lengths',()=>{
  const battle=new Combat({p1:1,p2:2,mode:'versus',seed:8}),[a,b]=battle.fighters;
  const cell=Object.freeze({blockTip:Object.freeze([104.4,169.3])});
  const length=(start,end)=>Math.hypot(...start.map((v,i)=>v-end[i]));
  for(const dir of [1,-1]){
    Object.assign(a,{x:640-59*dir,facing:dir,action:{name:'kick',frame:9}});
    Object.assign(b,{x:640+60*dir,facing:-dir,pose:'guard',poseFrames:20});
    const guardMark=bakedGuardMark(a,b,cell);
    const cameraOpen=dir===1?1:0;
    const pose=pose3D(b,sampleMotion(b,1),1,null,{guardMark,cameraOpen});
    const [shoulder,elbow,wrist]=cameraOpen?[pose.farShoulder,pose.j[3],pose.j[4]]:[pose.nearShoulder,pose.j[5],pose.j[6]];
    assert.equal(wrist[0],guardMark.x);
    assert.equal(wrist[1],guardMark.y);
    assert.ok(Math.abs(length(shoulder,elbow)-76)<1e-6&&Math.abs(length(elbow,wrist)-72)<1e-6);
    assert.equal(bakedGuardMark(a,{...b,pose:'idle'},cell),undefined);
    assert.equal(bakedGuardMark(a,b,{}),undefined);
    assert.equal(bakedGuardMark(a,{...b,x:b.x+450},cell),undefined);
  }
});
