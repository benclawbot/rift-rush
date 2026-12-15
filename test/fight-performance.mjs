import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {sampleMotion} from '../dist/motion.js';
import {retargetArtPose} from '../dist/fighter-proportions.js';
import {applyFightPerformance,performanceEnvelope} from '../dist/fight-performance.js';

function active(id,input){
  const battle=new Combat({p1:id,p2:(id+1)%4,mode:'training',seed:12});
  battle.step([input]);
  return battle.fighters[0];
}
function perform(f,frame){
  f.action.frame=frame;
  f.t=frame/f.action.move.duration;
  const j=retargetArtPose(sampleMotion(f,frame/60).j).map(([x,y])=>[x,-y,0]);
  const before=structuredClone(j), original=structuredClone(f);
  const cues=applyFightPerformance(f,j);
  assert.deepEqual(f,original);
  for(const i of [4,6,8,10])assert.deepEqual(j[i],before[i]);
  assert.ok(Object.values(cues).every(Number.isFinite));
  return {j,before,cues,shift:(i,d=1)=>j[i][d]-before[i][d]};
}

test('Vesper lifts the lead-side chamber and leans back during the kick while Onyx loads much lower',()=>{
  const v=active(1,{kick:true}),o=active(2,{heavy:true});
  const chamber=perform(v,4),kick=perform(v,v.action.move.strikes[0].frame),heavy=perform(o,7);
  assert.ok(chamber.shift(9)>10 && chamber.shift(0)<-13);
  assert.ok(kick.shift(1,0)<-17 && kick.cues.twist<-.17);
  assert.ok(heavy.shift(0)<-20 && heavy.shift(1)<-18);
  assert.ok(perform(o,o.action.move.strikes[0].frame).shift(1,0)>14);
});

test('full performer pulses retain every endpoint across all active windows and recover cleanly',()=>{
  for(let id=0;id<4;id++)for(const input of [
    {punch:true},{heavy:true},{kick:true},{special:true},{super:true},
    {down:true,heavy:true},{down:true,kick:true},{throw:true},
  ]){
    const f=active(id,input);
    const keys=f.action.move.strikes;
    for(const {frame,active=1} of keys)for(let i=0;i<active;i++){
      const tick=frame+i;
      assert.equal(perform(f,tick).cues.armDepth||0,0);
      assert.deepEqual(performanceEnvelope(f.action),[0,1,0]);
    }
    const after=perform(f,f.action.move.duration-1);
    assert.deepEqual(after.j,after.before);
  }
});
