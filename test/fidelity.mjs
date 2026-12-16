import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {Combat} from '../dist/combat.js';
import {rosterFrameIndex,footPlant,makeRosterSprite} from '../dist/roster-frames.js';
import {groundProjection,makeFloorCast} from '../dist/stage-grounding.js';
import {SignatureTimeline} from '../dist/signature-fx.js';
import {fightFrame3D,presentationFrame,settleMatchFrame} from '../dist/arena.js';
import {drawContactReturn} from '../dist/fighter-light.js';

const books=['kai','vesper','onyx','rei'].map(name=>JSON.parse(readFileSync(
  new URL('../dist/assets/roster-baked/'+name+'/fighter.json',import.meta.url),'utf8')));
const match=id=>new Combat({p1:id,p2:(id+1)%4,mode:'versus',seed:1});

test('wall pressure does not run a walk cycle or synthesize a footfall',()=>{
  for(const [id,book] of books.entries()){
    const fight=match(id),[f,rival]=fight.fighters;
    f.x=86;
    for(let i=0;i<60;i++){
      fight.step([{left:true},{}]);
      assert.equal(f.x,86);
      assert.equal(rosterFrameIndex(f,i/60,book,rival).clip,'idle');
      assert.equal(footPlant(f,book),null);
    }
  }
});

test('walk phase follows real post-spacing travel through a direction change and freezes',()=>{
  for(const [id,book] of books.entries()){
    const fight=match(id),[f,rival]=fight.fighters;
    let distance=0,plants=0;
    for(let i=0;i<56;i++){
      const before=f.x;
      fight.step([i<29?{right:true}:{left:true},{}]);
      distance+=Math.abs(f.x-before);
      assert.ok(Math.abs(distance-f.walkDistance)<.001);
      const pose=rosterFrameIndex(f,i/60,book,rival);
      assert.equal(pose.clip,i<29?'walk':'walkBack');
      assert.equal(pose.index,Math.floor(distance/book.stride*book.clips[pose.clip].length)%book.clips[pose.clip].length);
      if(footPlant(f,book)!==null)plants++;
    }
    assert.ok(plants>=2&&plants<=16);
    fight.hitstop=3;
    for(let i=0;i<3;i++){fight.step([{left:true},{}]);assert.equal(f.walkDistance,distance);}
  }
});

test('a signature KO holds its authored attack throughout hitstop without a live action',()=>{
  for(const [id,book] of books.entries())for(const key of ['special','super']){
    const fight=match(id),[f,rival]=fight.fighters;
    f.x=600;rival.x=710;f.meter=100;rival.hp=1;
    for(let i=0;i<100&&fight.winner===null;i++)fight.step([{[key]:i===0},{}]);
    assert.equal(fight.winner,0);assert.ok(fight.hitstop>0);assert.equal(f.action,null);
    const pose=rosterFrameIndex(f,0,book,rival);
    assert.equal(pose.clip,f.finishPose.name);
    while(fight.hitstop>0){
      fight.step([{punch:true},{}]);
      assert.deepEqual(rosterFrameIndex(f,1,book,rival),pose);
      assert.equal(rival.hp,0);assert.equal(f.action,null);
    }
    fight.step();
    assert.equal(f.finishPose,null);
    assert.equal(rosterFrameIndex(f,1,book,rival).clip,'idle');
  }
});

test('Rei: all eight crossed release marks follow the rendered hand, including mirror and hitstop',()=>{
  const book=books[3];let total=0;
  for(const key of ['special','super'])for(const dir of [-1,1]){
    const fight=match(3),[f,rival]=fight.fighters,track=new SignatureTimeline();
    f.x=600;rival.x=f.x+dir*110;f.meter=100;
    for(let i=0;i<90;i++){
      fight.step([{[key]:i===0},{}]);
      const pose=rosterFrameIndex(f,i/60,book,rival);
      const rect=book.clips[pose.clip][pose.index];
      track.advance();track.observe(0,f,{rect},i,607);
      for(const mark of track.cues.filter(c=>c.age===0)){
        total++;assert.equal(mark.facing,f.facing);
        assert.equal(mark.facing,-dir);
        assert.ok(Math.abs(mark.x-f.x-f.facing*rect.contact[0])<.01);
      }
    }
  }
  assert.equal(total,8);
});

test('corner framing holds the rear boot and scarf margin through entry and replay',()=>{
  for(const side of [1,-1]){
    const pair=[86,188].map(x=>({x:side===1?x:1280-x,y:0}));
    const base=fightFrame3D(...pair);
    let prior;
    for(const tick of [0,1,2]){
      const goal=presentationFrame(base,pair,{frame:100,finish:tick*8,mode:'versus',winner:0});
      const view=settleMatchFrame(prior,goal,tick,pair,false);
      const x=view.x+view.scale*pair[0].x;
      assert.ok((side===1?x:1280-x)>=395.99);
      prior=view;
    }
  }
});

test('wet prints share the atlas, pivot and UVs; dry, budget and reduced states stay bounded',()=>{
  const sprite=makeRosterSprite(T,1),wet=makeFloorCast(T,true),dry=makeFloorCast(T,false);
  const f={x:600,y:0,facing:-1};
  const sample={image:{naturalWidth:2048,naturalHeight:2048},rect:books[1].clips.idle[0],scale:1};
  try{
    sprite.update(sample,f);
    for(const projection of [wet,dry]){
      projection.update(sprite.root,0,f,groundProjection(0,600,0),1);
      assert.equal(projection.root.material.map,sprite.root.material.map);
      assert.ok(projection.root.center.equals(sprite.root.center));
      assert.ok(projection.root.visible&&projection.root.material.forceSinglePass);
      projection.update(sprite.root,0,f,groundProjection(0,600,0),.55);
      assert.equal(projection.root.visible,false);
    }
    wet.update(sprite.root,1,f,groundProjection(1,600,0),1);
    assert.equal(wet.root.visible,false);
    for(const reduced of [true,false]){
      const hit={age:0,volumeImpact:!reduced};
      drawContactReturn({},hit,0,607,reduced);
    }
    const program={...T.ShaderLib.sprite,uniforms:{}};
    sprite.root.material.onBeforeCompile(program);
    assert.match(program.fragmentShader,/clamp\(vMapUv\+riftDelta/);
    assert.ok(program.uniforms.riftDelta.value.x<0);
    sprite.relight(2,0,.66);assert.equal(program.uniforms.riftPower.value,0);
    sprite.relight(2,0,1);assert.ok(program.uniforms.riftPower.value>0);
  }finally{wet.dispose();dry.dispose();sprite.dispose();}
});
