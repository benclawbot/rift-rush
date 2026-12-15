import test from 'node:test';
import assert from 'node:assert/strict';
import {Combat} from '../dist/combat.js';
import {sampleMotion} from '../dist/motion.js';
import {retargetArtPose} from '../dist/fighter-proportions.js';
import {pose3D} from '../dist/fight-pose3d.js';

const H=0,C=1,FW=4,E=5,W=6,FK=7,FA=8,K=9,A=10;
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const span=a=>Math.max(...a)-Math.min(...a);

test('3D guards have distinct silhouettes, stationary soles and stable hips/knees',()=>{
  const starts=[];
  for(let id=0;id<4;id++){
    const config={id,pose:'idle',grounded:true};
    const poses=Array.from({length:120},(_,i)=>pose3D(config,null,i/60));
    starts.push(poses[0].j);
    assert.ok(span(poses.map(v=>v.j[C][0]))>2);
    for(const v of poses){
      const {j,nearFoot,farFoot}=v;
      assert.deepEqual(j[A],poses[0].j[A]);
      assert.deepEqual(j[FA],poses[0].j[FA]);
      assert.equal(j[A][1],17);
      assert.equal(j[FA][1],17);
      assert.equal(nearFoot.pitch,0);
      assert.equal(farFoot.pitch,0);
      assert.equal(nearFoot.plant,1);
      assert.equal(farFoot.plant,1);
      assert.ok(nearFoot.yaw<-.2 && farFoot.yaw>.35);
      assert.ok(v.nearShoulder[2]-v.farShoulder[2]>46);
      assert.ok(v.nearHip[2]-v.farHip[2]>30);
      assert.ok(j[K][1]>j[A][1] && j[K][1]<v.nearHip[1] && j[FK][1]<v.farHip[1]);
      assert.ok(j[H][0]>j[FA][0] && j[H][0]<j[A][0]+20);
      assert.ok(dist(v.nearShoulder,j[E])<96);
    }
    assert.deepEqual(pose3D({...config,facing:-1},null,0),poses[0]);
  }
  assert.equal(new Set(starts.map(j=>JSON.stringify(j))).size,4);
});

test('authored strike contact X/Y remains exact on all four 3D rigs',()=>{
  let keys=0;
  for(let id=0;id<4;id++)for(const input of [
    {punch:true},{kick:true},{heavy:true},{down:true,kick:true},{down:true,heavy:true},
    {special:true},{super:true},{throw:true},
  ])for(const air of [false,true]){
    const b=new Combat({p1:id,mode:'training'});
    if(air)b.step([{up:true}]);
    b.step([input]);
    const f=b.fighters[0];
    if(!f.action)continue;
    for(const {frame} of f.action.move.strikes){
      f.action.frame=frame;
      f.t=frame/f.action.move.duration;
      const motion=sampleMotion(f,frame/60), prior=structuredClone(motion);
      const v=pose3D(f,motion,frame/60);
      assert.deepEqual(motion,prior);
      const authored=retargetArtPose(motion.j);
      for(const k of [FA,A,FW,W])assert.deepEqual(v.j[k].slice(0,2),[authored[k][0],-authored[k][1]]);
      assert.ok(v.j.flat().every(Number.isFinite));
      if(air) assert.equal(v.nearFoot.plant+v.farFoot.plant,0);
      keys++;
    }
  }
  assert.ok(keys>=70);
});

test('walk and guard contact depth never slides as the chest and hips turn',()=>{
  for(let id=0;id<4;id++)for(const pose of ['walk','guard','lowguard']){
    const v0=pose3D({id,pose:'guard',grounded:true});
    for(let i=4;i<=88;i++){
      const f={id,pose,vx:pose==='walk'?6:0,grounded:true,poseFrames:i};
      const v=pose3D(f,null,i/60),{j,nearFoot,farFoot}=v;
      for(const [foot,anchor] of [[nearFoot,A],[farFoot,FA]])if(foot.plant===1){
        assert.equal(j[anchor][2],v0.j[anchor][2]);
        assert.equal(foot.pitch,0);
        assert.ok(Math.abs(j[anchor][1]-17)<1e-8);
      }
      assert.ok(Math.max(nearFoot.plant,farFoot.plant)===1);
      assert.ok(v.j.flat().every(Number.isFinite));
    }
  }
});
