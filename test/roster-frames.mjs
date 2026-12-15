import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {Combat} from '../dist/combat.js';
import {rosterFrameIndex,rosterFrame,contactFeet,makeRosterSprite,validateFrames} from '../dist/roster-frames.js';
const thumb={a:0,x:12,y:16,w:470,h:514,px:217,py:508,feet:[[27,0,26],[-30,0,-14]],contact:[170,210]};
const images=[{naturalWidth:1024,naturalHeight:1024}];
const beats={
  idle:[0,1,2,3],kick:[0,5,8,9,10,15,20,24],closeKick:[0,5,8,9,10,15,20,24],
  walk:[0,1,2,3],walkBack:[0,1,2,3],guard:[0,2,4,6],kickGuard:[0,2,4,6],
  jump:[0,5,10],airHurt:[0,6,12],throwTaken:[0,3,14,22,31,39],down:[0,6,12,27],
  riftStorm:[0,13,19,22,50],neonCyclone:[0,16,21,26,32,48],faultBreaker:[0,21,50],phantomRush:[0,18,47],
};
const pack={scale:1.5,atlases:['one.webp'],images,idleFps:14,stride:60,ticks:beats,
  clips:Object.fromEntries(Object.entries(beats).map(([k,v])=>[k,v.map(()=>({...thumb}))]))};
test('combat move keys select discrete atlas frames exactly on authored strike ticks',()=>{
  const names=['riftStorm','neonCyclone','faultBreaker','phantomRush'];
  for(let id=0;id<4;id++){
    const m=new Combat({p1:id}),[f]=m.fighters;
    f.x=400;m.fighters[1].x=612;f.meter=100;
    m.step([{super:true},{}]);
    assert.equal(f.action.name,names[id]);
    for(const event of f.action.move.strikes){
      if(!beats[names[id]].includes(event.frame))continue;
      const frame=rosterFrameIndex({...f,action:{...f.action,frame:event.frame}},0,pack);
      assert.deepEqual(frame,{clip:names[id],index:beats[names[id]].indexOf(event.frame)});
    }
  }
});
test('combat throw and kick do not progress on hitstop frames; reduced idle is stationary',()=>{
  const battle=new Combat({p1:1,p2:2,mode:'versus',seed:8}),[a,b]=battle.fighters;
  [a.x,b.x]=[573,706];
  let knee=0,launch=0,landing=0;
  for(let i=0;i<187;i++){
    battle.step([{kick:i===52},{guard:i>=38&&i<=82,left:i>=96&&i<=107,throw:i===122}]);
    const frame=rosterFrameIndex(a,i/60,pack,b,{contact:a.pose==='down'?{type:'throw'}:null});
    if(a.action?.frame===9){assert.deepEqual(frame,{clip:'closeKick',index:3});knee++;}
    if(a.pose==='down'&&a.poseFrames===0){assert.equal(frame.index,0);launch++;}
    if(a.pose==='down'&&a.poseFrames===22){assert.deepEqual(frame,{clip:'throwTaken',index:3});landing++;}
  }
  assert.ok(knee>1&&launch>1&&landing>0);
  assert.deepEqual(rosterFrameIndex({id:3,pose:'idle'},.155,pack,null,{reduced:true}),{clip:'idle',index:0});
});
test('both players use whole image billboards; mirroring preserves the ground pivot',()=>{
  const l=makeRosterSprite(T,0),r=makeRosterSprite(T,0,true);
  const f={id:0,facing:1,pose:'idle'};
  const sample=rosterFrame(f,0,null,{testPack:pack});
  try{
    l.update(sample,f);r.update(sample,{...f,facing:-1});
    for(const player of [l,r]){
      assert.ok(player.root.isSprite);
      player.root.traverse(node=>assert.ok(!node.isSkinnedMesh&&!node.isBone));
    }
    assert.equal(l.root.center.x+r.root.center.x,1);
    assert.equal(l.root.scale.x,thumb.w/pack.scale);
    assert.equal(l.root.center.y,1-thumb.py/thumb.h);
    assert.equal(l.root.material.map.repeat.x,-r.root.material.map.repeat.x);
    assert.deepEqual(contactFeet(sample).j[10],[27,17,26]);
  }finally{l.dispose();r.dispose();}
});
test('invalid, incomplete or nonlocal frame books do not enable malformed art',()=>{
  assert.equal(validateFrames(pack,images),true);
  assert.equal(validateFrames(pack,[]),false);
  assert.equal(validateFrames({...pack,atlases:['https://example.com/page.webp']},images),false);
  assert.equal(validateFrames({...pack,ticks:{...beats,kick:[4,3]}},images),false);
  assert.equal(validateFrames({...pack,clips:{...pack.clips,idle:[{...thumb,x:1000}]}},images),false);
});
