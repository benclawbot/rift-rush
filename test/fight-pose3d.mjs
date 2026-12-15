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

test('high, body and low hits read differently without relocating either foot',()=>{
  for(let id=0;id<4;id++){
    const f={id,pose:'hurt',grounded:true,t:.16,reaction:{pose:'hurt',duration:20,remaining:17}};
    const high=pose3D(f,null,.4,null,{contact:{type:'hit',y:242,damage:10}});
    const body=pose3D(f,null,.4,null,{contact:{type:'hit',y:141,damage:10}});
    const low=pose3D(f,null,.4,null,{contact:{type:'hit',y:67,damage:10}});
    assert.ok(high.j[2][1]-low.j[2][1]>14);
    assert.ok(body.j[2][1]>low.j[2][1]);
    assert.ok(low.j[2][0]-high.j[2][0]>14);
    for(const i of [8,10])assert.deepEqual(high.j[i],low.j[i]);
    assert.ok(high.recoil>.45);
    const end=pose3D({...f,t:1,reaction:{...f.reaction,remaining:0}},null,.7);
    assert.equal(end.recoil,0);
  }
});

test('a landing compresses both knees above the same soles and retains controlled headroom',()=>{
  for(let id=0;id<4;id++){
    const settled={id,pose:'idle',grounded:true,x:420,y:0};
    const base=pose3D(settled,null,.4);
    const landing=pose3D(settled,null,.4,null,{landAge:0});
    const after=pose3D(settled,null,.4,null,{landAge:14});
    assert.ok(landing.j[0][1]<base.j[0][1]-7);
    assert.ok(landing.j[1][1]<base.j[1][1]-11);
    assert.ok(landing.j[9][1]<base.j[9][1]);
    assert.ok(landing.j[7][1]<base.j[7][1]);
    assert.deepEqual(landing.j[8],base.j[8]);
    assert.deepEqual(landing.j[10],base.j[10]);
    assert.deepEqual(after,base);
    const track={}, moving={...settled,grounded:false,pose:'jump',t:.9};
    pose3D(moving,null,.4,track);
    Object.assign(moving,settled);
    const inferred=pose3D(moving,null,.42,track);
    assert.ok(inferred.recoil>.1 && inferred.j[0][1]<base.j[0][1]-7);
  }
});

test('active armor response is transient and never steals an authored stroke',()=>{
  const b=new Combat({p1:2,p2:0,mode:'training',seed:13});
  b.step([{special:true}]);
  const f=b.fighters[0];
  f.action.frame=9;f.action.armorSpent=true;
  const age=28, base=pose3D(f,null,age/60);
  const live=pose3D(f,null,age/60,null,{contact:{type:'hit',armored:true,tick:age,y:175,damage:5}});
  const past=pose3D(f,null,age/60,null,{contact:{type:'hit',armored:true,tick:age-11,y:175,damage:5}});
  assert.ok(live.recoil>.5 && live.j[2][0]<base.j[2][0]-5);
  for(const i of [4,6,8,10])assert.deepEqual(live.j[i].slice(0,2),base.j[i].slice(0,2));
  assert.deepEqual(past,base);
});

test('the reversed visual stance opens its chest toward the camera without shifting strike contacts',()=>{
  for(let id=0;id<4;id++){
    const c=new Combat({p1:id,mode:'versus'});
    const f=c.fighters[0];f.facing=-1;
    c.step([{heavy:true},{}]);
    f.action.frame=f.action.move.strikes[0].frame;
    const m=sampleMotion(f,.4),a=pose3D(f,m,.4),b=pose3D(f,m,.4,undefined,{cameraOpen:1});
    assert.ok(Math.abs(b.torsoYaw-(Math.PI-a.torsoYaw))<=Math.abs(a.torsoYaw-(Math.PI-a.torsoYaw))*.15+.001);
    assert.ok(b.headYaw>=a.headYaw+.8);
    for(const endpoint of [4,6,8,10])
      assert.deepEqual(b.j[endpoint].slice(0,2),a.j[endpoint].slice(0,2),id+' endpoint '+endpoint);
  }
});
