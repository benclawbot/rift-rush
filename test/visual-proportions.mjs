import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleMotion} from '../dist/motion.js';
import {renderHeight,retargetArtPose} from '../dist/fighter-proportions.js';

test('adult visual retargeting adds leg and torso height without changing contact x or ankle planting',()=>{
  for(let id=0;id<4;id++){
    for(const pose of ['idle','walk','dash','jump','crouch','down','guard','win']){
      const {j}=sampleMotion({id,pose,t:.4,grounded:pose!=='jump'},.2);
      const original=structuredClone(j),mapped=retargetArtPose(j);
      assert.deepEqual(j,original);
      assert.deepEqual(mapped.map(x=>x[0]),j.map(x=>x[0]));
      assert.ok(mapped.flat().every(Number.isFinite));
      if(pose==='idle'){
        assert.ok(mapped[0][1]<j[0][1]-25);
        assert.ok(mapped[2][1]<j[2][1]-50);
        for(const i of [8,10])assert.ok(Math.abs(mapped[i][1]-j[i][1])<5);
      }
    }
  }
});

test('event heights use the same ground-anchored projection as fighter art',()=>{
  for(const h of [0,5,17])assert.equal(renderHeight(h),h);
  assert.equal(renderHeight(117),145);
  assert.ok(renderHeight(220)>renderHeight(160));
  assert.equal(retargetArtPose([[26,-126]])[0][1],-renderHeight(126));
});
